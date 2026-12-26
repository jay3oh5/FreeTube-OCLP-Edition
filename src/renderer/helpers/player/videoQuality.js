// Shaka uses these names when it appends a codec to a duplicate resolution.
const VIDEO_CODECS = new Map([
  ['av01', 'AV01'],
  ['avc1', 'AVC'],
  ['avc3', 'AVC'],
  ['vp09', 'VP9'],
  ['vp9', 'VP9'],
  ['vp8', 'VP8'],
  ['hev1', 'HEVC'],
  ['hvc1', 'HEVC']
])

const DISPLAY_CODEC_NAMES = {
  AV01: 'AV1',
  AVC: 'H.264',
  VP9: 'VP9',
  VP8: 'VP8',
  HEVC: 'HEVC'
}

/**
 * Legacy formats can include both video and audio in the codecs parameter.
 * @param {string | null | undefined} codecs
 * @returns {'AV01' | 'AVC' | 'VP9' | 'VP8' | 'HEVC' | undefined}
 */
export function getVideoCodec(codecs) {
  for (const codec of codecs?.split(',') ?? []) {
    const name = VIDEO_CODECS.get(codec.trim().split('.', 1)[0].toLowerCase())
    if (name) {
      return name
    }
  }
}

/**
 * Human-friendly label for a normalized video codec identifier.
 * @param {string | null | undefined} codecs
 * @returns {string | undefined}
 */
export function getDisplayVideoCodec(codecs) {
  const codec = getVideoCodec(codecs)
  return codec ? DISPLAY_CODEC_NAMES[codec] : undefined
}

/**
 * Mirror Shaka's Mbps formatting (one decimal place, trailing ".0" stripped).
 * @param {number} bandwidth Bits per second
 */
function formatMbps(bandwidth) {
  if (bandwidth >= 1e6) {
    return `${(bandwidth / 1e6).toFixed(1).replace(/\.0$/, '')} Mbps`
  }
  return `${Math.floor(bandwidth / 1e3)} Kbps`
}

const CODEC_SORT_RANK = {
  AVC: 0,
  VP9: 1,
  AV01: 2,
  HEVC: 3,
  VP8: 4
}

/**
 * Deterministic display sort rank for codecs at the same resolution:
 * H.264 → VP9 → AV1 → HEVC → VP8 → other.
 * @param {string | null | undefined} codecs
 */
export function getCodecSortRank(codecs) {
  const codec = getVideoCodec(codecs)
  return codec != null && codec in CODEC_SORT_RANK ? CODEC_SORT_RANK[codec] : 5
}

/**
 * Compute the normalized resolution height matching Shaka's ResolutionSelection.
 * @param {{ width?: number | null, height?: number | null, pixelAspectRatio?: string | null }} track
 */
export function getNormalizedHeight(track) {
  let trackHeight = track.height || 0
  let trackWidth = track.width || 0
  let hasSquarePixels = true

  if (track.pixelAspectRatio) {
    const parts = track.pixelAspectRatio.split(':').map(Number)
    if (parts.length === 2) {
      hasSquarePixels = parts[0] === parts[1]
    } else if (parts.length === 1) {
      hasSquarePixels = parts[0] === 1
    }
  }

  if (trackHeight > trackWidth && hasSquarePixels) {
    [trackWidth, trackHeight] = [trackHeight, trackWidth]
  }

  if (trackWidth && trackHeight && trackWidth / trackHeight > 16 / 9) {
    return Math.round(trackWidth * 9 / 16)
  }

  return trackHeight
}

/**
 * Check whether two role arrays contain the same elements.
 * @param {string[] | undefined} first
 * @param {string[] | undefined} second
 */
function hasSameElements(first = [], second = []) {
  if (first.length !== second.length) {
    return false
  }
  return first.every(value => second.includes(value))
}

/**
 * Extract the normalized primary video codec prefix (e.g. "av01", "vp09", "avc1").
 * @param {string | null | undefined} codecs
 */
function getNormalizedCodecPrefix(codecs) {
  const first = codecs?.split(',', 1)[0]?.trim().toLowerCase() ?? ''
  return first.split('.', 1)[0]
}

