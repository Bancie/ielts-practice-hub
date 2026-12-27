import { useEffect, useRef, useState } from 'react'
import type { components } from '../generated/openapi.d.ts'
import { resolveAudioSrc } from './audioSource.ts'

type ListeningPart = components['schemas']['ListeningPart']

type AudioPlayerProps = {
  attemptId: string
  parts: ListeningPart[]
}

type PlaybackState = {
  started: boolean
  finished: boolean
  partIndex: number
}

function playbackStorageKey(attemptId: string): string {
  return `ielts.listening.playback.${attemptId}`
}

function loadPlayback(attemptId: string): PlaybackState {
  const raw = localStorage.getItem(playbackStorageKey(attemptId))
  if (!raw) {
    return { started: false, finished: false, partIndex: 0 }
  }
  try {
    const parsed = JSON.parse(raw) as Partial<PlaybackState>
    return {
      started: Boolean(parsed.started),
      finished: Boolean(parsed.finished),
      partIndex: typeof parsed.partIndex === 'number' ? parsed.partIndex : 0,
    }
  } catch {
    return { started: false, finished: false, partIndex: 0 }
  }
}

function savePlayback(attemptId: string, state: PlaybackState): void {
  localStorage.setItem(playbackStorageKey(attemptId), JSON.stringify(state))
}

export function AudioPlayer({ attemptId, parts }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [restored] = useState(() => loadPlayback(attemptId))
  const [partIndex, setPartIndex] = useState(restored.partIndex)
  const [src, setSrc] = useState(parts[restored.partIndex]?.audio.url ?? parts[0]?.audio.url ?? '')
  const [status, setStatus] = useState<'idle' | 'playing' | 'finished' | 'error'>(
    restored.finished ? 'finished' : restored.started ? 'playing' : 'idle',
  )
  const [locked, setLocked] = useState(restored.started)
  const [volume, setVolume] = useState(1)

  const current = parts[partIndex] ?? parts[0]

  useEffect(() => {
    let cancelled = false
    if (!current) {
      return
    }
    void resolveAudioSrc(current.audio)
      .then((nextSrc) => {
        if (!cancelled) {
          setSrc(nextSrc)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error')
        }
      })
    return () => {
      cancelled = true
    }
  }, [current])

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume
    }
  }, [volume, src])

  async function playRecording() {
    const audio = audioRef.current
    if (!audio || locked) {
      return
    }
    setLocked(true)
    setStatus('playing')
    savePlayback(attemptId, { started: true, finished: false, partIndex })
    try {
      await audio.play()
    } catch {
      setStatus('error')
    }
  }

  function handleEnded() {
    if (partIndex < parts.length - 1) {
      const nextIndex = partIndex + 1
      setPartIndex(nextIndex)
      setStatus('playing')
      savePlayback(attemptId, { started: true, finished: false, partIndex: nextIndex })
      window.setTimeout(() => {
        void audioRef.current?.play().catch(() => setStatus('error'))
      }, 0)
      return
    }
    setStatus('finished')
    savePlayback(attemptId, { started: true, finished: true, partIndex })
  }

  return (
    <section className="border-b border-white/70 bg-white/70 px-5 py-3 backdrop-blur-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-neutral-800">
            Part {current?.part_number ?? 1} recording
          </p>
          <p className="text-sm text-neutral-500">
            {status === 'playing'
              ? restored.started
                ? 'Recording already played. The audio plays once.'
                : 'Recording playing. The audio plays once.'
              : status === 'finished'
                ? 'Recording finished. Check your answers.'
                : status === 'error'
                  ? 'Unable to play this recording.'
                  : 'The recording plays once. You cannot pause or rewind.'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-neutral-600">
            Volume
            <input
              aria-label="Volume"
              max={1}
              min={0}
              onChange={(event) => setVolume(Number(event.target.value))}
              step={0.05}
              type="range"
              value={volume}
            />
          </label>
          <button
            className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            disabled={locked}
            onClick={() => void playRecording()}
            type="button"
          >
            Play recording
          </button>
        </div>
      </div>
      <audio
        data-testid="listening-audio"
        onEnded={handleEnded}
        preload="auto"
        ref={audioRef}
        src={src}
      />
    </section>
  )
}
