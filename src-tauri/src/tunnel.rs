use std::collections::HashMap;
use std::fmt;
use std::sync::{Arc, Mutex as StdMutex};
use std::time::Duration;

use base64::Engine as _;
use futures_util::{SinkExt, StreamExt};
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::{DigitallySignedStruct, Error as TlsError, SignatureScheme};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio_rustls::client::TlsStream;
use tokio_rustls::rustls::ClientConfig;
use tokio_rustls::TlsConnector;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::handshake::server::{ErrorResponse, Request, Response};
use tokio_tungstenite::tungstenite::http::{HeaderValue, StatusCode};
use tokio_tungstenite::tungstenite::protocol::WebSocketConfig;
use tokio_tungstenite::{accept_hdr_async_with_config, client_async_with_config};

/// One loopback listener per authenticated gateway identity. Reconnects reuse it.
#[derive(Default)]
pub struct TunnelState(tokio::sync::Mutex<HashMap<String, String>>);

#[derive(Debug)]
struct GatewayVerifier {
    expected: Option<[u8; 32]>,
    observed: Arc<StdMutex<Option<[u8; 32]>>>,
}

impl ServerCertVerifier for GatewayVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp_response: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, TlsError> {
        let actual: [u8; 32] = Sha256::digest(end_entity.as_ref()).into();
        if let Ok(mut observed) = self.observed.lock() {
            *observed = Some(actual);
        }
        if let Some(expected) = self.expected {
            if actual != expected {
                return Err(TlsError::General(
                    "gateway certificate fingerprint mismatch".into(),
                ));
            }
        }
        Ok(ServerCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, TlsError> {
        let provider = rustls::crypto::ring::default_provider();
        rustls::crypto::verify_tls12_signature(
            message,
            cert,
            dss,
            &provider.signature_verification_algorithms,
        )
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, TlsError> {
        let provider = rustls::crypto::ring::default_provider();
        rustls::crypto::verify_tls13_signature(
            message,
            cert,
            dss,
            &provider.signature_verification_algorithms,
        )
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        rustls::crypto::ring::default_provider()
            .signature_verification_algorithms
            .supported_schemes()
    }
}

impl fmt::Debug for TunnelState {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("TunnelState")
    }
}

pub fn parse_fingerprint(input: &str) -> Result<[u8; 32], String> {
    let mut text = input.trim().to_ascii_lowercase();
    for prefix in ["sha256", "sha-256"] {
        if let Some(rest) = text.strip_prefix(prefix) {
            text = rest.trim_start().to_string();
            break;
        }
    }
    if let Some(rest) = text.strip_prefix("fingerprint") {
        text = rest.trim_start().to_string();
    }
    let hex: String = text
        .chars()
        .filter(|character| !matches!(character, ':' | ' ' | '\t' | '=' | '-'))
        .collect();
    if hex.len() != 64 || !hex.chars().all(|character| character.is_ascii_hexdigit()) {
        return Err("证书指纹必须是 64 位十六进制 SHA-256。".into());
    }
    let mut output = [0u8; 32];
    for (index, byte) in output.iter_mut().enumerate() {
        let start = index * 2;
        *byte = u8::from_str_radix(&hex[start..start + 2], 16)
            .map_err(|_| "证书指纹格式无效。".to_string())?;
    }
    Ok(output)
}

fn hex_fingerprint(fingerprint: &[u8; 32]) -> String {
    fingerprint
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>()
}

fn validate_host(host: &str) -> Result<(), String> {
    if host.is_empty()
        || host.len() > 253
        || host.chars().any(|character| {
            character.is_whitespace() || matches!(character, '/' | '\\' | '?' | '#' | '@')
        })
    {
        return Err("网关主机名无效。".into());
    }
    Ok(())
}

fn validate_path(path: &str) -> Result<(), String> {
    let valid = path.len() >= 9
        && path.len() <= 129
        && path.starts_with('/')
        && path[1..]
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_'));
    if !valid {
        return Err("网关路径无效。".into());
    }
    Ok(())
}

fn host_for_url(host: &str) -> String {
    if host.contains(':') {
        format!("[{host}]")
    } else {
        host.to_string()
    }
}

fn tls_config(
    expected: Option<[u8; 32]>,
    observed: Arc<StdMutex<Option<[u8; 32]>>>,
) -> Arc<ClientConfig> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let verifier = Arc::new(GatewayVerifier { expected, observed });
    Arc::new(
        ClientConfig::builder_with_provider(provider)
            .with_safe_default_protocol_versions()
            .expect("ring supports TLS 1.2 and TLS 1.3")
            .dangerous()
            .with_custom_certificate_verifier(verifier)
            .with_no_client_auth(),
    )
}

