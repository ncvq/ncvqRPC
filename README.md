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

## Build from source

```sh
git clone https://github.com/ncvq/ncvqRPC.git
cd ncvqRPC
npm ci
npm start
```


Use Node 22.18+ or 24+, stable Rust and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform. Windows requires the MSVC toolchain and WebView2. Linux requires GTK 3, WebKitGTK 4.1 and AppIndicator or Ayatana AppIndicator.

To package locally, run `npm run tauri -- build --bundles nsis,msi` on Windows or `npm run tauri -- build --bundles deb,appimage` on Linux. Find the installers under `src-tauri/target/release/bundle`.

Optionally override the shared application ID with `VITE_DISCORD_APPLICATION_ID` in `.env.local` at build time or enter it in Settings. Advanced settings overrides the ID for one draft. Never enter a token or client secret.

## Workflow

- Open Discord desktop and enable activity sharing. The header reports connection and activity separately. Test connection checks the default ID without replacing a running presence.
- Start with a sample or choose **New presence**. Type in the editor or directly in the preview. Click or drag an attachment to work on its Discord field. Use the preview theme icon to cycle dark, light and application themes.
- Drop PNG, JPEG, WebP or GIF files onto a logo, badge or the asset library. Paste an image with Ctrl V. Files stay local. Larger still images are downscaled for storage. Crops produce static local images. External hosts can block cropping. Use a local copy in that case.
- Supply an accessible HTTPS URL or registered Discord asset key for publishing. Keys use a placeholder locally. HTTPS previews contact their hosts directly. Apply can explicitly omit local artwork and its tooltips while preserving the draft.
- **Save preset** stores the draft locally. **Apply presence** updates Discord. Reapplying unrelated edits keeps the running timer. **Reset timer** takes effect on the next Apply. **Stop** clears the activity. Reconnection uses the last acknowledged presence. Applying on selection and on startup are opt-in.
- Ctrl K opens commands. Ctrl N starts fresh, Ctrl S saves, Ctrl Shift S saves a copy, Ctrl Enter applies, Ctrl D duplicates, Ctrl O imports and Ctrl E exports. Ctrl B toggles the sidebar and Ctrl comma opens Settings. Undo and redo use Ctrl Z and Ctrl Shift Z. Text inputs keep native editing shortcuts.
- Launch on startup uses the current user’s Run key on Windows and XDG autostart on Linux. Enable it after installing or moving the executable to its permanent location. Closing the window keeps Discord Rich Presence running by default. Use **Show ncvqRPC** in the tray to reopen the editor or **Quit** to exit. If your desktop lacks a tray, disable **Keep running in the tray when closed** in Settings → General.

## Data and privacy

The WebView stores presets, preferences, image copies and draft recovery locally. Space is subject to the WebView storage quota. Back up before clearing application data. Deleting a library item leaves embedded preset copies intact.

Import trusted JSON files only. Old single presets, preset arrays and backups are supported up to 32 MiB per file. Exports write new numbered files to Downloads and can include public application IDs, external URLs and embedded local images. Review them before sharing. Restore replaces local presets, assets, preferences and the draft after confirmation. Automatic publishing is disabled on restore.

## Verification

Run `npm test` for preset migration, validation, timers, export preservation and simulated Discord IPC. Run `npm run build` for TypeScript and Vite.

For live verification, check custom names, both images and tooltips, party size and timers in Discord. Check buttons from another account. Restart Discord with a draft edit pending and verify that the previous published activity returns. Check Stop, tray restore and startup separately on the target desktop.

See [Discord's Rich Presence guide](https://docs.discord.com/developers/discord-social-sdk/development-guides/setting-rich-presence).

## Project

[MIT license](LICENSE) · [Contributing](CONTRIBUTING.md) · [Report a vulnerability](SECURITY.md)
