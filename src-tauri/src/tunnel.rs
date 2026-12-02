use std::collections::HashMap;
use std::fmt;
use std::sync::Arc;

use futures_util::{SinkExt, StreamExt};
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::{DigitallySignedStruct, Error as TlsError, SignatureScheme};
use sha2::{Digest, Sha256};
use tokio::net::{TcpListener, TcpStream};
use tokio_rustls::client::TlsStream;
use tokio_rustls::rustls::ClientConfig;
use tokio_rustls::TlsConnector;
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::handshake::server::{ErrorResponse, Request, Response};
use tokio_tungstenite::tungstenite::http::StatusCode;
use tokio_tungstenite::tungstenite::protocol::WebSocketConfig;
use tokio_tungstenite::{accept_hdr_async_with_config, client_async_with_config};

/// One loopback listener per pinned gateway identity. Reconnects reuse it.
#[derive(Default)]
pub struct TunnelState(tokio::sync::Mutex<HashMap<String, String>>);

#[derive(Debug)]
struct PinnedVerifier {
    expected: [u8; 32],
}

impl ServerCertVerifier for PinnedVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp_response: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, TlsError> {
        let actual = Sha256::digest(end_entity.as_ref());
        if actual.as_slice() == self.expected {
            Ok(ServerCertVerified::assertion())
        } else {
            Err(TlsError::General(
                "gateway certificate fingerprint mismatch".into(),
            ))
        }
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
        return Err("网关配对路径无效。".into());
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

fn tls_config(expected: [u8; 32]) -> Arc<ClientConfig> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let verifier = Arc::new(PinnedVerifier { expected });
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
    expected: [u8; 32],
) -> Result<TlsStream<TcpStream>, String> {
    let server_name = ServerName::try_from(host.to_string())
        .map_err(|_| "网关主机名无法用于 TLS。".to_string())?;
    let tcp = TcpStream::connect((host, port))
        .await
        .map_err(|error| format!("无法连接网关 {host}:{port}: {error}"))?;
    tcp.set_nodelay(true).ok();
    let connector = TlsConnector::from(tls_config(expected));
    connector
        .connect(server_name, tcp)
        .await
        .map_err(|error| format!("网关证书校验失败: {error}"))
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
) -> Result<tokio_tungstenite::WebSocketStream<TlsStream<TcpStream>>, String> {
    let tls = open_tls(host, port, expected).await?;
    let request = format!("wss://{}:{}{}", host_for_url(host), port, path)
        .into_client_request()
        .map_err(|error| format!("无法创建网关请求: {error}"))?;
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

async fn serve(stream: TcpStream, host: String, port: u16, path: String, expected: [u8; 32]) {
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
    match connect_remote(&host, port, &path, expected).await {
        Ok(remote) => relay(local, remote).await,
        Err(error) => {
            eprintln!("DLink tunnel connection failed: {error}");
            let mut local = local;
            let _ = local.close(None).await;
        }
    }
}

/// Verifies the gateway against the pinned certificate, then starts a loopback
/// WebSocket that noVNC can use. The path token is returned to the caller only.
#[tauri::command]
pub async fn open_secure_link(
    state: tauri::State<'_, TunnelState>,
    host: String,
    port: u16,
    path: String,
    fingerprint: String,
) -> Result<String, String> {
    validate_host(&host)?;
    validate_path(&path)?;
    if port == 0 {
        return Err("网关端口无效。".into());
    }
    let expected = parse_fingerprint(&fingerprint)?;
    let key = format!("{host}:{port}{path}#{}", fingerprint.to_ascii_lowercase());

    let mut tunnels = state.0.lock().await;
    if let Some(existing) = tunnels.get(&key) {
        return Ok(existing.clone());
    }
    if tunnels.len() >= 16 {
        return Err("加密隧道数量已达上限，请重启应用。".into());
    }

    // Fail early with a useful error instead of closing the pane after connect.
    drop(open_tls(&host, port, expected).await?);

    let listener = TcpListener::bind(("127.0.0.1", 0))
        .await
        .map_err(|error| format!("无法创建本地安全通道: {error}"))?;
    let address = listener
        .local_addr()
        .map_err(|error| format!("无法读取本地安全通道地址: {error}"))?;
    let local_path = path.clone();
    tokio::spawn(async move {
        loop {
            match listener.accept().await {
                Ok((stream, _)) => {
                    let host = host.clone();
                    let path = path.clone();
                    tokio::spawn(serve(stream, host, port, path, expected));
                }
                Err(error) => {
                    eprintln!("DLink tunnel listener stopped: {error}");
                    break;
                }
            }
        }
    });

    let url = format!("ws://127.0.0.1:{}{}", address.port(), local_path);
    tunnels.insert(key, url.clone());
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

        assert!(open_tls("127.0.0.1", port, expected).await.is_ok());

        let (port, expected) = tls_server(&dir).await;
        let mut wrong = expected;
        wrong[0] ^= 0xff;
        let error = open_tls("127.0.0.1", port, wrong).await.unwrap_err();
        assert!(error.contains("证书校验失败"), "{error}");

        std::fs::remove_dir_all(&dir).ok();
    }
}