async fn open_tls(
    host: &str,
    port: u16,
    expected: Option<[u8; 32]>,
) -> Result<(TlsStream<TcpStream>, [u8; 32]), String> {
    let observed = Arc::new(StdMutex::new(None));
    let server_name = ServerName::try_from(host.to_string())
        .map_err(|_| "网关主机名无法用于 TLS。".to_string())?;
    let tcp = tokio::time::timeout(Duration::from_secs(10), TcpStream::connect((host, port)))
        .await
        .map_err(|_| format!("连接网关 {host}:{port} 超时。"))?
        .map_err(|error| format!("无法连接网关 {host}:{port}: {error}"))?;
    tcp.set_nodelay(true).ok();
    let connector = TlsConnector::from(tls_config(expected, observed.clone()));
    let stream = connector
        .connect(server_name, tcp)
        .await
        .map_err(|error| format!("网关证书校验失败: {error}"))?;
    let fingerprint = observed
        .lock()
        .ok()
        .and_then(|value| *value)
        .ok_or_else(|| "未能读取网关证书指纹。".to_string())?;
    Ok((stream, fingerprint))
}

fn authorization_header(
    username: Option<String>,
    password: Option<String>,
) -> Result<Option<String>, String> {
    match (username, password) {
        (None, None) => Ok(None),
        (Some(user), Some(password)) => {
            if user.is_empty()
                || user.len() > 64
                || user.contains(':')
                || user.chars().any(|character| character.is_control())
            {
                return Err("访问账号无效。".into());
            }
            if password.is_empty()
                || password.len() > 256
                || password
                    .chars()
                    .any(|character| matches!(character, '\r' | '\n'))
            {
                return Err("访问密码无效。".into());
            }
            let encoded =
                base64::engine::general_purpose::STANDARD.encode(format!("{user}:{password}"));
            Ok(Some(format!("Basic {encoded}")))
        }
        _ => Err("访问账号和密码必须同时提供。".into()),
    }
}

fn auth_cache_key(username: &str, password: &str) -> String {
    let mut digest = Sha256::new();
    digest.update(username.as_bytes());
    digest.update([0]);
    digest.update(password.as_bytes());
    hex_fingerprint(&digest.finalize().into())
}

fn auth_error(status: u16) -> String {
    match status {
        401 => "访问账号或密码错误。".into(),
        429 => "尝试次数过多，请稍后再试。".into(),
        503 => "网关未配置访问密码，请重新运行 gateway:setup。".into(),
        other => format!("网关认证失败 (HTTP {other})。"),
    }
}