/**
 * Mirror Shaka Player 5.3.3's `updateResolutionSelection_()` filtering and sort
 * order so each rendered `.explicit-resolution` button maps cleanly to its track.
 * @param {shaka.extern.VideoTrack[]} videoTracks
 * @param {boolean} showVideoCodec
 */
export function getDisplayedVideoTracks(videoTracks, showVideoCodec = true) {
  const selectedTrack = videoTracks.find(track => track.active)

  const filtered = videoTracks.filter((track, idx) => {
    if (selectedTrack && !hasSameElements(selectedTrack.roles, track.roles)) {
      return false
    }
    if (selectedTrack && (selectedTrack.language !== track.language || selectedTrack.label !== track.label)) {
      return false
    }
    const otherIdx = videoTracks.findIndex(other => {
      let match = other.height === track.height &&
        other.bandwidth === track.bandwidth &&
        other.frameRate === track.frameRate &&
        other.hdr === track.hdr &&
        other.videoLayout === track.videoLayout &&
        other.language === track.language &&
        other.label === track.label &&
        hasSameElements(other.roles, track.roles)
      if (match && showVideoCodec && other.codecs && track.codecs) {
        match = getNormalizedCodecPrefix(other.codecs) === getNormalizedCodecPrefix(track.codecs)
      }
      return match
    })
    return otherIdx === idx
  })

  filtered.sort((a, b) => {
    if (b.height === a.height || a.height == null || b.height == null) {
      return b.bandwidth - a.bandwidth
    }
    return b.height - a.height
  })

  return filtered
}

/**
 * Build dynamic range, enhancement, and layout tags matching Shaka's labels.
 * @param {{ codecs?: string | null, hdr?: string | null, videoLayout?: string | null }} track
 */
function getTrackModifierTags(track) {
  const tags = []
  const prefix = getNormalizedCodecPrefix(track.codecs)
  if (prefix.startsWith('dovi') || prefix.startsWith('dvhe') || prefix.startsWith('dva1')) {
    tags.push('Dolby Vision')
  } else if (track.hdr === 'PQ' || track.hdr === 'HLG') {
    tags.push('HDR')
  }
  if (prefix.startsWith('lcevc')) {
    tags.push('LCEVC')
  }
  if ((track.videoLayout || '').includes('CH-STEREO')) {
    tags.push('3D')
  }
  return tags
}

/**
 * Format clean, guaranteed-distinguishable labels for a list of displayed video tracks.
 * Shows extra details (frame rate, Mbps, or exact kbps) only when needed to tell tracks apart.
 * @param {Array<{
 *   width?: number | null,
 *   height?: number | null,
 *   pixelAspectRatio?: string | null,
 *   codecs?: string | null,
 *   frameRate?: number | null,
 *   bandwidth?: number | null,
 *   hdr?: string | null,
 *   videoLayout?: string | null,
 *   qualityLabel?: string | null
 * }>} tracks
 * @returns {string[]}
 */
