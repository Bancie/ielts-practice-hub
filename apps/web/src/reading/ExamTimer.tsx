import { useEffect, useState } from 'react'
import { formatTimer, remainingSeconds } from './readingModel.ts'

type ExamTimerProps = {
  startedAt: string
  durationSec: number
  paused?: boolean
  pausedMs?: number
  pauseStartedAt?: string | null
  onExpire?: () => void
}

export function ExamTimer({
  startedAt,
  durationSec,
  paused = false,
  pausedMs = 0,
  pauseStartedAt = null,
  onExpire,
}: ExamTimerProps) {
  const [now, setNow] = useState(() => Date.now())
  const frozenAt = paused && pauseStartedAt ? Date.parse(pauseStartedAt) : now
  const current = Number.isNaN(frozenAt) ? now : frozenAt
  const remaining = remainingSeconds(startedAt, durationSec, current, pausedMs)

  useEffect(() => {
    if (paused) {
      return
    }
    const timer = window.setInterval(() => {
      setNow(Date.now())
    }, 250)
    return () => window.clearInterval(timer)
  }, [paused])

  useEffect(() => {
    if (remaining === 0) {
      onExpire?.()
    }
  }, [onExpire, remaining])

  return (
    <p
      className="rounded-full border border-white/80 bg-white/80 px-3 py-1 font-medium tabular-nums text-neutral-800"
      data-testid="exam-timer"
    >
      {formatTimer(remaining)}
    </p>
  )
}
