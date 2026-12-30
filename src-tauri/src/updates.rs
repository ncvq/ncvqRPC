use serde::Serialize;
use std::{sync::Mutex, time::Duration};
use tauri::{
    utils::{config::BundleType, platform::bundle_type},
    AppHandle, Manager, State,
};
use tauri_plugin_updater::{Update, UpdaterExt};

pub fn plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R, tauri_plugin_updater::Config> {
    tauri_plugin_updater::Builder::new()
        .default_version_comparator(|current, remote| {
            remote.version.pre.is_empty() && remote.version > current
        })
        .build()
}

#[derive(Default)]
pub struct Updates {
    pending: Mutex<Option<(Update, Vec<u8>)>>,
    on_exit: std::sync::atomic::AtomicBool,
}

#[derive(Serialize)]
pub struct Release {
    version: String,
    notes: Option<String>,
    manual: bool,
    ready: bool,
}

fn installable(_app: &AppHandle) -> bool {
    cfg!(target_arch = "x86_64")
        && match bundle_type() {
            Some(BundleType::Msi | BundleType::Nsis | BundleType::Deb) => true,
            #[cfg(target_os = "linux")]
            Some(BundleType::AppImage) => _app.env().appimage.is_some(),
            _ => false,
        }
}

#[tauri::command]
pub fn update_on_exit(updates: State<Updates>, enabled: bool) {
    updates
        .on_exit
        .store(enabled, std::sync::atomic::Ordering::Relaxed);
}

#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    updates: State<'_, Updates>,
) -> Result<Option<Release>, String> {
    let manual = !installable(&app);
    let mut builder = app.updater_builder().timeout(Duration::from_secs(20));
    // Unbundled builds only read release metadata and open the downloads page.
    if manual {
        builder = builder.target("linux-x86_64-appimage");
    }
    let updater = builder.build().map_err(|e| e.to_string())?;
    let found = updater.check().await.map_err(|e| e.to_string())?;
    let mut pending = updates.pending.lock().unwrap();
    let Some(mut update) = found else {
        *pending = None;
        return Ok(None);
    };
    if !update.download_url.as_str().starts_with(&format!(
        "https://github.com/ncvq/ncvqRPC/releases/download/v{}/",
        update.version
    )) {
        return Err("Unexpected update location.".into());
    }
    update.timeout = Some(Duration::from_secs(900));
    let mut release = Release {
        version: update.version.clone(),
        notes: update.body.clone(),
        manual,
        ready: false,
    };
    if !manual {
        let bytes = pending
            .take()
            .filter(|(old, _)| old.signature == update.signature && old.version == update.version)
            .map(|(_, bytes)| bytes)
            .unwrap_or_default();
        release.ready = !bytes.is_empty();
        *pending = Some((update, bytes));
    }
    Ok(Some(release))
}

#[tauri::command]
pub async fn download_update(updates: State<'_, Updates>, version: String) -> Result<(), String> {
    let update = {
        let pending = updates.pending.lock().unwrap();
        let (update, bytes) = pending
            .as_ref()
            .filter(|(u, _)| u.version == version)
            .ok_or("Check for updates again.")?;
        if !bytes.is_empty() {
            return Ok(());
        }
        update.clone()
    };
    let bytes = update
        .download(|_, _| {}, || {})
        .await
        .map_err(|e| e.to_string())?;
    let mut pending = updates.pending.lock().unwrap();
    let (_, dest) = pending
        .as_mut()
        .filter(|(u, _)| u.signature == update.signature && u.version == version)
        .ok_or("The available update changed. Check again.")?;
    *dest = bytes;
    Ok(())
}

#[tauri::command]
pub async fn install_update(app: AppHandle, version: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let updates = app.state::<Updates>();
        let (update, bytes) = updates
            .pending
            .lock()
            .unwrap()
            .take_if(|(u, b)| u.version == version && !b.is_empty())
            .ok_or("Download the update first.")?;
        if let Err(e) = update.install(&bytes) {
            *updates.pending.lock().unwrap() = Some((update, bytes));
            return Err(e.to_string());
        }
        app.request_restart();
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

pub fn on_exit(app: &AppHandle) {
    let updates = app.state::<Updates>();
    if !updates.on_exit.load(std::sync::atomic::Ordering::Relaxed) {
        return;
    }
    let pending = updates.pending.lock().unwrap().take();
    if let Some((update, bytes)) = pending.filter(|(_, bytes)| !bytes.is_empty()) {
        if let Err(error) = update.restart_after_install(false).install(bytes) {
            eprintln!("Update installation failed: {error}");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};
    use tauri::test::{mock_builder, mock_context, noop_assets, MockRuntime};

    fn app() -> tauri::App<MockRuntime> {
        let config: Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let mut ctx = mock_context(noop_assets());
        ctx.config_mut().plugins = serde_json::from_value(config["plugins"].clone()).unwrap();
        mock_builder().plugin(plugin()).build(ctx).unwrap()
    }

    #[test]
    fn only_newer_stable_updates() {
        let updater = app().updater().unwrap();
        for (version, allowed) in [
            ("0.0.1", false),
            ("0.1.0", false),
            ("1.0.0-beta.1", false),
            ("1.0.0", true),
        ] {
            let release =
                json!({"version":version,"signature":"test","url":"https://example.org/setup.exe"});
            assert_eq!(updater.restore_update(release).unwrap().is_some(), allowed);
        }
    }

    #[test]
    #[ignore = "requires the four signed packages from the release workflow"]
    fn verify_release() {
        let dir = std::path::PathBuf::from(std::env::var_os("UPDATE_DIR").unwrap());
        let manifest: Value =
            serde_json::from_slice(&std::fs::read(dir.join("latest.json")).unwrap()).unwrap();
        assert_eq!(manifest["version"], env!("CARGO_PKG_VERSION"));
        let app = app();
        for target in [
            "windows-x86_64-msi",
            "windows-x86_64-nsis",
            "linux-x86_64-appimage",
            "linux-x86_64-deb",
        ] {
            let updater = app.updater_builder().target(target).build().unwrap();
            let update = updater.restore_update(manifest.clone()).unwrap().unwrap();
            let filename = update
                .download_url
                .path_segments()
                .unwrap()
                .next_back()
                .unwrap();
            let data = std::fs::read(dir.join(filename)).unwrap();
            update.verify(&data).unwrap();
            assert!(update.verify(b"wrong file").is_err());
            let mut altered = manifest.clone();
            altered["version"] = json!("999.0.0");
            assert!(updater
                .restore_update(altered)
                .unwrap()
                .unwrap()
                .verify(&data)
                .is_err());
        }
    }
}
