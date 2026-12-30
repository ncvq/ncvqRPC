# Code signing policy

The Windows installers for [ncvqRPC v0.2.0](https://github.com/ncvq/ncvqRPC/releases/tag/v0.2.0) are unsigned. The project has applied to [SignPath Foundation](https://signpath.org/) for Windows signing. No SignPath certificate has been issued to the project. Check each release for its signing status.

## Responsibilities

[**@ncvq**](https://github.com/ncvq) maintains the repository, reviews contributions and approves releases. For signing, the maintainer serves as committer, reviewer and signing approver. Anyone with repository write access or signing access must use multi-factor authentication. Outside contributions require maintainer review before merging.

## Windows release process

1. Review the release commit, including build scripts, dependencies and workflow changes. Use the [Desktop workflow](.github/workflows/desktop.yml) on GitHub-hosted runners to build and test the Windows packages.
2. For signed releases, submit the Windows artifacts from that workflow to SignPath. Restrict signing to ncvqRPC binaries with matching product names and versions. Exclude third-party binaries from signing.
3. The maintainer checks the repository, commit, workflow run and requested files before manually approving each signing request. Pull request builds are ineligible for release signing.
4. Verify the signatures of the installer and installed application before describing either as signed. Compute SHA-256 checksums from the final downloads. Link this policy from the release notes and specify which files are signed.

## Checking a download

Download the installer and `SHA256SUMS` from the [same release](https://github.com/ncvq/ncvqRPC/releases). In PowerShell, substitute the filename you downloaded.

```powershell
$file = ".\ncvqRPC_0.2.0_x64-setup.exe"
Get-FileHash -Algorithm SHA256 -LiteralPath $file
Get-AuthenticodeSignature -LiteralPath $file | Format-List Status, SignerCertificate
```

Compare the hash with the entry for that exact file. A matching checksum verifies consistency with the published file. For a signed download, also check for a valid signature and the signer named in the release notes. If either check conflicts with the release notes, do not run the file. [Report the discrepancy privately](docs/SECURITY.md).

See the [privacy policy](PRIVACY.md) for details on data handling.
