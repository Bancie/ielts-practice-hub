import type { RecordedClip, RecorderSession } from './types.ts'

export const DEFAULT_SPEAKING_MAX_BYTES = 8 * 1024 * 1024
export const SPEAKING_AUDIO_BITS_PER_SECOND = 32_000

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/ogg',
  'audio/mp4',
] as const

export function pickRecorderMimeType(
  isSupported: (mimeType: string) => boolean = defaultIsTypeSupported,
): string | null {
  return PREFERRED_MIME_TYPES.find((mimeType) => isSupported(mimeType)) ?? null
}

export function canonicalRecordingMimeType(mimeType: string): 'audio/webm' | 'audio/ogg' | 'audio/mp4' {
  const normalized = mimeType.split(';')[0]?.trim().toLowerCase() ?? ''
  if (normalized === 'audio/ogg') {
    return 'audio/ogg'
  }
  if (normalized === 'audio/mp4') {
    return 'audio/mp4'
  }
  return 'audio/webm'
}

export function assertRecordingSize(byteSize: number, maxBytes: number): void {
  if (byteSize <= 0) {
    throw new Error('The recording is empty.')
  }
  if (byteSize > maxBytes) {
    throw new Error('The recording is over the size cap.')
  }
}

function defaultIsTypeSupported(mimeType: string): boolean {
  return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mimeType)
}

export async function startBrowserRecording(
  maxBytes = DEFAULT_SPEAKING_MAX_BYTES,
): Promise<RecorderSession> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser cannot record audio.')
  }
  const mimeType = pickRecorderMimeType()
  if (!mimeType) {
    throw new Error('This browser cannot record compressed WebM or Opus audio.')
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const recorder = new MediaRecorder(stream, {
    mimeType,
    audioBitsPerSecond: SPEAKING_AUDIO_BITS_PER_SECOND,
  })
  const chunks: Blob[] = []
  let totalBytes = 0
  const startedAt = Date.now()

  recorder.addEventListener('dataavailable', (event) => {
    if (event.data.size <= 0) {
      return
    }
    totalBytes += event.data.size
    chunks.push(event.data)
    if (totalBytes > maxBytes && recorder.state !== 'inactive') {
      recorder.stop()
    }
  })
  recorder.start(250)

  return {
    stop: () =>
      new Promise<RecordedClip>((resolve, reject) => {
        const finish = () => {
          stream.getTracks().forEach((track) => track.stop())
          const canonical = canonicalRecordingMimeType(recorder.mimeType || mimeType)
          const blob = new Blob(chunks, { type: canonical })
          try {
            assertRecordingSize(blob.size, maxBytes)
            resolve({
              blob,
              mimeType: canonical,
              durationSec: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
            })
          } catch (caught) {
            reject(caught)
          }
        }
        recorder.addEventListener('stop', finish, { once: true })
        if (recorder.state === 'inactive') {
          finish()
          return
        }
        recorder.stop()
      }),
  }
}
