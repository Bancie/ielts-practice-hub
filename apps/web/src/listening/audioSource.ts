import { apiFetch } from '../auth/api.ts'
import type { AudioMetadata, MediaDownloadResponse } from '../generated/schema.ts'

const STORAGE_KEY_RE =
  /^(listening|speaking|images)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp3|m4a|aac|ogg|webm|jpg|jpeg|png|webp)$/

export function isStorageKey(value: string): boolean {
  return STORAGE_KEY_RE.test(value)
}

export async function fetchMediaDownload(storageKey: string): Promise<string> {
  const response = await apiFetch('/media/downloads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ storage_key: storageKey }),
  })
  if (!response.ok) {
    throw new Error('Unable to load the Listening recording.')
  }
  const body = (await response.json()) as MediaDownloadResponse
  return body.download_url
}

export async function resolveAudioSrc(
  audio: AudioMetadata,
  fetchDownload: (storageKey: string) => Promise<string> = fetchMediaDownload,
): Promise<string> {
  const storageKey =
    (audio.storage_key && isStorageKey(audio.storage_key) && audio.storage_key) ||
    (isStorageKey(audio.url) ? audio.url : null)
  if (storageKey) {
    return fetchDownload(storageKey)
  }
  return audio.url
}
