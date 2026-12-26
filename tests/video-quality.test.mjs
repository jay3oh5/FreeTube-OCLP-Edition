import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyPreferredCodecToLegacy,
  buildCompactMenuPlan,
  buildDrawerCodecLabels,
  buildVideoQualityLabels,
  buildVideoQualityTooltip,
  captureManualVideoSelection,
  findMatchingVideoVariant,
  formatVideoQuality,
  getCodecSortRank,
  getDisplayedVideoTracks,
  preferEfficientDecoding
} from '../src/renderer/helpers/player/videoQuality.js'

describe('Video quality menu', () => {
  it('labels individual qualities and distinguishes AV1 from AVC at any resolution', () => {
    assert.equal(formatVideoQuality('2160p', 'avc1.640033'), '2160p · H.264')
    assert.equal(formatVideoQuality('1440p', 'av01.0.12M.08'), '1440p · AV1')
    assert.equal(formatVideoQuality('720p', 'vp9'), '720p · VP9')
  })

  it('preserves frame rate and HDR without repeating Shaka codec suffixes', () => {
    assert.equal(formatVideoQuality('1440p60 HDR VP9', 'vp09.02.51.10'), '1440p60 HDR · VP9')
    assert.equal(formatVideoQuality('1440p60 HDR AV01', 'av01.0.13M.10'), '1440p60 HDR · AV1')
    assert.equal(formatVideoQuality('1440p AVC', 'avc1.640032'), '1440p · H.264')
  })

  it('distinguishes two bitrates Shaka rounds to the same value', () => {
    const label = '1440p (5.2 Mbps) AVC'
    assert.equal(formatVideoQuality(label, 'avc1.640032', 5200000), '1440p · H.264 (5200 kbps)')
    assert.equal(formatVideoQuality(label, 'avc1.640032', 5234000), '1440p · H.264 (5234 kbps)')
  })

  it('extracts video from legacy formats without treating audio as a video codec', () => {
    assert.equal(formatVideoQuality('720p', 'avc1.4d401f, mp4a.40.2'), '720p · H.264')
    assert.equal(formatVideoQuality('360p', 'opus, vp09.00.20.08'), '360p · VP9')
    assert.equal(formatVideoQuality('360p', 'mp4a.40.2'), '360p')
    assert.equal(formatVideoQuality('360p', undefined), '360p')
    assert.equal(formatVideoQuality('360p', null), '360p')
    assert.equal(formatVideoQuality('', 'avc1.4d401f'), '')
  })

  it('distinguishes duplicate resolution and codec tracks by frame rate or bitrate', () => {
    const fpsTracks = [
      { width: 2560, height: 1440, codecs: 'vp09.00.50.08', frameRate: 30, bandwidth: 6100000 },
      { width: 2560, height: 1440, codecs: 'vp09.00.50.08', frameRate: 24, bandwidth: 5200000 }
    ]
    assert.deepEqual(buildVideoQualityLabels(fpsTracks), [
      '1440p30 · VP9',
      '1440p24 · VP9'
    ])

    const mbpsTracks = [
      { width: 2560, height: 1440, codecs: 'vp09.00.50.08', frameRate: 30, bandwidth: 6100000 },
      { width: 2560, height: 1440, codecs: 'vp09.00.50.08', frameRate: 30, bandwidth: 5200000 }
    ]
    assert.deepEqual(buildVideoQualityLabels(mbpsTracks), [
      '1440p · VP9 (6.1 Mbps)',
      '1440p · VP9 (5.2 Mbps)'
    ])

    const kbpsTracks = [
      { width: 2560, height: 1440, codecs: 'avc1.640032', frameRate: 30, bandwidth: 5234000 },
      { width: 2560, height: 1440, codecs: 'avc1.640032', frameRate: 30, bandwidth: 5200000 }
    ]
    assert.deepEqual(buildVideoQualityLabels(kbpsTracks), [
      '1440p · H.264 (5234 kbps)',
      '1440p · H.264 (5200 kbps)'
    ])
  })

  it('keeps clean labels when tracks are already distinct and preserves HDR/60fps', () => {
    const tracks = [
      { width: 3840, height: 2160, codecs: 'av01.0.13M.10', frameRate: 60, hdr: 'PQ', bandwidth: 12000000 },
      { width: 2560, height: 1440, codecs: 'vp09.00.50.08', frameRate: 30, bandwidth: 6100000 },
      { width: 1920, height: 1080, codecs: 'avc1.640028', frameRate: 30, bandwidth: 4200000 }
    ]
    assert.deepEqual(buildVideoQualityLabels(tracks), [
      '2160p60 HDR · AV1',
      '1440p · VP9',
      '1080p · H.264'
    ])
  })

  it('builds technical hover tooltips and strips SABR suffixes from format IDs', () => {
    const tooltip = buildVideoQualityTooltip(
      { width: 2560, height: 1440, codecs: 'vp09.00.50.08', frameRate: 30, bandwidth: 6100000, hdr: 'PQ' },
      '271-1797943174192362-'
    )
    assert.equal(tooltip, [
      'Resolution: 2560 × 1440',
      'Codec: vp09.00.50.08',
      'Frame rate: 30 FPS',
      'Bitrate: 6.1 Mbps (6100 kbps)',
      'HDR: PQ',
      'Format ID: 271'
    ].join('\n'))
  })

  it('collapses all resolutions (including >1080p) to one best row per tier', () => {
    const displayedTracks = [
      { width: 3840, height: 2160, codecs: 'av01.0.12M.08', frameRate: 30, bandwidth: 12000000 },
      { width: 2560, height: 1440, codecs: 'vp09.00.50.08', frameRate: 30, bandwidth: 6000000 },
      { width: 2560, height: 1440, codecs: 'av01.0.12M.08', frameRate: 30, bandwidth: 5500000 },
      { width: 1920, height: 1080, codecs: 'av01.0.12M.08', frameRate: 30, bandwidth: 3000000 },
      { width: 1920, height: 1080, codecs: 'vp09.00.40.08', frameRate: 30, bandwidth: 3200000 },
      { width: 1920, height: 1080, codecs: 'avc1.640028', frameRate: 30, bandwidth: 3500000 },
      { width: 1280, height: 720, codecs: 'vp09.00.31.08', frameRate: 30, bandwidth: 1800000 },
      { width: 1280, height: 720, codecs: 'avc1.64001f', frameRate: 30, bandwidth: 2000000 }
    ]
    const allVariants = displayedTracks.map((track, idx) => ({
      id: idx + 1,
      width: track.width,
      height: track.height,
      videoCodec: track.codecs,
      frameRate: track.frameRate,
      videoBandwidth: track.bandwidth
    }))
    const manifestVariants = [
      { id: 2, decodingInfos: [{ smooth: true, powerEfficient: true }] },
      { id: 3, decodingInfos: [{ smooth: true, powerEfficient: false }] },
      { id: 4, decodingInfos: [{ smooth: true, powerEfficient: false }] },
      { id: 5, decodingInfos: [{ smooth: true, powerEfficient: true }] },
      { id: 6, decodingInfos: [{ smooth: true, powerEfficient: true }] },
      { id: 7, decodingInfos: [{ smooth: false, powerEfficient: true }] },
      { id: 8, decodingInfos: [{ smooth: true, powerEfficient: false }] }
    ]

    const plan = buildCompactMenuPlan(displayedTracks, manifestVariants, 'AVC', allVariants)
    assert.deepEqual([...plan.alwaysExpandedIndices], [])
    // 1440p picks smooth+efficient VP9 (index 1); 1080p picks smooth+efficient H.264 (index 5); 720p picks smooth H.264 (index 7).
    assert.deepEqual([...plan.primaryIndices].sort((a, b) => a - b), [0, 1, 5, 7])
    assert.equal(plan.hiddenCount, 4)
    assert.deepEqual(plan.groups.get('1440|0|'), { primaryIndex: 1, childIndices: [2] })
    assert.deepEqual(plan.groups.get('1080|0|'), { primaryIndex: 5, childIndices: [3, 4] })
    assert.deepEqual(plan.groups.get('720|0|'), { primaryIndex: 7, childIndices: [6] })
    assert.equal(plan.simpleLabels[5], '1080p')
    assert.equal(plan.simpleLabels[7], '720p')
  })

  it('always promotes the currently playing track as the cover row of its resolution group', () => {
    const displayedTracks = [
      { width: 2560, height: 1440, codecs: 'vp09.00.50.08', frameRate: 30, bandwidth: 6000000, active: false },
      { width: 2560, height: 1440, codecs: 'av01.0.12M.08', frameRate: 30, bandwidth: 5500000, active: true },
      { width: 1920, height: 1080, codecs: 'avc1.640028', frameRate: 30, bandwidth: 3500000, active: false },
      { width: 1920, height: 1080, codecs: 'vp09.00.40.08', frameRate: 30, bandwidth: 3200000, active: false }
    ]
    const allVariants = displayedTracks.map((track, idx) => ({
      id: idx + 1,
      width: track.width,
      height: track.height,
      videoCodec: track.codecs,
      frameRate: track.frameRate,
      videoBandwidth: track.bandwidth
    }))
    // Even though VP9 is rated smooth + powerEfficient and AV1 is not, active AV1 stays on top.
    const manifestVariants = [
      { id: 1, decodingInfos: [{ smooth: true, powerEfficient: true }] },
      { id: 2, decodingInfos: [{ smooth: true, powerEfficient: false }] },
      { id: 3, decodingInfos: [{ smooth: true, powerEfficient: true }] },
      { id: 4, decodingInfos: [{ smooth: true, powerEfficient: true }] }
    ]

    const plan = buildCompactMenuPlan(displayedTracks, manifestVariants, 'VP9', allVariants)
    assert.deepEqual(plan.groups.get('1440|0|'), { primaryIndex: 1, childIndices: [0] })
    assert.deepEqual(plan.groups.get('1080|0|'), { primaryIndex: 3, childIndices: [2] })
  })

  it('orders codecs deterministically as H.264 -> VP9 -> AV1 -> HEVC -> VP8', () => {
    assert.deepEqual(
      ['vp8', 'hev1.1.6.L150', 'av01.0.12M.08', 'vp09.00.50.08', 'avc1.640032'].sort(
        (a, b) => getCodecSortRank(a) - getCodecSortRank(b)
      ),
      ['avc1.640032', 'vp09.00.50.08', 'av01.0.12M.08', 'hev1.1.6.L150', 'vp8']
    )
  })

  it('keeps alternate codecs in displayed track list when showVideoCodec is enabled', () => {
    const videoTracks = [
      { active: true, roles: [], language: 'und', label: null, height: 1440, width: 2560, bandwidth: 5000000, frameRate: 30, hdr: 'SDR', videoLayout: null, codecs: 'av01.0.12M.08' },
      { active: false, roles: [], language: 'und', label: null, height: 1440, width: 2560, bandwidth: 5000000, frameRate: 30, hdr: 'SDR', videoLayout: null, codecs: 'vp09.00.50.08' },
      { active: false, roles: [], language: 'und', label: null, height: 1080, width: 1920, bandwidth: 3000000, frameRate: 30, hdr: 'SDR', videoLayout: null, codecs: 'avc1.640028' }
    ]
    assert.equal(getDisplayedVideoTracks(videoTracks, true).length, 3)
  })

  it('builds concise drawer codec labels and disambiguates duplicate codecs cleanly', () => {
    assert.deepEqual(
      buildDrawerCodecLabels([
        { codecs: 'avc1.640028', frameRate: 30, bandwidth: 3500000 },
        { codecs: 'vp09.00.40.08', frameRate: 30, bandwidth: 3200000 },
        { codecs: 'av01.0.12M.08', frameRate: 30, bandwidth: 3000000 }
      ]),
      ['H.264', 'VP9', 'AV1']
    )

    assert.deepEqual(
      buildDrawerCodecLabels([
        { codecs: 'vp09.00.50.08', frameRate: 30, bandwidth: 6100000 },
        { codecs: 'vp09.00.50.08', frameRate: 24, bandwidth: 5200000 },
        { codecs: 'av01.0.12M.08', frameRate: 30, bandwidth: 5000000 }
      ]),
      ['VP9 · 30 FPS', 'VP9 · 24 FPS', 'AV1']
    )

    assert.deepEqual(
      buildDrawerCodecLabels([
        { codecs: 'vp09.00.50.08', frameRate: 30, bandwidth: 6100000 },
        { codecs: 'vp09.00.50.08', frameRate: 30, bandwidth: 5200000 }
      ]),
      ['VP9 (6.1 Mbps)', 'VP9 (5.2 Mbps)']
    )
  })
})

