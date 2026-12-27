import { apiBaseUrl, apiFetch } from '../auth/api.ts'
import { getAccessToken } from '../auth/session.ts'
import type { MediaUploadResponse } from '../generated/schema.ts'
import {
  DEFAULT_SPEAKING_MAX_BYTES,
  assertRecordingSize,
  canonicalRecordingMimeType,
} from './recorder.ts'
import type { UploadedRecording } from './types.ts'

export async function uploadSpeakingRecording(clip: {
  blob: Blob
  mimeType: string
  durationSec: number
}): Promise<UploadedRecording> {
  const mimeType = canonicalRecordingMimeType(clip.mimeType)
  assertRecordingSize(clip.blob.size, DEFAULT_SPEAKING_MAX_BYTES)

  const created = await apiFetch('/media/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      purpose: 'speaking_recording',
      mime_type: mimeType,
      byte_size: clip.blob.size,
    }),
  })
  if (created.status === 401) {
    throw new Error('Please sign in again.')
  }
  if (!created.ok) {
    throw new Error('Unable to start the recording upload.')
  }
  const upload = (await created.json()) as MediaUploadResponse
  const headers = new Headers()
  for (const [key, value] of Object.entries(upload.headers)) {
    if (key.toLowerCase() !== 'content-length') {
      headers.set(key, value)
    }
  }
  if (upload.upload_url.startsWith(apiBaseUrl())) {
    const token = getAccessToken()
    if (token) {
      headers.set('Authorization', `Bearer ${token}`)
    }
  }
  const stored = await fetch(upload.upload_url, {
    method: upload.method,
    headers,
    body: clip.blob,
  })
  if (!stored.ok) {
    throw new Error('Unable to upload the recording.')
  }
  return {
    storage_key: upload.storage_key,
    duration_sec: clip.durationSec,
    mime_type: mimeType,
    byte_size: clip.blob.size,
  }
}