export function buildVideoQualityLabels(tracks) {
  const items = tracks.map(track => {
    const height = track.height && track.width ? getNormalizedHeight(track) : 0
    const baseHeight = height
      ? `${height}p`
      : (track.qualityLabel?.replace(/\s*\([^)]*\)$/, '').trim() ||
        (track.bandwidth ? formatMbps(track.bandwidth) : 'Unknown'))
    const roundedFps = track.frameRate ? Math.round(track.frameRate) : 0
    const tags = getTrackModifierTags(track)
    const codecName = getDisplayVideoCodec(track.codecs)
    const groupKey = [baseHeight, tags.join(' '), codecName || ''].join('|')
    const hasHighFps = roundedFps > 30
    return { track, baseHeight, roundedFps, tags, codecName, groupKey, hasHighFps }
  })

  const frameRatesOverall = new Set(items.filter(item => item.roundedFps > 0).map(item => item.roundedFps))

  // First pass: check whether multiple tracks share the same resolution + tags + codec.
  const groupCounts = new Map()
  for (const item of items) {
    groupCounts.set(item.groupKey, (groupCounts.get(item.groupKey) ?? 0) + 1)
  }

  const withFpsLabels = items.map(item => {
    const duplicatesInGroup = items.filter(other => other !== item && other.groupKey === item.groupKey)
    const fpsDiffersInGroup = duplicatesInGroup.some(other => other.roundedFps !== item.roundedFps)
    const showFps = item.roundedFps > 0 && ((frameRatesOverall.size > 1 && item.hasHighFps) || fpsDiffersInGroup)

    // Avoid duplicating "60" if qualityLabel already ends with fps (e.g. legacy "1080p60").
    let resolutionPart = item.baseHeight
    if (showFps && !resolutionPart.endsWith(`${item.roundedFps}`)) {
      resolutionPart += `${item.roundedFps}`
    }
    if (item.tags.length > 0) {
      resolutionPart += ` ${item.tags.join(' ')}`
    }
    const label = item.codecName ? `${resolutionPart} · ${item.codecName}` : resolutionPart
    return { ...item, label }
  })

  // Second pass: if two tracks still share the exact same label, distinguish by bitrate
  // (Mbps when rounded 1-decimal Mbps is unique, otherwise exact kbps).
  const labelCounts = new Map()
  for (const item of withFpsLabels) {
    labelCounts.set(item.label, (labelCounts.get(item.label) ?? 0) + 1)
  }

  return withFpsLabels.map(item => {
    if ((labelCounts.get(item.label) ?? 0) <= 1 || !item.track.bandwidth) {
      return item.label
    }

    const sameLabelItems = withFpsLabels.filter(other => other.label === item.label)
    const mbps = formatMbps(item.track.bandwidth)
    const mbpsCollides = sameLabelItems.some(other =>
      other !== item && other.track.bandwidth && formatMbps(other.track.bandwidth) === mbps
    )
    if (!mbpsCollides) {
      return `${item.label} (${mbps})`
    }

    const kbps = Math.round(item.track.bandwidth / 1000)
    const kbpsCollides = sameLabelItems.some(other =>
      other !== item && other.track.bandwidth && Math.round(other.track.bandwidth / 1000) === kbps
    )
    if (!kbpsCollides) {
      return `${item.label} (${kbps} kbps)`
    }

    // Last resort if even rounded kbps collides: show exact raw bps.
    return `${item.label} (${Math.round(item.track.bandwidth)} bps)`
  })
}

/**
 * Build concise labels for all codec options inside a single resolution drawer.
 * Shows just the codec name (e.g. `H.264`, `VP9`, `AV1`) unless two tracks in the
 * same drawer share a codec, in which case FPS or bitrate is added to tell them apart.
 * @param {Array<{
 *   codecs?: string | null,
 *   frameRate?: number | null,
 *   bandwidth?: number | null
 * }>} groupTracks
 * @returns {string[]}
 */
export function buildDrawerCodecLabels(groupTracks) {
  const items = groupTracks.map(track => {
    const codecName = getDisplayVideoCodec(track.codecs) || 'Unknown'
    const roundedFps = track.frameRate ? Math.round(track.frameRate) : 0
    return { track, codecName, roundedFps }
  })

  const withFps = items.map(item => {
    const sameCodec = items.filter(other => other !== item && other.codecName === item.codecName)
    const fpsDiffers = sameCodec.some(other => other.roundedFps !== item.roundedFps)
    const label = fpsDiffers && item.roundedFps > 0
      ? `${item.codecName} · ${item.roundedFps} FPS`
      : item.codecName
    return { ...item, label }
  })

  const labelCounts = new Map()
  for (const item of withFps) {
    labelCounts.set(item.label, (labelCounts.get(item.label) ?? 0) + 1)
  }

  return withFps.map(item => {
    if ((labelCounts.get(item.label) ?? 0) <= 1 || !item.track.bandwidth) {
      return item.label
    }

    const sameLabel = withFps.filter(other => other.label === item.label)
    const mbps = formatMbps(item.track.bandwidth)
    const mbpsCollides = sameLabel.some(other =>
      other !== item && other.track.bandwidth && formatMbps(other.track.bandwidth) === mbps
    )
    if (!mbpsCollides) {
      return `${item.label} (${mbps})`
    }

    const kbps = Math.round(item.track.bandwidth / 1000)
    const kbpsCollides = sameLabel.some(other =>
      other !== item && other.track.bandwidth && Math.round(other.track.bandwidth / 1000) === kbps
    )
    if (!kbpsCollides) {
      return `${item.label} (${kbps} kbps)`
    }

    return `${item.label} (${Math.round(item.track.bandwidth)} bps)`
  })
}

