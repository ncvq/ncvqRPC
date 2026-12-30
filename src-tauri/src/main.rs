#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod activity;
mod export;
mod rpc;
use std::{
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{Manager, State};

type Session = Mutex<Option<rpc::Client>>;

#[tauri::command]
fn status(session: State<Session>) -> (bool, bool) {
    let guard = session.lock().unwrap();
    match guard.as_ref() {
        Some(c) if c.connected() => (true, c.active),
        _ => (false, false),
    }
}

#[tauri::command]
async fn apply(
    session: State<'_, Session>,
    id: String,
    draft: activity::Draft,
) -> Result<(), String> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_secs() as i64;
    let activity = draft.build(now)?;
    let mut guard = session.lock().unwrap();
    if guard.as_ref().is_none_or(|c| !c.connected() || c.id != id) {
        let mut next = rpc::Client::connect(id)?;
        next.set(activity)?;
        *guard = Some(next);
        return Ok(());
    }
    guard.as_mut().unwrap().set(activity)
}

#[tauri::command]
async fn stop(session: State<'_, Session>) -> Result<(), String> {
    let mut guard = session.lock().unwrap();
    if let Some(client) = guard.as_mut() {
        client.set(serde_json::Value::Null)?;
    }
    Ok(())
}

#[tauri::command]
async fn connect(session: State<'_, Session>, id: String, test: bool) -> Result<(), String> {
    let mut guard = session.lock().unwrap();
    if !test && guard.as_ref().is_some_and(|c| c.connected() && c.active) {
        return Err("Stop the current presence before reconnecting.".into());
    }
    let client = rpc::Client::connect(id)?;
    if !test {
        *guard = Some(client);
    }
    Ok(())
}

#[tauri::command]
fn open_external(app: tauri::AppHandle, url: Option<String>) -> Result<(), String> {
    let target = if let Some(raw) = url {
        let link = url::Url::parse(&raw).map_err(|e| e.to_string())?;
        if link.scheme() != "https"
            || !link.has_host()
            || !link.username().is_empty()
            || link.password().is_some()
        {
            return Err("Use an HTTPS link.".into());
        }
        link.to_string()
    } else {
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        dir.display().to_string()
    };
    std::process::Command::new("xdg-open")
        .arg(target)
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn startup(app: tauri::AppHandle, enabled: Option<bool>) -> Result<bool, String> {
    let dir = app
        .path()
        .config_dir()
        .map_err(|e| e.to_string())?
        .join("autostart");
    let file = dir.join("dev.ncvq.rpc.desktop");
    if let Some(on) = enabled {
        if on {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let path = exe.to_str().ok_or("Unsupported path")?;
            if path.contains(['\n', '\r', '"', '`', '$', '\\', '%']) {
                return Err("Unsupported path".into());
            }
            std::fs::write(
                &file,
                format!("[Desktop Entry]\nType=Application\nName=ncvqRPC\nExec=\"{path}\"\n"),
            )
            .map_err(|e| e.to_string())?;
        } else if file.exists() {
            std::fs::remove_file(&file).map_err(|e| e.to_string())?;
        }
    }
    Ok(file.exists())
}

type TraySettings = Mutex<(bool, bool)>;
#[tauri::command]
fn tray(
    window: tauri::WebviewWindow,
    prefs: State<TraySettings>,
    close: bool,
    minimize: bool,
    hide: bool,
) -> Result<(), String> {
    *prefs.lock().unwrap() = (close, minimize);
    if hide {
        window.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}
#[tauri::command]
fn clear_cache(window: tauri::WebviewWindow) -> Result<(), String> {
    use webkit2gtk::{WebContextExt, WebViewExt};
    window
        .with_webview(|w| {
            if let Some(ctx) = w.inner().context() {
                ctx.clear_cache();
            }
        })
        .map_err(|e| e.to_string())
}
fn main() {
    tauri::Builder::default()
        .manage(Session::default())
        .manage(TraySettings::new((true, false)))
        .setup(|app| {
            use gtk::{gdk::WindowState, glib::Propagation, prelude::WidgetExt};
            let window = app
                .get_webview_window("main")
                .ok_or("Missing main window")?;
            let handle = app.handle().clone();
            window
                .gtk_window()?
                .connect_window_state_event(move |w, event| {
                    if event.new_window_state().contains(WindowState::ICONIFIED)
                        && handle.state::<TraySettings>().lock().unwrap().1
                    {
                        w.hide();
                    }
                    Propagation::Proceed
                });
            let menu = tauri::menu::MenuBuilder::new(app)
                .text("show", "Show ncvqRPC")
                .text("quit", "Quit")
                .build()?;
            tauri::tray::TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.unminimize();
                            let _ = w.set_focus();
                        }
                    }
                    "quit" => app.exit(0),
                    _ => (),
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|w, e| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = e {
                if w.state::<TraySettings>().lock().unwrap().0 {
                    api.prevent_close();
                    let _ = w.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            apply,
            connect,
            open_external,
            clear_cache,
            startup,
            tray,
            stop,
            status,
            export::export_preset
        ])
        .run(tauri::generate_context!())
        .expect("Unable to start ncvqRPC");
}