async fn http_request(
    host: &str,
    port: u16,
    method: &str,
    path: &str,
    expected: Option<[u8; 32]>,
    authorization: Option<&str>,
    body: Option<&str>,
) -> Result<(u16, Vec<u8>, [u8; 32]), String> {
    let (mut stream, fingerprint) = open_tls(host, port, expected).await?;
    let mut request = format!(
        "{method} {path} HTTP/1.1\r\nHost: {}:{}\r\nUser-Agent: DLink/0.1\r\nAccept: application/json\r\nConnection: close\r\n",
        host_for_url(host),
        port
    );
    if let Some(header) = authorization {
        request.push_str(&format!("Authorization: {header}\r\n"));
    }
    if let Some(body) = body {
        request.push_str(&format!(
            "Content-Type: application/json\r\nContent-Length: {}\r\n",
            body.len()
        ));
    }
    request.push_str("\r\n");
    if let Some(body) = body {
        request.push_str(body);
    }

    let exchange = async {
        stream
            .write_all(request.as_bytes())
            .await
            .map_err(|error| format!("发送网关请求失败: {error}"))?;
        stream
            .flush()
            .await
            .map_err(|error| format!("发送网关请求失败: {error}"))?;
        let mut response = Vec::new();
        let mut chunk = [0u8; 4096];
        loop {
            let read = stream
                .read(&mut chunk)
                .await
                .map_err(|error| format!("读取网关响应失败: {error}"))?;
            if read == 0 {
                break;
            }
            response.extend_from_slice(&chunk[..read]);
            if response.len() > 512 * 1024 {
                return Err("网关响应过大。".to_string());
            }
        }
        Ok::<Vec<u8>, String>(response)
    };

    let response = tokio::time::timeout(Duration::from_secs(15), exchange)
        .await
        .map_err(|_| "网关请求超时。".to_string())??;
    let header_end = response
        .windows(4)
        .position(|window| window == b"\r\n\r\n")
        .ok_or_else(|| "网关返回了无效的 HTTP 响应。".to_string())?;
    let head = String::from_utf8_lossy(&response[..header_end]);
    let status = head
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        .and_then(|value| value.parse::<u16>().ok())
        .ok_or_else(|| "网关返回了无效的 HTTP 状态。".to_string())?;
    Ok((status, response[header_end + 4..].to_vec(), fingerprint))
}

#[derive(Debug, Deserialize, Serialize)]
pub struct ScreenInfo {
    name: String,
    path: String,
}

#[derive(Debug, Deserialize)]
struct GatewayInfo {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    access: bool,
    screens: Vec<ScreenInfo>,
}

#[derive(Debug, Serialize)]
pub struct DiscoveredGateway {
    fingerprint: String,
    name: String,
    screens: Vec<ScreenInfo>,
}

#[tauri::command]
pub async fn discover_gateway(
    host: String,
    port: u16,
    fingerprint: Option<String>,
) -> Result<DiscoveredGateway, String> {
    validate_host(&host)?;
    if port == 0 {
        return Err("网关端口无效。".into());
    }
    let expected = match fingerprint {
        Some(value) if !value.trim().is_empty() => Some(parse_fingerprint(&value)?),
        _ => None,
    };
    let (status, body, observed) =
        http_request(&host, port, "GET", "/api/info", expected, None, None).await?;
    if status != 200 {
        return Err(format!("读取网关信息失败 (HTTP {status})。"));
    }
    let info: GatewayInfo =
        serde_json::from_slice(&body).map_err(|error| format!("网关信息格式无效: {error}"))?;
    if !info.access {
        return Err("网关未启用访问账号，请在电脑上重新运行 gateway:setup。".into());
    }
    if info.screens.is_empty() || info.screens.len() > 16 {
        return Err("网关没有可用的画面。".into());
    }
    for screen in &info.screens {
        validate_path(&screen.path)?;
    }
    Ok(DiscoveredGateway {
        fingerprint: hex_fingerprint(&observed),
        name: info.name.unwrap_or_else(|| "DLink".into()),
        screens: info.screens,
    })
}

#[tauri::command]
pub async fn verify_gateway_access(
    host: String,
    port: u16,
    username: String,
    password: String,
    fingerprint: String,
) -> Result<(), String> {
    validate_host(&host)?;
    if port == 0 {
        return Err("网关端口无效。".into());
    }
    let expected = parse_fingerprint(&fingerprint)?;
    let auth = authorization_header(Some(username), Some(password))?
        .ok_or_else(|| "访问账号和密码必须同时提供。".to_string())?;
    let (status, _, _) = http_request(
        &host,
        port,
        "GET",
        "/api/auth",
        Some(expected),
        Some(&auth),
        None,
    )
    .await?;
    if status == 204 || status == 200 {
        Ok(())
    } else {
        Err(auth_error(status))
    }
}