/**
 * Keep Shaka's resolution, frame rate, HDR and layout. Its codec suffix only
 * appears for some duplicates, so normalize it before adding our own.
 * @param {string} label
 * @param {string | null | undefined} codecs
 * @param {number} [bandwidth]
 */
export function formatVideoQuality(label, codecs, bandwidth) {
  const codec = getVideoCodec(codecs)
  if (!label || !codec) {
    return label
  }

  const name = DISPLAY_CODEC_NAMES[codec]
  const base = label.endsWith(` ${codec}`) ? label.slice(0, -codec.length - 1) : label

  // Shaka rounds Mbps to one decimal, which can hide the difference between
  // two encodes of the same resolution and codec.
  const resolution = base.replace(/ \([\d.]+ [KM]bps\)$/, '')
  if (resolution !== base && bandwidth) {
    return `${resolution} · ${name} (${Math.round(bandwidth / 1000)} kbps)`
  }
  return `${base} · ${name}`
}

/**
 * Build a plain-text hover tooltip with technical stream metadata.
 * @param {{
 *   width?: number | null,
 *   height?: number | null,
 *   codecs?: string | null,
 *   frameRate?: number | null,
 *   bandwidth?: number | null,
 *   hdr?: string | null,
 *   videoLayout?: string | null,
 *   itag?: string | number | null
 * }} track
 * @param {string | number | null} [formatId]
 */
export function buildVideoQualityTooltip(track, formatId = null) {
  const lines = []
  if (track.width && track.height) {
    lines.push(`Resolution: ${track.width} × ${track.height}`)
  }
  if (track.codecs) {
    lines.push(`Codec: ${track.codecs}`)
  }
  if (track.frameRate) {
    const fps = Number.isInteger(track.frameRate) ? track.frameRate : Number(track.frameRate.toFixed(2))
    lines.push(`Frame rate: ${fps} FPS`)
  }
  if (track.bandwidth) {
    lines.push(`Bitrate: ${formatMbps(track.bandwidth)} (${Math.round(track.bandwidth / 1000)} kbps)`)
  }
  if (track.hdr && track.hdr !== 'SDR') {
    lines.push(`HDR: ${track.hdr}`)
  }
  if ((track.videoLayout || '').includes('CH-STEREO')) {
    lines.push('Layout: 3D')
  }
  const id = formatId ?? track.itag
  if (id != null && id !== '') {
    // SabrManifestParser formats IDs as `${itag}-${lastModified}-${xtags}`.
    lines.push(`Format ID: ${String(id).split(/[-;]/, 1)[0]}`)
  }
  return lines.join('\n')
}

/**
 * Determine which displayed video tracks should be grouped in the Resolution menu:
 * - Every resolution tier (including 1440p, 2160p, and 4320p) collapses to one
 *   best primary track per `(height, highFpsBucket, tags)` group, picked via
 *   `preferEfficientDecoding()`.
 * - The UI auto-expands whichever resolution group is currently playing.
 *
 * @param {Array<{
 *   width?: number | null,
 *   height?: number | null,
 *   pixelAspectRatio?: string | null,
 *   codecs?: string | null,
 *   frameRate?: number | null,
 *   bandwidth?: number | null,
 *   hdr?: string | null,
 *   videoLayout?: string | null,
 *   qualityLabel?: string | null,
 *   active?: boolean
 * }>} displayedTracks
 * @param {shaka.extern.Variant[]} variants
 * @param {string} [preferredCodec='auto']
 * @param {shaka.extern.Track[]} [allVariantTracks=[]]
 */
