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

/**
 * Legacy formats can include both video and audio in the codecs parameter.
 * @param {string | null | undefined} codecs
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

  const name = codec === 'AV01' ? 'AV1' : codec === 'AVC' ? 'H.264' : codec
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
 * Apply Shaka's smooth and power-efficient decoding preferences only when
 * picking a default, leaving the full set of playable tracks in the menu.
 * @param {shaka.extern.Track[]} tracks Tracks at the requested resolution
 * @param {shaka.extern.Variant[]} variants
 */
export function preferEfficientDecoding(tracks, variants) {
  const scores = new Map()
  for (const variant of variants) {
    const info = variant.decodingInfos?.[0]
    scores.set(variant.id, Number(!!info?.smooth) + Number(!!info?.powerEfficient))
  }

  const best = Math.max(...tracks.map(track => scores.get(track.id) ?? 0))
  return tracks.filter(track => (scores.get(track.id) ?? 0) === best)
}