fn websocket_config() -> WebSocketConfig {
    let mut config = WebSocketConfig::default();
    config.max_message_size = Some(16 * 1024 * 1024);
    config.max_frame_size = Some(16 * 1024 * 1024);
    config
}

async fn connect_remote(
    host: &str,
    port: u16,
    path: &str,
    expected: [u8; 32],
    authorization: Option<String>,
) -> Result<tokio_tungstenite::WebSocketStream<TlsStream<TcpStream>>, String> {
    let (tls, _) = open_tls(host, port, Some(expected)).await?;
    let mut request = format!("wss://{}:{}{}", host_for_url(host), port, path)
        .into_client_request()
        .map_err(|error| format!("无法创建网关请求: {error}"))?;
    if let Some(header) = authorization {
        request.headers_mut().insert(
            "authorization",
            HeaderValue::from_str(&header).map_err(|_| "访问凭证格式无效。".to_string())?,
        );
    }
    let (websocket, _) = client_async_with_config(request, tls, Some(websocket_config()))
        .await
        .map_err(|error| format!("网关 WebSocket 握手失败: {error}"))?;
    Ok(websocket)
}

async fn relay(
    local: tokio_tungstenite::WebSocketStream<TcpStream>,
    remote: tokio_tungstenite::WebSocketStream<TlsStream<TcpStream>>,
) {
    let (mut local_tx, mut local_rx) = local.split();
    let (mut remote_tx, mut remote_rx) = remote.split();

    let to_remote = async {
        while let Some(message) = local_rx.next().await {
            let Ok(message) = message else { break };
            let closing = message.is_close();
            if remote_tx.send(message).await.is_err() || closing {
                break;
            }
        }
    };
    let to_local = async {
        while let Some(message) = remote_rx.next().await {
            let Ok(message) = message else { break };
            let closing = message.is_close();
            if local_tx.send(message).await.is_err() || closing {
                break;
            }
        }
    };

    tokio::select! {
        _ = to_remote => {},
        _ = to_local => {},
    }
}

async fn serve(
    stream: TcpStream,
    host: String,
    port: u16,
    path: String,
    expected: [u8; 32],
    authorization: Option<String>,
) {
    stream.set_nodelay(true).ok();
    let expected_path = path.clone();
    let local = match accept_hdr_async_with_config(
        stream,
        move |request: &Request, response: Response| {
            if request.uri().path() == expected_path {
                Ok(response)
            } else {
                let mut reject = ErrorResponse::new(Some("forbidden".to_string()));
                *reject.status_mut() = StatusCode::FORBIDDEN;
                Err(reject)
            }
        },
        Some(websocket_config()),
    )
    .await
    {
        Ok(local) => local,
        Err(_) => return,
    };
    match connect_remote(&host, port, &path, expected, authorization).await {
        Ok(remote) => relay(local, remote).await,
        Err(error) => {
            eprintln!("DLink tunnel connection failed: {error}");
            let mut local = local;
            let _ = local.close(None).await;
        }
    }
}

