import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import {
  autosaveAttempt,
  getAttempt,
  pauseAttempt,
  readingContentFromAttempt,
  resumeAttempt,
  submitAttempt,
} from '../api/reading.ts'
import { clearDraft, lastAttemptStorageKey } from '../reading/draftStorage.ts'
import { ReadingPlayer } from '../reading/ReadingPlayer.tsx'
import type { AttemptRecord, ReadingContent } from '../generated/schema.ts'

export function ReadingExamPage() {
  const { attemptId } = useParams()
  const [attempt, setAttempt] = useState<AttemptRecord | null>(null)
  const [reading, setReading] = useState<ReadingContent | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!attemptId) {
      return
    }
    let cancelled = false
    void getAttempt(attemptId)
      .then((record) => {
        if (cancelled) {
          return
        }
        setAttempt(record)
        setReading(readingContentFromAttempt(record))
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Unable to load this attempt.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [attemptId])

  if (!attemptId) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <div className="max-w-md text-center">
          <p className="text-base text-neutral-700">Missing attempt id.</p>
          <Link className="mt-4 inline-block text-sm text-neutral-500" to="/reading">
            Back to Reading
          </Link>
        </div>
      </main>
    )
  }

  if (error) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <div className="max-w-md text-center">
          <p className="text-base text-neutral-700">{error}</p>
          <Link className="mt-4 inline-block text-sm text-neutral-500" to="/reading">
            Back to Reading
          </Link>
        </div>
      </main>
    )
  }

  if (!attempt || !reading || !attemptId) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <p className="text-sm text-neutral-500">Loading Reading test…</p>
      </main>
    )
  }

  if (attempt.status !== 'in_progress') {
    return <Navigate replace to={`/attempts/${attemptId}/results`} />
  }

  return (
    <ReadingPlayer
      attemptId={attemptId}
      durationSec={attempt.test?.duration_sec ?? 3600}
      initialAnswers={attempt.answers}
      onAutosave={async (answers) => {
        await autosaveAttempt(attemptId, answers)
      }}
      onPause={async () => {
        await pauseAttempt(attemptId)
      }}
      onResume={async () => {
        await resumeAttempt(attemptId)
      }}
      onSubmit={async (answers) => {
        const submitted = await submitAttempt(attemptId, answers)
        clearDraft(attemptId)
        if (attempt.test_id) {
          localStorage.removeItem(lastAttemptStorageKey(attempt.test_id))
        }
        return {
          raw_score: submitted.raw_score,
          band_score: submitted.band_score,
        }
      }}
      reading={reading}
      startedAt={attempt.started_at}
      timerPaused={attempt.timer_paused}
      timerPausedMs={attempt.timer_paused_ms}
      timerPauseStartedAt={attempt.timer_pause_started_at}
      title={attempt.test?.title ?? 'Reading test'}
    />
  )
}
