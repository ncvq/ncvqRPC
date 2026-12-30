# Contributing to ncvqRPC

Follow the [build instructions](README.md#build-from-source) and create a branch for your change. Open a pull request describing what changed, why, and how you tested it.

- Keep draft edits separate from the last published presence. Use simulated RPC for automated tests.
- Run `npm test`, `npm run build` and `cargo fmt --manifest-path src-tauri/Cargo.toml --check`. Add a regression test when fixing a bug.
- For UI changes, check light and dark themes, keyboard controls and narrow windows. Use sample data in screenshots.
- Inspect `git diff --cached` before committing. Keep local configuration, private images, preset exports and credentials out of contributions.

Report vulnerabilities [privately](SECURITY.md).