/// Verifies the gateway certificate and access credentials, then starts a
/// loopback WebSocket that noVNC can use. Pairing calls omit credentials.
#[tauri::command]
pub async fn open_secure_link(
    state: tauri::State<'_, TunnelState>,
    host: String,
    port: u16,
    path: String,
    fingerprint: String,
    username: Option<String>,
    password: Option<String>,
) -> Result<String, String> {
    validate_host(&host)?;
    validate_path(&path)?;
    if port == 0 {
        return Err("网关端口无效。".into());
    }
    let expected = parse_fingerprint(&fingerprint)?;
    let auth_key = match (username.as_deref(), password.as_deref()) {
        (Some(user), Some(pass)) => auth_cache_key(user, pass),
        (None, None) => "pairing".to_string(),
        _ => return Err("访问账号和密码必须同时提供。".into()),
    };
    let authorization = authorization_header(username, password)?;
    let key = format!("{host}:{port}{path}#{expected:?}#{auth_key}");

    {
        let tunnels = state.0.lock().await;
        if let Some(existing) = tunnels.get(&key) {
            return Ok(existing.clone());
        }
        if tunnels.len() >= 16 {
            return Err("加密隧道数量已达上限，请重启应用。".into());
        }
    }

    if let Some(header) = authorization.as_deref() {
        let (status, _, _) = http_request(
            &host,
            port,
            "GET",
            "/api/auth",
            Some(expected),
            Some(header),
            None,
        )
        .await?;
        if status != 204 && status != 200 {
            return Err(auth_error(status));
        }
    } else {
        drop(open_tls(&host, port, Some(expected)).await?);
    }

    let listener = TcpListener::bind(("127.0.0.1", 0))
        .await
        .map_err(|error| format!("无法创建本地安全通道: {error}"))?;
    let address = listener
        .local_addr()
        .map_err(|error| format!("无法读取本地安全通道地址: {error}"))?;
    let url = format!("ws://127.0.0.1:{}{}", address.port(), path);
    let local_path = path.clone();
    let auth_for_serve = authorization.clone();
    let mut tunnels = state.0.lock().await;
    if let Some(existing) = tunnels.get(&key) {
        return Ok(existing.clone());
    }
    if tunnels.len() >= 16 {
        return Err("加密隧道数量已达上限，请重启应用。".into());
    }
    tunnels.insert(key, url.clone());
    drop(tunnels);

    tokio::spawn(async move {
        loop {
            match listener.accept().await {
                Ok((stream, _)) => {
                    let host = host.clone();
                    let path = local_path.clone();
                    let authorization = auth_for_serve.clone();
                    tokio::spawn(serve(stream, host, port, path, expected, authorization));
                }
                Err(error) => {
                    eprintln!("DLink tunnel listener stopped: {error}");
                    break;
                }
            }
        }
    });

    Ok(url)
}

#[cfg(test)]
mod tests {
    use super::*;

    const FP: &str = "0102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20";

    #[test]
    fn fingerprints_accept_pairing_and_openssl_forms() {
        assert_eq!(parse_fingerprint(FP).unwrap()[0], 0x01);
        assert!(parse_fingerprint(&format!("sha256:{}", FP.to_uppercase())).is_ok());
        let colonized = FP
            .as_bytes()
            .chunks(2)
            .map(|chunk| std::str::from_utf8(chunk).unwrap())
            .collect::<Vec<_>>()
            .join(":");
        assert!(parse_fingerprint(&format!("SHA256 Fingerprint={colonized}")).is_ok());
        assert!(parse_fingerprint("abcd").is_err());
        assert!(parse_fingerprint(&"zz".repeat(32)).is_err());
    }

    #[test]
    fn paths_are_limited_to_gateway_tokens() {
        assert!(validate_path("/abcdefgh").is_ok());
        assert!(validate_path("/abc").is_err());
        assert!(validate_path("/../etc/passwd").is_err());
        assert!(validate_path("/abcdefgh?x=1").is_err());
        assert!(validate_path("abcdefgh").is_err());
    }

    #[test]
    fn hosts_reject_urls_and_whitespace() {
        assert!(validate_host("192.168.1.2").is_ok());
        assert!(validate_host("fd00::1").is_ok());
        for host in ["", "http://x", "a b", "a/b", "a?b", "a@b"] {
            assert!(validate_host(host).is_err(), "{host}");
        }
    }

    #[test]
    fn ipv6_is_bracketed_for_the_request_uri() {
        assert_eq!(host_for_url("fd00::1"), "[fd00::1]");
        assert_eq!(host_for_url("host"), "host");
    }

