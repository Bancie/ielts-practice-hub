import { useEffect, useState } from 'react'
import { formatTimer, remainingSeconds } from './readingModel.ts'

type ExamTimerProps = {
  startedAt: string
  durationSec: number
  onExpire?: () => void
}

export function ExamTimer({ startedAt, durationSec, onExpire }: ExamTimerProps) {
  const [now, setNow] = useState(() => Date.now())
  const remaining = remainingSeconds(startedAt, durationSec, now)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now())
    }, 250)
    return () => window.clearInterval(timer)
  }, [])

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