export function buildCompactMenuPlan(displayedTracks, variants = [], preferredCodec = 'auto', allVariantTracks = []) {
  /** @type {Set<number>} */
  const primaryIndices = new Set()
  /** @type {Set<number>} */
  const alwaysExpandedIndices = new Set()
  /** @type {Map<string, number[]>} */
  const collapsibleGroups = new Map()
  /** @type {string[]} */
  const groupKeys = displayedTracks.map(() => '')
  /** @type {string[]} */
  const simpleLabels = displayedTracks.map(() => '')
  const frameRatesOverall = new Set(
    displayedTracks.filter(track => track.frameRate).map(track => Math.round(track.frameRate))
  )

  displayedTracks.forEach((track, index) => {
    const normHeight = track.height && track.width
      ? getNormalizedHeight(track)
      : (parseInt(track.qualityLabel, 10) || 0)
    const roundedFps = track.frameRate ? Math.round(track.frameRate) : 0
    const tags = getTrackModifierTags(track)
    const highFps = roundedFps > 30 ? roundedFps : 0

    let resolutionPart = normHeight ? `${normHeight}p` : (track.qualityLabel?.replace(/\s*\([^)]*\)$/, '').trim() || 'Unknown')
    if (frameRatesOverall.size > 1 && highFps && !resolutionPart.endsWith(`${highFps}`)) {
      resolutionPart += `${highFps}`
    }
    if (tags.length > 0) {
      resolutionPart += ` ${tags.join(' ')}`
    }
    simpleLabels[index] = resolutionPart

    const groupKey = `${normHeight}|${highFps}|${tags.join(' ')}`
    groupKeys[index] = groupKey
    if (!collapsibleGroups.has(groupKey)) {
      collapsibleGroups.set(groupKey, [])
    }
    collapsibleGroups.get(groupKey).push(index)
  })

  /** @type {Map<string, { primaryIndex: number, childIndices: number[] }>} */
  const groups = new Map()

  for (const [groupKey, indices] of collapsibleGroups.entries()) {
    if (indices.length === 1) {
      primaryIndices.add(indices[0])
      groups.set(groupKey, { primaryIndex: indices[0], childIndices: [] })
      continue
    }

    // Keep the currently playing track as the main cover row for its resolution.
    const activeIndex = indices.find(idx => displayedTracks[idx]?.active)
    if (activeIndex !== undefined) {
      primaryIndices.add(activeIndex)
      groups.set(groupKey, {
        primaryIndex: activeIndex,
        childIndices: indices.filter(idx => idx !== activeIndex)
      })
      continue
    }

    // Map each displayed track index to matching variant track(s) for scoring.
    const candidates = indices.map(index => {
      const track = displayedTracks[index]
      const matchingVariant = allVariantTracks.find(variant =>
        variant.width === track.width &&
        variant.height === track.height &&
        variant.videoCodec === track.codecs &&
        variant.frameRate === track.frameRate &&
        (variant.videoBandwidth || variant.bandwidth) === track.bandwidth
      )
      return {
        index,
        track,
        variant: matchingVariant ?? {
          id: -1 - index,
          videoCodec: track.codecs,
          codecs: track.codecs,
          bandwidth: track.bandwidth ?? 0
        }
      }
    })

    const ranked = preferEfficientDecoding(
      candidates.map(item => item.variant),
      variants,
      preferredCodec
    )
    const chosenVariant = ranked[0]
    const winner = candidates.find(item => item.variant === chosenVariant) ?? candidates[0]
    primaryIndices.add(winner.index)
    groups.set(groupKey, {
      primaryIndex: winner.index,
      childIndices: indices.filter(idx => idx !== winner.index)
    })
  }

  let hiddenCount = 0
  displayedTracks.forEach((track, index) => {
    if (!primaryIndices.has(index)) {
      hiddenCount++
    }
  })

  return {
    primaryIndices,
    alwaysExpandedIndices,
    groupKeys,
    groups,
    hiddenCount,
    simpleLabels
  }
}

/**
 * Rank tracks at an already-chosen resolution using:
 * 1. Smooth playback (`decodingInfos[0].smooth`)
 * 2. Power efficiency (`decodingInfos[0].powerEfficient`)
 * 3. User's preferred video codec (when not `'auto'`)
 * 4. Existing fallback order
 *
 * Never drops resolution — callers must filter by quality first.
 * @param {shaka.extern.Track[]} tracks Tracks at the requested resolution
 * @param {shaka.extern.Variant[]} variants Manifest variants containing `decodingInfos`
 * @param {string} [preferredCodec='auto'] `'auto' | 'AVC' | 'VP9' | 'AV01' | 'HEVC'`
 */
