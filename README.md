# ncvqRPC

A Linux Rich Presence editor built with Tauri 2, Rust and React. It uses the local Discord desktop socket. No account login, user token or image hosting service is required by the editor.

![The Midnight preset in the ncvqRPC editor with its live Discord preview](docs/editor.png)

## Get started

1. Download the Linux x86-64 archive from [Releases](https://github.com/ncvq/ncvqRPC/releases) or build from source. The prebuilt executable targets Arch Linux and needs GTK 3, WebKitGTK 4.1 and Ayatana AppIndicator.
2. Extract the archive and run `./ncvqrpc` from the extracted directory.
3. Open Discord desktop, edit a sample activity and select **Apply presence**. Closing the window keeps the app running. Choose **Quit** from the system tray to exit.

The default build includes a shared public application ID. You can use it without registering a Discord application.

## Build from source

```sh
git clone https://github.com/ncvq/ncvqRPC.git
cd ncvqRPC
npm ci
npm start
```


Use Node 22.18+ or 24+, Rust, the Tauri Linux build prerequisites, GTK 3, WebKitGTK and AppIndicator or Ayatana AppIndicator. Run `npm ci` once and `npm start` for development. For a standalone debug executable, run `npm run tauri -- build --debug --no-bundle` and open `src-tauri/target/debug/ncvqrpc`.

Optionally override the shared application ID with `VITE_DISCORD_APPLICATION_ID` in `.env.local` at build time or enter it in Settings. Advanced settings overrides the ID for one draft. Never enter a token or client secret.

## Workflow

- Open Discord desktop and enable activity sharing. The header reports connection and activity separately. Test connection checks the default ID without replacing a running presence.
- Start with a sample or choose **New presence**. Type in the editor or directly in the preview. Click or drag an attachment to work on its Discord field. Use the preview theme icon to cycle dark, light and application themes.
- Drop PNG, JPEG, WebP or GIF files onto a logo, badge or the asset library. Paste an image with Ctrl V. Files stay local. Larger still images are downscaled for storage. Crops produce static local images. External hosts can block cropping. Use a local copy in that case.
- Supply an accessible HTTPS URL or registered Discord asset key for publishing. Keys use a placeholder locally. HTTPS previews contact their hosts directly. Apply can explicitly omit local artwork and its tooltips while preserving the draft.
- **Save preset** stores the draft locally. **Apply presence** updates Discord. Reapplying unrelated edits keeps the running timer. **Reset timer** takes effect on the next Apply. **Stop** clears the activity. Reconnection uses the last acknowledged presence. Applying on selection and on startup are opt-in.
- Ctrl K opens commands. Ctrl N starts fresh, Ctrl S saves, Ctrl Shift S saves a copy, Ctrl Enter applies, Ctrl D duplicates, Ctrl O imports and Ctrl E exports. Ctrl B toggles the sidebar and Ctrl comma opens Settings. Undo and redo use Ctrl Z and Ctrl Shift Z. Text inputs keep native editing shortcuts.
- Linux startup uses an XDG autostart entry for the current executable. Enable it from a standalone build in a session that runs XDG autostart. Closing the window keeps Discord Rich Presence running by default. Use **Show ncvqRPC** in the tray to reopen the editor or **Quit** to exit. If your desktop lacks a tray, disable **Keep running in the tray when closed** in Settings → General.

## Data and privacy

The WebView stores presets, preferences, image copies and draft recovery locally. Space is subject to the WebView storage quota. Back up before clearing application data. Deleting a library item leaves embedded preset copies intact.

Import trusted JSON files only. Old single presets, preset arrays and backups are supported up to 32 MiB per file. Exports write new numbered files to Downloads and can include public application IDs, external URLs and embedded local images. Review them before sharing. Restore replaces local presets, assets, preferences and the draft after confirmation. Automatic publishing is disabled on restore.

## Verification

Run `npm test` for preset migration, validation, timers, export preservation and simulated Discord IPC. Run `npm run build` for TypeScript and Vite.

For live verification, check custom names, both images and tooltips, party size and timers in Discord. Check buttons from another account. Restart Discord with a draft edit pending and verify that the previous published activity returns. Check Stop, tray restore and startup separately on the target desktop.

See [Discord's Rich Presence guide](https://docs.discord.com/developers/discord-social-sdk/development-guides/setting-rich-presence).

## Project

[MIT license](LICENSE) · [Contributing](CONTRIBUTING.md) · [Report a vulnerability](SECURITY.md)
