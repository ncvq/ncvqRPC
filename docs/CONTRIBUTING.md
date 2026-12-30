# Contributing to ncvqRPC

Follow the [build instructions](#build-from-source) and create a branch for your change. Open a pull request describing what changed, why, and how you tested it.

- Keep draft edits separate from the last published presence. Use simulated RPC for automated tests.
- Run `npm test`, `npm run build` and `cargo fmt --manifest-path src-tauri/Cargo.toml --check`. Add a regression test when fixing a bug.
- For UI changes, check light and dark themes, keyboard controls and narrow windows. Use sample data in screenshots.
- Inspect `git diff --cached` before committing. Keep local configuration, private images, preset exports and credentials out of contributions.

See the [Code signing policy](../CODE_SIGNING.md) for review and Windows release responsibilities.

Report vulnerabilities [privately](SECURITY.md).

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

## Verification

Run `npm test` for preset migration, validation, timers, export preservation and simulated Discord IPC. Run `npm run build` for TypeScript and Vite.

For live verification, check custom names, both images and tooltips, party size and timers in Discord. Check buttons from another account. Restart Discord with a draft edit pending and verify that the previous published activity returns. Check Stop, tray restore and startup separately on the target desktop.

See [Discord's Rich Presence guide](https://docs.discord.com/developers/discord-social-sdk/development-guides/setting-rich-presence).

## Stable updates

1. Review the release commit on `main`. Match the stable version in package.json, both lockfiles, Cargo.toml and tauri.conf.json. Use a new version for each release.
2. In GitHub Actions, open **Desktop → Run workflow** on `main`, select **Sign packages and create a stable release draft** and enter the short changelog. Regular builds and pull requests run without the signing secret.
3. After both builds pass, the job signs the final four installers, verifies them with the app's public key and creates a draft containing installers, signatures, `SHA256SUMS` and `latest.json`. Check the draft against the workflow commit. Add the Arch archive and third-party notices, then refresh the checksum file to cover any additions. If Windows publisher signing is enabled later, it must finish before updater signing.
4. Review the release notes and Windows publisher status. Publish as the latest stable release. Keep prereleases out of the stable feed. Confirm that [latest.json](https://github.com/ncvq/ncvqRPC/releases/latest/download/latest.json) resolves and test with an older updater-enabled installation. Leave published installer bytes unchanged.

The `updater-release` environment restricts `TAURI_SIGNING_PRIVATE_KEY` to deployments from the main branch. Keep a separate encrypted backup of the private key outside GitHub. Never put it in a frontend variable, build artifact or repository. Losing the key prevents existing installations from accepting new signatures. A planned key change requires a transition release signed by the old key.
