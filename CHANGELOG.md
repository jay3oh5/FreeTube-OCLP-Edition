# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.26.1-oclp.3] - 2026-12-26

### Added
- **Collapsible Per-Resolution Codec Drawers:** Every resolution tier starts collapsed with a clean chevron button; opening a resolution reveals all available codecs for that tier (including the currently playing codec, highlighted with a checkmark and subtle red tint) inside a recessed dark drawer with a thin red left guide bar.
- **Preferred Video Codec Setting:** Added **Preferred Video Codec** (`Auto (Recommended)`, `H.264`, `VP9`, `AV1`, `HEVC`) under Player Settings. Defaults to `Auto (Recommended)` and never drops your chosen resolution if the preferred codec isn't available.
- **Technical Hover Tooltips:** Hovering any resolution row or codec option shows Resolution, Codec, Frame rate, Bitrate, HDR/3D layout (when present), and clean Format ID (stripping SABR suffixes).
- **Per-Video Selection Memory:** Remembers your manually selected resolution, codec, and auto/ABR state when switching to audio-only and back on the same video.
- **Branch Dev Builds:** Updated `.github/workflows/release-build.yml` so non-tag workflow runs upload downloadable artifacts without overwriting published GitHub Releases.

### Changed
- **Cleaner Resolution Menu Labels:** Main rows now show only the resolution and red `4K` / `2K` / `HD` badge; only the currently playing resolution displays its codec in smaller, subtle gray text next to the badge.
- **Smarter Codec Selection Priority:** Prioritizes smooth playback strictly over power efficiency, then your preferred video codec, then existing fallback order (strictly after matching your chosen resolution).
- **Deterministic Codec Sorting & Duplicate Disambiguation:** Sorts codecs consistently (`H.264 → VP9 → AV1 → HEVC → VP8`) and adds frame rate or bitrate (`Mbps` / `kbps` / `bps`) only when needed to tell duplicate encodes apart.
- **Dropdown Sizing Fix:** Widened the `Preferred Video Codec` dropdown and increased arrow padding in `FtSelect` so `Auto (Recommended)` no longer clips.

### Fixed
- **Active Codec Placement:** Always keeps the currently playing codec on the main cover row for its resolution instead of burying it behind a different default codec.
- **Disappearing Rows on Collapse/Expand:** Preserved Shaka's native button-to-track index mapping and rebuilt drawers cleanly from the menu root so expanding or collapsing resolutions can never scramble or hide other rows.
- **Legacy Quality Menu Sync:** Updated the legacy quality selector to match the same collapsible design and fixed index lookup after DOM reordering.

## [0.26.1-oclp.2] - 2026-12-25

### Added
- **Codec Labels in Quality Menu:** Always display the video codec (`H.264`, `VP9`, `AV1`, `VP8`, `HEVC`) next to each resolution in both the Shaka and legacy quality menus (e.g., `1440p · AV1`, `1440p · VP9`, `2160p · H.264`).
- **Kbps Disambiguation:** Display exact kbps instead of rounded Mbps when multiple encodes share the same resolution and codec.

### Changed
- **Preserve All Playable Video Codecs:** Set `streaming.dontChooseCodecs` for manual DASH selection and `showVideoCodec: true` so Shaka keeps alternate codecs (including high-resolution H.264/`avc1` when YouTube provides it) selectable in the menu instead of discarding them.
- **Efficient Default Selection:** Kept smooth/power-efficient decoding preference when picking a default variant, preserving smooth playback on legacy Intel Macs while keeping every codec available manually.
- **VR Stream Filtering:** Retained both AV1 and H.264 on VR videos (and kept VP9 as a fallback when neither is available) across local DASH, SABR, and Invidious manifests.

## [0.26.1-oclp.1] - 2026-12-23

### Fixed
- **Upstream FreeTube v0.26.1 Hotfix Merge:**
  - Fixed token minter sometimes returning an invalid PO token, causing `Reloading player according to SABR request` errors (`#10192`).
  - Fixed frequent HTTP 403 errors during playback by no longer using the player response embedded in the HTML watch page (`#10230`).
  - Fixed YouTube Shorts failing to play when `secondary_info` is partially missing (`#10236`). Note: in certain cases some video information (such as channel icons and hashtags) may be missing; see upstream `#10239`.

### Changed
- **Version Bump:** Updated FreeTube base version from `0.26.0` to `0.26.1` while keeping `electron` pinned to `^42.5.2` (Chromium 148 / $\le 151$) for legacy GPU / OCLP hardware acceleration.

## [0.26.0-oclp.1] - 2026-11-02

### Added
- **Full Legacy GPU Hardware Acceleration:** Pinned runtime to Electron 42.11.18 (Chromium 148 / $\le 151$) to restore full OpenGL/ANGLE hardware rendering on Macs using OpenCore Legacy Patcher (OCLP).
- **macOS 12 Monterey Compatibility:** Retained compatibility for macOS 12+ (which upstream FreeTube dropped in v0.26.0).
- **GitHub Actions Cloud Release Pipeline:** Added automated CI/CD workflow (`.github/workflows/release-build.yml`) to compile and package standalone macOS x86_64 DMGs, ZIPs, and 7Z archives in the cloud.
- **Hardware Compatibility Documentation:** Added comprehensive breakdown in `README.md` and `RELEASE_NOTES.md` documenting all dropped Intel, NVIDIA, and AMD legacy GPUs.
- **Upstream Feature Ingestion:** Merged all 616 commits from upstream FreeTube v0.26.0:
  - Added SponsorBlock channel exclusions list (`#9508`).
  - Added player crash recovery button in the video info bar (`#9722`).
  - Added current/default Invidious instance information (`#9464`).
  - Added experimental setting toggle for hardware acceleration.

### Changed
- **Electron Main Process Clipboard API:** Adapted the link-copying routines in `src/main/index.js` to use Electron 42's stable clipboard API instead of the breaking `ClipboardItem` API introduced in Electron 44.
- **Dependency Locking:** Locked `electron` to `^42.5.2` (resolving to `42.11.18`), `electron-context-menu` to `^4.1.2`, and `electron-builder` to `^26.15.7`.

### Fixed
- **YouTube Playback Throttling:** Updated `youtubei.js` to `^18.3.0` and `googlevideo` to `^4.1.1` to resolve video stream buffering and format parsing failures.
- **Live Stream DVR Playback:** Updated `shaka-player` to `^5.3.3` to fix live and post-live DVR playback and font rendering issues.
- **Live Chat Auto-Scroll:** Fixed intermittent live chat auto-scrolling issues (`#10027`).
- **Invidious Playlist Limits:** Fixed playlist fetching being capped at 200 videos (`#9564`).
- **UI Tooltip Clipping:** Added automatic positioning for tooltips to prevent cutoff and unwanted scrollbars (`#9944`).
- **Database Decimal Precision:** Fixed default playback rate decimal-place overflow when reading from database (`#9997`).
