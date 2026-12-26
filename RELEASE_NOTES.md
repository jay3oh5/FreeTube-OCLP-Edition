# FreeTube v0.26.1 (OCLP & Legacy GPU Edition)

Welcome to the **FreeTube OCLP & Legacy GPU Edition** (`v0.26.1-oclp.3`).

This release is a community fork of FreeTube specifically tailored for Mac users running macOS on older, unsupported hardware using **OpenCore Legacy Patcher (OCLP)**, as well as any legacy systems that lost GPU hardware acceleration in modern Chromium versions.

---

## ⚡ Why This Fork Exists

Starting in **Chromium 152+** (and Electron 44+ in upstream FreeTube v0.26.0), the Chromium project permanently dropped the legacy OpenGL graphics backend on macOS, mandating a strict Metal-only pipeline via ANGLE. 

On older Intel Macs running modern macOS (Ventura, Sonoma, Sequoia) with OpenCore Legacy Patcher root patches:
* The legacy GPU drivers lack compliant Metal 3 support.
* Chromium 152+ fails to initialize the Metal backend, crashing the GPU process or permanently disabling hardware acceleration ("Software only").
* As a result, CPU usage spikes to 100%, causing severe video stuttering, dropped frames on YouTube (VP9/AV1), and sluggish window rendering.

**This release keeps Electron locked to 42.11.18 (Chromium 148 / $\le 151$)**, which retains full OpenGL/ANGLE GPU hardware acceleration and video decoding on legacy hardware, while bringing in **every single feature, bug fix, and extractor update** from upstream FreeTube v0.26.0.

---

## 🚀 What's New in v0.26.1-oclp.3

* **Cleaner Resolution Menu:** All resolutions start collapsed and focus on the resolution + red `4K` / `2K` / `HD` badge. Only the currently playing resolution displays its codec, in smaller subtle gray text next to the badge.
* **Expandable Per-Resolution Codec Drawers:** Click the arrow next to any resolution to open a darker inset drawer listing **every** codec available for that resolution — including the playing one, highlighted with a checkmark and soft red tint.
* **Preferred Video Codec Setting:** Added under **Settings → Player Settings** (defaults to `Auto (Recommended)`), letting you prefer `H.264`, `VP9`, `AV1`, or `HEVC` without ever dropping your selected resolution.
* **Smarter Playback Selection:** Smooth playback is strictly prioritized over power efficiency, followed by your preferred codec, while every codec stays manually selectable.
* **Hover Tooltips & Selection Memory:** Hover any row or codec option to view Resolution, Codec, Frame rate, Bitrate, HDR, and Format ID; switching to audio-only and back remembers your exact choice for that video.
* **Bug Fixes:** Fixed active codecs being buried inside drawers, extra tiers auto-opening, lower resolutions disappearing when collapsing/expanding, and `Auto (Recommended)` text clipping in Settings.

### Retained from v0.26.1-oclp.2

* **All Playable Codecs Preserved:** Prevents Shaka Player from discarding alternate video codecs (including high-resolution `avc1`/H.264 streams when YouTube offers them) before building the resolution menu.
* **Safer VR Codec Filtering:** Keeps both AV1 and H.264 for VR videos across local DASH, SABR, and Invidious manifests, and keeps VP9 as a fallback if neither is offered.

### Retained from v0.26.1-oclp.1

This release is based on upstream **FreeTube v0.26.1-beta** while keeping **Electron pinned to 42.x (Chromium 148 / $\le 151$)** for legacy GPU / OCLP hardware acceleration and macOS 12 Monterey support.

