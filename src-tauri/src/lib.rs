// AdapTab shell: the web application runs as it is, nothing is added on the
// native side (no account, no telemetry, no network call).

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running AdapTab");
}
