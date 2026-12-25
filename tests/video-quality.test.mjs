import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatVideoQuality, getVideoCodec, preferEfficientDecoding } from '../src/renderer/helpers/player/videoQuality.js'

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
    assert.equal(getVideoCodec('vp9.2'), 'VP9')
  })
})

describe('Default video selection', () => {
  it('prefers efficient decoding without changing manual choices or reordering audio options', () => {
    const tracks = [{ id: 2 }, { id: 5 }, { id: 3 }]
    const variants = [
      { id: 2, decodingInfos: [{ smooth: true, powerEfficient: false }] },
      { id: 3, decodingInfos: [{ smooth: true, powerEfficient: true }] },
      { id: 5, decodingInfos: [{ smooth: true, powerEfficient: true }] }
    ]
    assert.deepEqual(preferEfficientDecoding(tracks, variants), [{ id: 5 }, { id: 3 }])
    assert.deepEqual(tracks, [{ id: 2 }, { id: 5 }, { id: 3 }])
  })

  it('retains the original candidates if decoding information is unavailable', () => {
    const tracks = [{ id: 0 }, { id: 1 }]
    assert.deepEqual(preferEfficientDecoding(tracks, [{ id: 0, decodingInfos: [] }, { id: 1 }]), tracks)
  })
})
