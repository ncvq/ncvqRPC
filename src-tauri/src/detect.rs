use serde::Serialize;
use std::path::Path;
use sysinfo::{ProcessRefreshKind, RefreshKind, System, UpdateKind};

#[derive(Serialize, Default, Debug, PartialEq)]
pub struct Activity {
    name: String,
    since: u64,
    kind: u8,
    details: String,
    state: String,
    large: String,
}

fn identify(exe: &str, path: Option<&Path>, extra: &str) -> Option<(String, &'static str)> {
    let lower = exe.to_ascii_lowercase();
    let key = lower.strip_suffix(".exe").unwrap_or(&lower);
    let (name, steam) = match key {
        "cs2" => ("Counter-Strike 2", "730"),
        "dota2" => ("Dota 2", "570"),
        "eldenring" => ("ELDEN RING", "1245620"),
        "stardew valley" | "stardewvalley" => ("Stardew Valley", "413150"),
        "terraria" | "terraria.bin.x86_64" => ("Terraria", "105600"),
        "gta5" | "gta5_enhanced" => ("Grand Theft Auto V", "271590"),
        "robloxplayerbeta" | "sober" => ("Roblox", ""),
        "robloxstudiobeta" => ("Roblox Studio", ""),
        "minecraft.windows" => ("Minecraft", ""),
        "valorant-win64-shipping" => ("VALORANT", ""),
        "league of legends" => ("League of Legends", ""),
        "fortniteclient-win64-shipping" => ("Fortnite", ""),
        "code" | "code-oss" => ("Visual Studio Code", ""),
        "blender" => ("Blender", ""),
        "godot" => ("Godot", ""),
        "spotify" => ("Spotify", ""),
        _ => {
            if let Some(label) = extra.split(',').map(str::trim).find(|s| {
                s.len() >= 2 && (s.eq_ignore_ascii_case(exe) || s.eq_ignore_ascii_case(key))
            }) {
                return Some((label[..label.len().min(key.len())].to_owned(), ""));
            }
            let path = path?.to_string_lossy().replace('\\', "/");
            let parts: Vec<_> = path.split('/').collect();
            let folder = parts.windows(4).find(|p| {
                p[0].eq_ignore_ascii_case("steamapps") && p[1].eq_ignore_ascii_case("common")
            })?[2];
            if [
                "proton",
                "steamworks",
                "steamlinuxruntime",
                "steam linux runtime",
            ]
            .iter()
            .any(|s| folder.to_ascii_lowercase().starts_with(s))
            {
                return None;
            }
            return Some((folder.to_owned(), ""));
        }
    };
    Some((name.to_owned(), steam))
}

#[cfg(target_os = "linux")]
fn spotify() -> Option<String> {
    let output = std::process::Command::new("/usr/bin/timeout")
        .args([
            "2s",
            "/usr/bin/playerctl",
            "--player=spotify",
            "metadata",
            "--format",
            "{{status}}\n{{title}}\n{{artist}}\n{{mpris:artUrl}}",
        ])
        .output()
        .ok()?;
    output
        .status
        .success()
        .then(|| String::from_utf8_lossy(&output.stdout).into_owned())
}

#[cfg(target_os = "linux")]
fn track(data: &str) -> Option<Activity> {
    let mut lines = data.lines();
    if lines.next()? != "Playing" {
        return None;
    }
    let mut field = || {
        let text = lines
            .next()
            .unwrap_or("")
            .trim()
            .chars()
            .take(128)
            .collect::<String>();
        if text.chars().count() >= 2 {
            text
        } else {
            String::new()
        }
    };
    let details = field();
    let state = field();
    let art = lines.next().unwrap_or("");
    Some(Activity {
        name: "Spotify".into(),
        kind: 2,
        details,
        state,
        large: if art.starts_with("https://i.scdn.co/image/") && art.len() <= 512 {
            art.into()
        } else {
            String::new()
        },
        ..Default::default()
    })
}

fn scan(extra: &str) -> Result<Option<Activity>, String> {
    let system = System::new_with_specifics(
        RefreshKind::nothing().with_processes(
            ProcessRefreshKind::nothing()
                .without_tasks()
                .with_user(UpdateKind::Always)
                .with_exe(UpdateKind::Always),
        ),
    );
    let user = system
        .process(sysinfo::get_current_pid()?)
        .and_then(|p| p.user_id())
        .ok_or("Could not identify the current desktop user.")?;
    let mut apps = std::collections::BTreeMap::new();
    for p in system
        .processes()
        .values()
        .filter(|p| p.user_id() == Some(user))
    {
        let exe = p
            .exe()
            .and_then(Path::file_name)
            .unwrap_or(p.name())
            .to_string_lossy();
        let hit = identify(&exe, p.exe(), extra)
            .or_else(|| identify(&p.name().to_string_lossy(), None, extra));
        if let Some((name, steam)) = hit {
            if !(2..=128).contains(&name.trim().chars().count()) || p.start_time() == 0 {
                continue;
            }
            // Child processes should not reset a running app's timer.
            let since = apps.entry((name, steam)).or_insert(p.start_time());
            *since = (*since).min(p.start_time());
        }
    }
    #[cfg(target_os = "linux")]
    if apps.keys().any(|(name, _)| name == "Spotify") {
        if let Some(data) = spotify() {
            apps.retain(|(name, _), _| name != "Spotify");
            if let Some(song) = track(&data) {
                return Ok(Some(song));
            }
        }
    }
    Ok(apps
        .into_iter()
        .max_by_key(|(_, start)| *start)
        .map(|((name, steam), since)| Activity {
            name,
            since,
            large: if steam.is_empty() {
                String::new()
            } else {
                format!("https://cdn.cloudflare.steamstatic.com/steam/apps/{steam}/header.jpg")
            },
            ..Default::default()
        }))
}

#[tauri::command]
pub async fn detect(extra: String) -> Result<Option<Activity>, String> {
    tauri::async_runtime::spawn_blocking(move || scan(&extra))
        .await
        .map_err(|e| e.to_string())?
}

#[test]
fn detects_only_recognized_processes() {
    assert_eq!(
        identify("CS2.EXE", None, ""),
        Some(("Counter-Strike 2".into(), "730"))
    );
    assert_eq!(identify("unknown", None, ""), None);
    assert_eq!(
        identify("test.exe", None, "Other, Test"),
        Some(("Test".into(), ""))
    );
    assert_eq!(
        identify(
            "game",
            Some(Path::new("/steamapps/common/My Game/bin/game")),
            ""
        ),
        Some(("My Game".into(), ""))
    );
    assert_eq!(
        identify(
            "wine",
            Some(Path::new("/steamapps/common/Proton 9/bin/wine")),
            ""
        ),
        None
    );
}

#[cfg(target_os = "linux")]
#[test]
fn playback_only_shares_active_tracks_and_public_art() {
    assert_eq!(track("Paused\nTitle\nArtist"), None);
    let song = track("Playing\nTitle\nArtist\nfile:///private.png").unwrap();
    assert_eq!(
        (song.kind, song.details.as_str(), song.state.as_str()),
        (2, "Title", "Artist")
    );
    assert!(song.large.is_empty());
    assert_eq!(
        track("Playing\nTitle\nArtist\nhttps://i.scdn.co/image/123")
            .unwrap()
            .large,
        "https://i.scdn.co/image/123"
    );
}
