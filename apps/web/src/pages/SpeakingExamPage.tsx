import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import {
  autosaveSpeakingAttempt,
  getAttempt,
  pauseAttempt,
  resumeAttempt,
  speakingContentFromAttempt,
  submitSpeakingAttempt,
} from '../api/speaking.ts'
import type { AttemptRecord, SpeakingContent } from '../generated/schema.ts'
import { clearDraft, lastAttemptStorageKey } from '../speaking/draftStorage.ts'
import { SpeakingPlayer } from '../speaking/SpeakingPlayer.tsx'

export function SpeakingExamPage() {
  const { attemptId } = useParams()
  const [attempt, setAttempt] = useState<AttemptRecord | null>(null)
  const [speaking, setSpeaking] = useState<SpeakingContent | null>(null)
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
        setSpeaking(speakingContentFromAttempt(record))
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
          <Link className="mt-4 inline-block text-sm text-neutral-500" to="/speaking">
            Back to Speaking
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
          <Link className="mt-4 inline-block text-sm text-neutral-500" to="/speaking">
            Back to Speaking
          </Link>
        </div>
      </main>
    )
  }

  if (!attempt || !speaking || !attemptId) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <p className="text-sm text-neutral-500">Loading Speaking test…</p>
      </main>
    )
  }

  if (attempt.status !== 'in_progress') {
    return <Navigate replace to={`/attempts/${attemptId}/results`} />
  }

  return (
    <SpeakingPlayer
      attemptId={attemptId}
      durationSec={attempt.test?.duration_sec ?? 840}
      initialAnswers={attempt.answers}
      onAutosave={async (payload) => {
        await autosaveSpeakingAttempt(attemptId, payload)
      }}
      onPause={async () => {
        await pauseAttempt(attemptId)
      }}
      onResume={async () => {
        await resumeAttempt(attemptId)
      }}
      onSubmit={async (payload) => {
        const submitted = await submitSpeakingAttempt(attemptId, payload)
        clearDraft(attemptId)
        if (attempt.test_id) {
          localStorage.removeItem(lastAttemptStorageKey(attempt.test_id))
        }
        return { status: submitted.status }
      }}
      speaking={speaking}
      startedAt={attempt.started_at}
      timerPaused={attempt.timer_paused}
      timerPausedMs={attempt.timer_paused_ms}
      timerPauseStartedAt={attempt.timer_pause_started_at}
      title={attempt.test?.title ?? 'Speaking test'}
    />
  )
}
