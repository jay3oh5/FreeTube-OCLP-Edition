# Security & Verification Policy

This document describes the security posture of **FreeTube (OCLP & Legacy GPU Edition)** and how anyone can independently audit the source code and distributed macOS binaries.

## Zero Added Telemetry & Privacy Guarantee

- **No Added Telemetry or Analytics:** This fork introduces **zero** telemetry, crash reporting, analytics, or tracking calls beyond upstream FreeTube.
- **No Credential or Token Collection:** This fork does not add any credential harvesting, account storage, or outbound data exfiltration. All YouTube/Invidious requests follow upstream FreeTube's existing local-first architecture.
- **Local-First Playback:** Video stream selection, codec labeling, and hardware-accelerated rendering all run locally inside Electron.

## Summary of Modifications vs. Upstream FreeTube

Compared to upstream `FreeTubeApp/FreeTube`, this fork only makes the following changes:

1. **Legacy GPU / OCLP Compatibility (`package.json`, `src/main/index.js`):**
   - Pins `electron` to `^42.5.2` (Chromium `<= 151`) to preserve OpenGL/ANGLE hardware acceleration on legacy Intel Macs using OpenCore Legacy Patcher, and keeps macOS 12 Monterey compatibility.
   - Uses Electron 42's stable clipboard API in `src/main/index.js` for link copying.
   - Pins `electron-context-menu` to `^4.1.2` and `electron-builder` to `^26.15.7`.
2. **Video Codec Selection & Labeling (`src/renderer/`):**
   - Enables `showVideoCodec: true` and `streaming.dontChooseCodecs` for manual DASH selection so alternate playable codecs (such as H.264/`avc1`, VP9, AV1) remain selectable in the resolution menu.
   - Formats resolution labels with codec names (and exact kbps when Shaka rounds bitrates to the same value) via `src/renderer/helpers/player/videoQuality.js`.
   - Keeps both AV1 and H.264 on VR streams (with VP9 as a fallback if neither is available) in `src/renderer/views/Watch/Watch.js`.
3. **Fork Maintenance & Packaging:**
   - Adds `.github/workflows/release-build.yml` for macOS x64 release packaging.
   - Removes `.github/dependabot.yml` and unused upstream automation workflows so automated PRs do not bump Electron past `42.x`.
   - Updates documentation (`README.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `SECURITY.md`).

## How to Independently Audit & Verify

1. **Inspect every source diff against upstream:**
   ```bash
   git remote add upstream https://github.com/FreeTubeApp/FreeTube.git
   git fetch upstream --tags
   git diff v0.26.1-beta..HEAD
   ```
2. **Verify the macOS app bundle signature & entitlements:**
   ```bash
   codesign --verify --deep --strict --verbose=1 /Applications/FreeTube.app
   codesign -dvv /Applications/FreeTube.app
   codesign -d --entitlements - /Applications/FreeTube.app
   ```
   *(Builds use ad-hoc signing (`identity: '-'`), so macOS Gatekeeper may warn on first launch unless cleared with `xattr -cr /Applications/FreeTube.app`.)*
3. **Inspect the bundled JavaScript inside `app.asar`:**
   ```bash
   npx @electron/asar extract /Applications/FreeTube.app/Contents/Resources/app.asar /tmp/freetube-audit
   ```
   You can diff `/tmp/freetube-audit/dist/` against a fresh local build from this repository (`pnpm run pack`).
4. **Verify network behavior:**
   Run the app while monitoring outbound connections (e.g., Little Snitch, Lulu, or `lsof -i -n -P | grep FreeTube`) to confirm only normal FreeTube traffic occurs.

## Reporting Security Issues

- For issues specific to this fork's packaging, Electron 42 pin, or codec-label changes, please open an issue at [FreeTube-OCLP-Edition/issues](https://github.com/jay3oh5/FreeTube-OCLP-Edition/issues).
- For upstream FreeTube vulnerabilities, please follow upstream [FreeTube's security guidelines](https://github.com/FreeTubeApp/FreeTube/security).
