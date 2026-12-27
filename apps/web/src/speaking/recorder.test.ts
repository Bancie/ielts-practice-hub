import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SPEAKING_MAX_BYTES,
  SPEAKING_AUDIO_BITS_PER_SECOND,
  assertRecordingSize,
  canonicalRecordingMimeType,
  pickRecorderMimeType,
} from './recorder.ts'

describe('speaking recorder helpers', () => {
  it('prefers compressed WebM Opus when the browser supports it', () => {
    const mimeType = pickRecorderMimeType((candidate) => candidate === 'audio/webm;codecs=opus')
    expect(mimeType).toBe('audio/webm;codecs=opus')
    expect(canonicalRecordingMimeType(mimeType ?? '')).toBe('audio/webm')
    expect(SPEAKING_AUDIO_BITS_PER_SECOND).toBeLessThanOrEqual(48_000)
  })

  it('falls back through compressed formats and never selects WAV', () => {
    expect(pickRecorderMimeType((candidate) => candidate === 'audio/webm')).toBe('audio/webm')
    expect(pickRecorderMimeType((candidate) => candidate === 'audio/ogg;codecs=opus')).toBe(
      'audio/ogg;codecs=opus',
    )
    expect(pickRecorderMimeType(() => false)).toBeNull()
    expect(canonicalRecordingMimeType('audio/ogg;codecs=opus')).toBe('audio/ogg')
  })

  it('rejects empty or oversized recordings against the size cap', () => {
    expect(() => assertRecordingSize(0, DEFAULT_SPEAKING_MAX_BYTES)).toThrow(/empty/i)
    expect(() =>
      assertRecordingSize(DEFAULT_SPEAKING_MAX_BYTES + 1, DEFAULT_SPEAKING_MAX_BYTES),
    ).toThrow(/cap|limit|size/i)
    expect(() => assertRecordingSize(2048, DEFAULT_SPEAKING_MAX_BYTES)).not.toThrow()
  })
})