* **PO Token / SABR Fix:** Fixes the token minter sometimes returning an invalid PO token (`Reloading player according to SABR request`) ([FreeTube#10192](https://github.com/FreeTubeApp/FreeTube/pull/10192)).
* **403 Playback Error Fix:** Stops using the HTML watch page player response, resolving frequent `[BAD_HTTP_STATUS: 403]` playback errors ([FreeTube#10230](https://github.com/FreeTubeApp/FreeTube/pull/10230)).
* **YouTube Shorts Playback Fix:** Fixes Shorts failing to play when `secondary_info` is partially missing ([FreeTube#10236](https://github.com/FreeTubeApp/FreeTube/pull/10236)). *(Note: In certain cases, some video details such as channel icons and hashtags may be missing; see [FreeTube#10239](https://github.com/FreeTubeApp/FreeTube/issues/10239).)*

### Core OCLP Edition Highlights (retained from v0.26.0-oclp.1)

* **Hardware Acceleration Restored:** Runs on Electron `42.x` (Chromium 148), keeping GPU rendering smooth and CPU temperatures cool on OCLP machines.
* **macOS 12 Monterey Support Retained:** Upstream v0.26.0+ raised minimum requirements to macOS 13; this build continues to run on macOS 12 and above.

---

## 🖥️ Supported Legacy Mac Hardware & GPUs

This build provides hardware graphics acceleration for:

### 1. Intel Integrated Graphics
* **Intel HD Graphics 4000 (Ivy Bridge):**
  * MacBook Pro (13" & 15", Mid 2012 / Late 2012 Retina / Early 2013 Retina)
  * MacBook Air (11" & 13", Mid 2012)
  * Mac mini (Late 2012)
  * iMac (21.5" & 27", Late 2012 / Early 2013)
* **Intel HD Graphics 5000 / Iris 5100 / Iris Pro 5200 (Haswell):**
  * MacBook Pro (13" & 15", Late 2013 / Mid 2014)
  * MacBook Air (11" & 13", Mid 2013 / Early 2014)
  * Mac mini (Late 2014)
  * iMac (21.5", Mid 2014)
* **Intel HD Graphics 6000 / Iris 6100 / Iris Pro 6200 (Broadwell):**
  * MacBook Pro (13", Early 2015)
  * MacBook Air (13", Early 2015 – 2017)
  * iMac (21.5" & 27", Late 2015)
  * MacBook (12", Early 2015)
* **Intel HD Graphics 515 / 530 (Skylake):**
  * MacBook Pro (Late 2016)
  * MacBook (12", Early 2016)
  * iMac (Late 2015)
* **Pre-Metal Intel Legacy (HD 3000 / Sandy Bridge & older):**
  * MacBook Pro (2011), MacBook Air (2011), Mac mini (2011), MacBook (2010)

### 2. NVIDIA Dedicated Graphics
* **NVIDIA Kepler Architecture (GeForce GT 640M, GT 650M, GTX 660M, GTX 675MX, GTX 680MX, GT 750M):**
  * MacBook Pro (15" Retina, Mid 2012 / Early 2013 / Late 2013 / Mid 2014)
  * iMac (21.5" & 27", Late 2012 / Late 2013)
* **Pre-Metal NVIDIA (Tesla / Fermi: GeForce 9400M, 320M, 330M):**
  * MacBook Pro, Mac mini, MacBook (2008–2010)

### 3. AMD / ATI Dedicated Graphics
* **AMD GCN 1st – 3rd Gen (HD 7000 / 8000 series, R9 M290X, M370X, FirePro D300 / D500 / D700):**
  * Mac Pro ("Trash Can", Late 2013)
  * MacBook Pro (15" Retina, Mid 2015)
  * iMac (Retina 5K 27", Late 2014 / Mid 2015)
* **Pre-Metal TeraScale 1 & 2 (Radeon HD 2000–6000 series):**
  * iMac (2007–2011), MacBook Pro (2011), Mac Pro (2008–2012)

---

## 🍏 Note for Apple Silicon (M1/M2/M3/M4) Users

> **You do NOT need this fork.**
> 
> Apple Silicon Macs feature custom Apple GPUs with native, first-class **Metal** hardware architecture. They never relied on legacy OpenGL drivers or root patches, so hardware acceleration is **100% functional in official upstream FreeTube v0.26.0+**. If you are on an M-series Mac, please download the official upstream FreeTube releases. This fork is strictly built for older **Intel Macs** running OCLP.

---

## 📦 Installation on macOS (Intel x86_64)

1. Download [`freetube-0.26.1-oclp-mac-x64.dmg`](https://github.com/jay3oh5/FreeTube-OCLP-Edition/releases/download/v0.26.1-oclp.3/freetube-0.26.1-oclp-mac-x64.dmg).
2. Open the `.dmg` file and drag **FreeTube** to your **Applications** folder.
3. **First launch:**
   * Because this is a custom community build with an ad-hoc signature, macOS Gatekeeper may prompt on first launch.
   * Right-click (or Control-click) **FreeTube.app** in `/Applications` and select **Open**, then click **Open** in the dialog.
   * Alternatively, you can run in Terminal:
     ```bash
     xattr -cr /Applications/FreeTube.app
     ```