    #[test]
    fn basic_authorization_is_well_formed() {
        let header = authorization_header(Some("dlink".into()), Some("secret-123".into()))
            .unwrap()
            .unwrap();
        assert_eq!(
            header,
            format!(
                "Basic {}",
                base64::engine::general_purpose::STANDARD.encode("dlink:secret-123")
            )
        );
        assert!(authorization_header(Some("dlink".into()), None).is_err());
        assert!(authorization_header(Some("d:link".into()), Some("secret-123".into())).is_err());
        assert_eq!(auth_cache_key("dlink", "secret-123").len(), 64);
    }

    async fn tls_server(dir: &std::path::Path) -> (u16, [u8; 32]) {
        use rustls::pki_types::{CertificateDer, PrivateKeyDer};
        use rustls::ServerConfig;
        use std::io::BufReader;

        let cert_path = dir.join("cert.pem");
        let key_path = dir.join("key.pem");
        let status = std::process::Command::new("openssl")
            .args([
                "req",
                "-x509",
                "-newkey",
                "ec",
                "-pkeyopt",
                "ec_paramgen_curve:prime256v1",
                "-sha256",
                "-days",
                "1",
                "-nodes",
                "-keyout",
            ])
            .arg(&key_path)
            .arg("-out")
            .arg(&cert_path)
            .args([
                "-subj",
                "/CN=127.0.0.1",
                "-addext",
                "subjectAltName=IP:127.0.0.1",
            ])
            .status()
            .expect("openssl must be available for the pinning test");
        assert!(status.success());

        let cert_pem = std::fs::read(&cert_path).unwrap();
        let key_pem = std::fs::read(&key_path).unwrap();
        let certs: Vec<CertificateDer<'static>> =
            rustls_pemfile::certs(&mut BufReader::new(cert_pem.as_slice()))
                .collect::<Result<_, _>>()
                .unwrap();
        let key: PrivateKeyDer<'static> =
            rustls_pemfile::private_key(&mut BufReader::new(key_pem.as_slice()))
                .unwrap()
                .unwrap();
        let expected: [u8; 32] = Sha256::digest(certs[0].as_ref()).into();

        let provider = Arc::new(rustls::crypto::ring::default_provider());
        let config = ServerConfig::builder_with_provider(provider)
            .with_safe_default_protocol_versions()
            .unwrap()
            .with_no_client_auth()
            .with_single_cert(certs, key)
            .unwrap();
        let acceptor = tokio_rustls::TlsAcceptor::from(Arc::new(config));
        let listener = TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
        let port = listener.local_addr().unwrap().port();
        tokio::spawn(async move {
            if let Ok((stream, _)) = listener.accept().await {
                let _ = acceptor.accept(stream).await;
            }
        });
        (port, expected)
    }

    #[tokio::test]
    async fn pinned_tls_accepts_the_matching_certificate_and_rejects_another_pin() {
        let dir = std::env::temp_dir().join(format!("dlink-pin-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let (port, expected) = tls_server(&dir).await;

        assert!(open_tls("127.0.0.1", port, Some(expected)).await.is_ok());

        let (port, expected) = tls_server(&dir).await;
        let mut wrong = expected;
        wrong[0] ^= 0xff;
        let error = open_tls("127.0.0.1", port, Some(wrong)).await.unwrap_err();
        assert!(error.contains("证书校验失败"), "{error}");

        std::fs::remove_dir_all(&dir).ok();
    }

    #[tokio::test]
    async fn tofu_returns_the_observed_fingerprint() {
        let dir = std::env::temp_dir().join(format!("dlink-tofu-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let (port, expected) = tls_server(&dir).await;
        let (_, observed) = open_tls("127.0.0.1", port, None).await.unwrap();
        assert_eq!(observed, expected);
        std::fs::remove_dir_all(&dir).ok();
    }
}
