use std::{
    fs::OpenOptions,
    io::{self, Write},
    path::{Path, PathBuf},
};
use tauri::Manager;

fn save(folder: &Path, data: &str) -> io::Result<PathBuf> {
    for i in 1..=9999 {
        let path = folder.join(format!("ncvqRPC-{i}.json"));
        match OpenOptions::new().create_new(true).write(true).open(&path) {
            Ok(mut file) => {
                file.write_all(data.as_bytes())?;
                return Ok(path);
            }
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
            Err(e) => return Err(e),
        }
    }
    Err(io::Error::other("No available preset filename"))
}

#[tauri::command]
pub fn export_preset(app: tauri::AppHandle, preset: serde_json::Value) -> Result<String, String> {
    let folder = app.path().download_dir().map_err(|e| e.to_string())?;
    let data = serde_json::to_string_pretty(&preset).map_err(|e| e.to_string())?;
    if data.len() > 32 * 1024 * 1024 {
        return Err("Preset exceeds 32 MiB.".into());
    }
    save(&folder, &data)
        .map(|p| p.display().to_string())
        .map_err(|e| e.to_string())
}

#[test]
fn export_preserves_existing_files() {
    use std::fs;
    let dir = std::env::temp_dir().join(format!("ncvq-export-{}", std::process::id()));
    fs::create_dir(&dir).unwrap();
    let first = save(&dir, "one").unwrap();
    let second = save(&dir, "two").unwrap();
    assert_eq!(fs::read_to_string(&first).unwrap(), "one");
    assert_eq!(fs::read_to_string(&second).unwrap(), "two");
    fs::remove_file(first).unwrap();
    fs::remove_file(second).unwrap();
    fs::remove_dir(dir).unwrap();
}
