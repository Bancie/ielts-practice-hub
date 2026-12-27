import { useState } from 'react'

export function useStudyTimerPause({
  preview = false,
  timerPaused = false,
  timerPausedMs = 0,
  timerPauseStartedAt = null,
  onPause,
  onResume,
}: {
  preview?: boolean
  timerPaused?: boolean
  timerPausedMs?: number
  timerPauseStartedAt?: string | null
  onPause?: () => Promise<void>
  onResume?: () => Promise<void>
}) {
  const [paused, setPaused] = useState(Boolean(timerPaused) && !preview)
  const [pausedMs, setPausedMs] = useState(timerPausedMs)
  const [pauseStartedAt, setPauseStartedAt] = useState<string | null>(
    timerPaused ? timerPauseStartedAt : null,
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const enabled = !preview && Boolean(onPause) && Boolean(onResume)

  async function pause() {
    if (!onPause) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onPause()
      setPaused(true)
      setPauseStartedAt(new Date().toISOString())
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to pause this attempt.')
    } finally {
      setBusy(false)
    }
  }

  async function resume() {
    if (!onResume) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onResume()
      if (pauseStartedAt) {
        const started = Date.parse(pauseStartedAt)
        if (!Number.isNaN(started)) {
          setPausedMs((current) => current + Math.max(0, Date.now() - started))
        }
      }
      setPaused(false)
      setPauseStartedAt(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to resume this attempt.')
    } finally {
      setBusy(false)
    }
  }

  return { paused, pausedMs, pauseStartedAt, busy, error, enabled, pause, resume }
}