describe('Default video selection', () => {
  it('prioritizes smooth playback strictly over power efficiency', () => {
    const tracks = [
      { id: 1, videoCodec: 'av01.0.12M.08' },
      { id: 2, videoCodec: 'vp09.00.50.08' },
      { id: 3, videoCodec: 'avc1.640032' }
    ]
    const variants = [
      { id: 1, decodingInfos: [{ smooth: false, powerEfficient: true }] },
      { id: 2, decodingInfos: [{ smooth: true, powerEfficient: false }] },
      { id: 3, decodingInfos: [{ smooth: false, powerEfficient: false }] }
    ]
    assert.deepEqual(preferEfficientDecoding(tracks, variants, 'auto'), [tracks[1]])
  })

  it('prefers smooth + power-efficient over smooth-only', () => {
    const tracks = [
      { id: 2, videoCodec: 'vp09.00.50.08' },
      { id: 5, videoCodec: 'avc1.640032' },
      { id: 3, videoCodec: 'av01.0.12M.08' }
    ]
    const variants = [
      { id: 2, decodingInfos: [{ smooth: true, powerEfficient: false }] },
      { id: 3, decodingInfos: [{ smooth: true, powerEfficient: true }] },
      { id: 5, decodingInfos: [{ smooth: true, powerEfficient: true }] }
    ]
    assert.deepEqual(preferEfficientDecoding(tracks, variants, 'auto'), [tracks[1], tracks[2]])
    assert.deepEqual(preferEfficientDecoding(tracks, variants, 'AV01'), [tracks[2]])
  })

  it('falls back when preferred codec is unavailable at the selected resolution', () => {
    const tracks = [
      { id: 1, videoCodec: 'vp09.00.50.08' },
      { id: 2, videoCodec: 'av01.0.12M.08' }
    ]
    const variants = [
      { id: 1, decodingInfos: [{ smooth: true, powerEfficient: true }] },
      { id: 2, decodingInfos: [{ smooth: true, powerEfficient: true }] }
    ]
    assert.deepEqual(preferEfficientDecoding(tracks, variants, 'AVC'), tracks)
  })

  it('applies preferred codec to legacy formats without removing other options', () => {
    const formats = [
      { height: 720, mimeType: 'video/webm; codecs="vp09.00.31.08, opus"' },
      { height: 720, mimeType: 'video/mp4; codecs="avc1.64001f, mp4a.40.2"' }
    ]
    assert.deepEqual(applyPreferredCodecToLegacy(formats, 'AVC'), [formats[1]])
    assert.deepEqual(applyPreferredCodecToLegacy(formats, 'AV01'), formats)
    assert.deepEqual(applyPreferredCodecToLegacy(formats, 'auto'), formats)
  })

  it('retains the original candidates if decoding information is unavailable', () => {
    const tracks = [{ id: 0 }, { id: 1 }]
    assert.deepEqual(preferEfficientDecoding(tracks, [{ id: 0, decodingInfos: [] }, { id: 1 }]), tracks)
  })
})

