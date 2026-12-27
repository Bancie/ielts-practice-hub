import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  autosaveAttempt,
  getAttempt,
  readingContentFromAttempt,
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
    return (
      <main className="flex min-h-svh items-center justify-center px-6 py-16">
        <section className="w-full max-w-lg rounded-[28px] border border-white/70 bg-white/70 p-10 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl">
          <p className="text-sm font-medium tracking-[0.18em] text-neutral-500 uppercase">
            Reading result
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-900">
            {attempt.test?.title ?? 'Reading test'}
          </h1>
          <p className="mt-6 text-2xl font-semibold text-neutral-900">
            Raw score {attempt.raw_score ?? 0}
          </p>
          {attempt.band_score != null ? (
            <p className="mt-2 text-base text-neutral-600">Band {attempt.band_score.toFixed(1)}</p>
          ) : null}
          <Link className="mt-8 inline-block text-sm text-neutral-500" to="/reading">
            Back to Reading
          </Link>
        </section>
      </main>
    )
  }

  return (
    <ReadingPlayer
      attemptId={attemptId}
      durationSec={attempt.test?.duration_sec ?? 3600}
      initialAnswers={attempt.answers}
      onAutosave={async (answers) => {
        await autosaveAttempt(attemptId, answers)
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
      title={attempt.test?.title ?? 'Reading test'}
    />
  )
}