export function preferEfficientDecoding(tracks, variants, preferredCodec = 'auto') {
  if (tracks.length <= 1) {
    return tracks
  }

  const scores = new Map()
  for (const variant of variants) {
    const info = variant.decodingInfos?.[0]
    // Give smooth playback strictly higher weight than power efficiency so a
    // power-efficient stream predicted to stutter never ties with a smooth one.
    const score = (info?.smooth ? 2 : 0) + (info?.powerEfficient ? 1 : 0)
    scores.set(variant.id, score)
  }

  const bestScore = Math.max(...tracks.map(track => scores.get(track.id) ?? 0))
  let candidates = tracks.filter(track => (scores.get(track.id) ?? 0) === bestScore)

  if (preferredCodec && preferredCodec !== 'auto') {
    const matchingCodec = candidates.filter(track => getVideoCodec(track.videoCodec ?? track.codecs) === preferredCodec)
    if (matchingCodec.length > 0) {
      candidates = matchingCodec
    }
  }

  return candidates
}

/**
 * Prefer the user's chosen codec among already-resolution-matched legacy formats.
 * @param {object[]} formats
 * @param {string} [preferredCodec='auto']
 */
export function applyPreferredCodecToLegacy(formats, preferredCodec = 'auto') {
  if (!preferredCodec || preferredCodec === 'auto' || formats.length <= 1) {
    return formats
  }
  const matching = formats.filter(format => {
    const match = format.mimeType?.match(/codecs="([^"]+)"/)
    return getVideoCodec(match?.[1]) === preferredCodec
  })
  return matching.length > 0 ? matching : formats
}

/**
 * Snapshot the active DASH video track so switching to audio-only and back
 * restores the user's exact choice for the current video.
 * @param {string} videoId
 * @param {shaka.extern.Track} track
 */
export function captureManualVideoSelection(videoId, track) {
  return {
    videoId,
    originalVideoId: track.originalVideoId ?? null,
    width: track.width ?? null,
    height: track.height ?? null,
    codec: getVideoCodec(track.videoCodec),
    frameRate: track.frameRate ?? null,
    bandwidth: track.videoBandwidth ?? track.bandwidth ?? null
  }
}

/**
 * Restore the closest matching variant for a previously captured video selection.
 * @param {shaka.extern.Track[]} variants
 * @param {ReturnType<typeof captureManualVideoSelection>} saved
 */
export function findMatchingVideoVariant(variants, saved) {
  if (!saved || variants.length === 0) {
    return null
  }

  if (saved.originalVideoId) {
    const exact = variants.filter(variant => variant.originalVideoId === saved.originalVideoId)
    if (exact.length > 0) {
      return exact
    }
  }

  if (saved.width && saved.height) {
    let candidates = variants.filter(variant => variant.width === saved.width && variant.height === saved.height)
    if (candidates.length === 0) {
      return null
    }

    if (saved.codec) {
      const codecMatches = candidates.filter(variant => getVideoCodec(variant.videoCodec) === saved.codec)
      if (codecMatches.length > 0) {
        candidates = codecMatches
      }
    }

    if (saved.frameRate) {
      const roundedFps = Math.round(saved.frameRate)
      const fpsMatches = candidates.filter(variant => Math.round(variant.frameRate || 0) === roundedFps)
      if (fpsMatches.length > 0) {
        candidates = fpsMatches
      }
    }

    if (saved.bandwidth) {
      const closestDiff = Math.min(...candidates.map(variant =>
        Math.abs((variant.videoBandwidth ?? variant.bandwidth ?? 0) - saved.bandwidth)
      ))
      candidates = candidates.filter(variant =>
        Math.abs((variant.videoBandwidth ?? variant.bandwidth ?? 0) - saved.bandwidth) === closestDiff
      )
    }

    return candidates
  }

  return null
}
