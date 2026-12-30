# ncvqRPC privacy policy

ncvqRPC runs on your desktop. It has no project-operated account service, analytics endpoint or telemetry server. It does not ask for your Discord password or user token. This policy covers the source version in this repository. Available features vary by release.

## Local data

The app stores preferences, presets, imported images, timer information, the last manually published presence and draft recovery data in the desktop WebView. Remote images may be cached. Anyone with access to your desktop profile or exported files may be able to read that data.

You can delete presets and assets in the editor. Copies embedded in other presets or drafts remain until you remove them there. Exported JSON files in Downloads are separate copies. Backups can include images, links, app names and settings. Review them before sharing.

## Discord

ncvqRPC connects to the local Discord desktop client using a public application ID. Applying a presence sends the activity fields to Discord, including any text, timestamps, image references, party information and button links you include. Discord controls who can see the activity under your account settings. Startup publishing, applying on preset selection and reconnecting can resend a presence without another click.

## Automatic presence

Automatic presence is off by default. When enabled, the app checks running processes for your desktop user, using executable names, paths and start times to recognize apps. It can display a Steam installation folder name or a configured executable name. On Linux it can also read Spotify playback status, track title, artist and artwork URL through a local media interface.

The process list stays on your device. The selected activity, elapsed time or track information, available artwork references and configured global buttons may be shared through Discord while the editor is in the tray. Disable automatic presence in Settings and use **Stop** to clear an active presence. Choose **Quit** from the tray to exit.

## Software updates

Beginning with version 0.4.0, automatic checks request the latest stable release manifest from GitHub at startup and every six hours. Automatic downloads fetch the matching installer when an update is available. GitHub and its download hosts receive standard request information such as your IP address and the requested file. The updater sends no presets, Discord activity or process list. See the [GitHub privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

Use **Settings → Updates** to turn off automatic checks or downloads. A manual check still contacts GitHub.

## External services

Loading a preview, including a restored or imported draft, can request an HTTPS image before you apply a presence. The host can receive your IP address and the requested URL. Discord may also fetch published images. Opening a link uses your browser and contacts the destination. Use trusted presets and avoid private information in text, links and image URLs.

See the privacy policies of [Discord](https://discord.com/privacy), [Valve for Steam artwork](https://store.steampowered.com/privacy_agreement/) and [Spotify](https://www.spotify.com/legal/privacy-policy/). Other image hosts and linked sites have their own policies.

## Removing data and reporting concerns

Use **Settings → Open application data folder** to locate the app's data before [uninstalling](README.md#uninstall). After quitting, remove only the ncvqRPC data you intend to erase. WebView caches and exported files may be stored separately. Local deletion cannot erase data already received by other services.

[Report privacy or security concerns privately](docs/SECURITY.md). Use sample data in reports.
