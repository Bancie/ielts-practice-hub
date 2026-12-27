import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import {
  autosaveAttempt,
  getAttempt,
  pauseAttempt,
  resumeAttempt,
  submitAttempt,
  writingContentFromAttempt,
} from '../api/writing.ts'
import type { AttemptRecord, WritingContent } from '../generated/schema.ts'
import { clearDraft, lastAttemptStorageKey } from '../writing/draftStorage.ts'
import { WritingPlayer } from '../writing/WritingPlayer.tsx'

export function WritingExamPage() {
  const { attemptId } = useParams()
  const [attempt, setAttempt] = useState<AttemptRecord | null>(null)
  const [writing, setWriting] = useState<WritingContent | null>(null)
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
        setWriting(writingContentFromAttempt(record))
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
          <Link className="mt-4 inline-block text-sm text-neutral-500" to="/writing">
            Back to Writing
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
          <Link className="mt-4 inline-block text-sm text-neutral-500" to="/writing">
            Back to Writing
          </Link>
        </div>
      </main>
    )
  }

  if (!attempt || !writing || !attemptId) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <p className="text-sm text-neutral-500">Loading Writing test…</p>
      </main>
    )
  }

  if (attempt.status !== 'in_progress') {
    return <Navigate replace to={`/attempts/${attemptId}/results`} />
  }

  return (
    <WritingPlayer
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
        return { status: submitted.status }
      }}
      startedAt={attempt.started_at}
      timerPaused={attempt.timer_paused}
      timerPausedMs={attempt.timer_paused_ms}
      timerPauseStartedAt={attempt.timer_pause_started_at}
      title={attempt.test?.title ?? 'Writing test'}
      writing={writing}
    />
  )
}
