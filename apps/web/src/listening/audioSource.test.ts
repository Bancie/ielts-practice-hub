import { describe, expect, it, vi } from 'vitest'
import { isStorageKey, resolveAudioSrc } from './audioSource.ts'

describe('listening audio source', () => {
  it('uses a relative sample URL directly', async () => {
    await expect(
      resolveAudioSrc({
        url: '/sample-audio/listening-part-1.mp3',
        duration_sec: 25,
        mime_type: 'audio/mpeg',
      }),
    ).resolves.toBe('/sample-audio/listening-part-1.mp3')
  })

  it('requests a presigned download for a storage key', async () => {
    const fetchDownload = vi.fn().mockResolvedValue('https://storage.example/signed')
    await expect(
      resolveAudioSrc(
        {
          url: 'listening/550e8400-e29b-41d4-a716-446655440000.mp3',
          storage_key: 'listening/550e8400-e29b-41d4-a716-446655440000.mp3',
          duration_sec: 25,
          mime_type: 'audio/mpeg',
        },
        fetchDownload,
      ),
    ).resolves.toBe('https://storage.example/signed')
    expect(fetchDownload).toHaveBeenCalledWith(
      'listening/550e8400-e29b-41d4-a716-446655440000.mp3',
    )
    expect(isStorageKey('listening/550e8400-e29b-41d4-a716-446655440000.mp3')).toBe(true)
  })
})