describe('Manual selection memory', () => {
  it('restores exact format ID or closest matching resolution, codec, fps, and bitrate', () => {
    const saved = captureManualVideoSelection('abc123', {
      originalVideoId: '271',
      width: 2560,
      height: 1440,
      videoCodec: 'vp09.00.50.08',
      frameRate: 30,
      videoBandwidth: 6100000
    })

    const variants = [
      { id: 1, originalVideoId: '313', width: 3840, height: 2160, videoCodec: 'vp09.00.51.08', frameRate: 30, videoBandwidth: 12000000 },
      { id: 2, originalVideoId: '271', width: 2560, height: 1440, videoCodec: 'vp09.00.50.08', frameRate: 30, videoBandwidth: 6100000 },
      { id: 3, originalVideoId: '400', width: 2560, height: 1440, videoCodec: 'av01.0.12M.08', frameRate: 30, videoBandwidth: 5200000 }
    ]
    assert.deepEqual(findMatchingVideoVariant(variants, saved), [variants[1]])

    // Fallback when format ID changes (e.g. manifest regenerated).
    const changedIdVariants = [
      { id: 10, originalVideoId: '999', width: 2560, height: 1440, videoCodec: 'vp09.00.50.08', frameRate: 24, videoBandwidth: 5200000 },
      { id: 11, originalVideoId: '998', width: 2560, height: 1440, videoCodec: 'vp09.00.50.08', frameRate: 30, videoBandwidth: 6050000 }
    ]
    assert.deepEqual(findMatchingVideoVariant(changedIdVariants, saved), [changedIdVariants[1]])
    assert.equal(findMatchingVideoVariant([variants[0]], saved), null)
  })
})
