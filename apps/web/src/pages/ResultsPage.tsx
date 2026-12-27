import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getAttempt, getAttemptReview } from '../api/reviews.ts'
import type { AttemptRecord, ReviewRecord } from '../generated/schema.ts'
import { ResultsView } from '../results/ResultsView.tsx'

export function ResultsPage() {
  const { attemptId } = useParams()
  const [attempt, setAttempt] = useState<AttemptRecord | null>(null)
  const [review, setReview] = useState<ReviewRecord | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!attemptId) {
      return
    }
    let cancelled = false
    void Promise.all([getAttempt(attemptId), getAttemptReview(attemptId)])
      .then(([attemptRecord, reviewRecord]) => {
        if (cancelled) {
          return
        }
        setAttempt(attemptRecord)
        setReview(reviewRecord)
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Unable to load this result.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [attemptId])

  if (!attemptId) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <p className="text-base text-neutral-700">Missing attempt id.</p>
      </main>
    )
  }

  if (error) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <div className="max-w-md text-center">
          <p className="text-base text-neutral-700">{error}</p>
          <Link className="mt-4 inline-block text-sm text-neutral-500" to="/results">
            Back to results
          </Link>
        </div>
      </main>
    )
  }

  if (!attempt) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <p className="text-sm text-neutral-500">Loading results…</p>
      </main>
    )
  }

  return <ResultsView attempt={attempt} review={review} />
}
