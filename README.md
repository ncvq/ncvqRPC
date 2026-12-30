# ncvqRPC

A Discord Rich Presence editor for Windows and Linux built with Tauri 2, Rust and React. It uses the local Discord desktop connection. No account login, user token or image hosting service is required by the editor.

![The Midnight preset in the ncvqRPC editor with its live Discord preview](docs/editor.png)

## Get started

Download the x86-64 package for your platform from [Releases](https://github.com/ncvq/ncvqRPC/releases).

| Platform | Package | Installation |
| --- | --- | --- |
| Windows 10 or 11 | Setup EXE or MSI | Run one installer. The editor uses Microsoft Edge WebView2. |
| Linux | AppImage | Make the file executable and launch it. Some distributions require FUSE 2. |
| Ubuntu 24.04 | DEB | Install with `sudo apt install ./<downloaded-file>.deb` using the actual filename. |
| Arch Linux | tar.gz | Extract and run `./ncvqrpc`. Requires GTK 3, WebKitGTK 4.1 and Ayatana AppIndicator. |

Open Discord desktop, edit a sample activity and select **Apply presence**. Closing the window keeps the app running. Choose **Quit** from the system tray to exit.

The default build includes a shared public application ID. You can use it without registering a Discord application.

## Updates

Version 0.3.0 and earlier require one manual upgrade to an updater-enabled release. Starting with 0.4.0, **Settings → Updates** checks GitHub for newer stable versions at startup and every six hours. Use **Check for updates** at any time or open **Changelog** for release notes.

By default, ncvqRPC downloads and verifies an available update in the background. Choose **Update now** to install and restart. **Later** dismisses the notice for that version during this session. A verified update installs on actual exit if **Install updates on exit** is enabled. Closing to the tray keeps the app running. Choose **Quit** to exit without relaunching.

Windows setup, MSI, Linux AppImage and DEB installations keep their package type. An AppImage must be writable and a DEB update can prompt for administrator approval. The Arch tarball and unbundled builds link to the release page for manual installation.

Turn off automatic downloads to receive notices only, or disable automatic checks to use manual updates. Pending downloads are held in memory until exit. A failed or interrupted download can be retried. Save important edits before restarting. The usual draft recovery and session preferences still apply.

## Code signing policy

Windows installers currently lack an Authenticode publisher signature. Tauri verifies a separate update signature for in-app installation. See the [Code signing policy](CODE_SIGNING.md) for release checks, signing responsibilities and how to compare your download with `SHA256SUMS`.

## Workflow

- Open Discord desktop and enable activity sharing. The header reports connection and activity separately. Test connection checks the default ID without replacing a running presence.
- Start with a sample or choose **New presence**. Type in the editor or directly in the preview. Click or drag an attachment to work on its Discord field. Use the preview theme icon to cycle dark, light and application themes.
- Drop PNG, JPEG, WebP or GIF files onto a logo, badge or the asset library. Paste an image with Ctrl V. Files stay local. Larger still images are downscaled for storage. Crops produce static local images. External hosts can block cropping. Use a local copy in that case.
- Supply an accessible HTTPS URL or registered Discord asset key for publishing. Keys use a placeholder locally. HTTPS previews contact their hosts directly. Apply can explicitly omit local artwork and its tooltips while preserving the draft.
- **Save preset** stores the draft locally. **Apply presence** updates Discord. Reapplying unrelated edits keeps the running timer. **Reset timer** takes effect on the next Apply. **Stop** clears the activity. Reconnection uses the last acknowledged presence. Applying on selection and on startup are opt-in.
- Ctrl K opens commands. Ctrl N starts fresh, Ctrl S saves, Ctrl Shift S saves a copy, Ctrl Enter applies, Ctrl D duplicates, Ctrl O imports and Ctrl E exports. Ctrl B toggles the sidebar and Ctrl comma opens Settings. Undo and redo use Ctrl Z and Ctrl Shift Z. Text inputs keep native editing shortcuts.
- Launch on startup uses the current user’s Run key on Windows and XDG autostart on Linux. Enable it after installing or moving the executable to its permanent location. Closing the window keeps Discord Rich Presence running by default. Use **Show ncvqRPC** in the tray to reopen the editor or **Quit** to exit. If your desktop lacks a tray, disable **Keep running in the tray when closed** in Settings → General.

## Automatic presence

In **Settings → Automatic presence**, enter up to two global button labels and HTTPS links, then enable **Share detected activity on Discord**. Use **Save apps and buttons** for later edits. This publishes a separate ncvqRPC activity. Games can still publish their own activity, so Discord may show both.

Every five seconds the desktop app checks your user’s running processes locally. It shares the most recently started recognized app with its elapsed time and your buttons. Examples include VS Code, Blender, Roblox, Counter-Strike 2 and games detected by their Steam installation folder. Some known games include artwork. Add unrecognized executable names separated by commas, such as `Krita, MyGame.exe`. Choose names you are comfortable sharing. Background processes can keep an activity running.

On Linux, if Spotify and `/usr/bin/playerctl` are available, a playing track takes priority and can share its title, artist and cover. Pausing playback returns to basic detection when Spotify reports the pause.

**Edit copy** loads a snapshot into the editor. A manually applied presence takes priority until you press **Stop**, which resumes detection. Stopping an automatic presence disables detection. When all recognized apps close, ncvqRPC clears its automatic presence and waits for the next app.

## Data and privacy

The WebView stores presets, preferences, image copies and draft recovery locally. Space is subject to the WebView storage quota. Back up before clearing application data. Deleting a library item leaves embedded preset copies intact.

Import trusted JSON files only. Old single presets, preset arrays and backups are supported up to 32 MiB per file. Exports write new numbered files to Downloads and can include public application IDs, external URLs and embedded local images. Review them before sharing. Restore replaces local presets, assets, preferences and the draft after confirmation. Automatic publishing is disabled on restore.

## Uninstall

Turn off **Launch on startup** in Settings if enabled. Back up any presets you want to keep, then choose **Quit** from the tray.

- **Windows** — Open **Settings → Apps**, find ncvqRPC in Installed apps or Apps & features and select **Uninstall**.
- **Debian or Ubuntu** — Remove the installed package with `sudo apt remove ncvq-rpc`.
- **AppImage or extracted archive** — Remove the AppImage or the extracted application files.

Local settings, caches and exported files may remain. See the [privacy policy](PRIVACY.md) for storage and removal details.

## Build from source

See the [developer guide](docs/CONTRIBUTING.md#build-from-source) for prerequisites, local builds, packaging and [verification](docs/CONTRIBUTING.md#verification).

## Project

[MIT license](LICENSE) · [Contributing](docs/CONTRIBUTING.md) · [Privacy policy](PRIVACY.md) · [Report a vulnerability](docs/SECURITY.md)
