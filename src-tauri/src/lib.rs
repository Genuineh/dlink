mod tunnel;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(tunnel::TunnelState::default())
        .invoke_handler(tauri::generate_handler![
            tunnel::open_secure_link,
            tunnel::discover_gateway,
            tunnel::verify_gateway_access
        ])
        .run(tauri::generate_context!())
        .expect("failed to run DLink");
}
