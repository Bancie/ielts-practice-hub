import { afterEach, describe, expect, it, vi } from 'vitest'
import { uploadSpeakingRecording } from './upload.ts'

describe('uploadSpeakingRecording', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('requests a speaking upload URL, puts the compressed blob, and returns the storage key', async () => {
    const blob = new Blob(['opus-bytes'], { type: 'audio/webm' })
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/media/uploads')) {
        expect(init?.method).toBe('POST')
        expect(JSON.parse(String(init?.body))).toEqual({
          purpose: 'speaking_recording',
          mime_type: 'audio/webm',
          byte_size: blob.size,
        })
        return new Response(
          JSON.stringify({
            storage_key: 'speaking/550e8400-e29b-41d4-a716-446655440099.webm',
            upload_url: 'https://storage.test/upload/speaking-key',
            method: 'PUT',
            headers: { 'Content-Type': 'audio/webm', 'Content-Length': String(blob.size) },
            expires_in: 300,
            max_bytes: 8_388_608,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (url === 'https://storage.test/upload/speaking-key') {
        expect(init?.method).toBe('PUT')
        expect(init?.body).toBe(blob)
        return new Response(null, { status: 200 })
      }
      throw new Error(`Unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const uploaded = await uploadSpeakingRecording({
      blob,
      mimeType: 'audio/webm',
      durationSec: 18,
    })

    expect(uploaded.storage_key).toBe('speaking/550e8400-e29b-41d4-a716-446655440099.webm')
    expect(uploaded.mime_type).toBe('audio/webm')
    expect(uploaded.byte_size).toBe(blob.size)
    expect(uploaded.duration_sec).toBe(18)
  })

  it('refuses to upload a recording over the speaking size cap', async () => {
    const blob = new Blob([new Uint8Array(8_388_609)], { type: 'audio/webm' })
    await expect(
      uploadSpeakingRecording({ blob, mimeType: 'audio/webm', durationSec: 12 }),
    ).rejects.toThrow(/cap|limit|size/i)
  })
})
