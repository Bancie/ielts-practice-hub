import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { listReviews } from '../api/reviews.ts'
import type { ReviewRecord } from '../generated/schema.ts'
import { formatBand } from '../results/feedback.ts'

export function ResultsListPage() {
  const [reviews, setReviews] = useState<ReviewRecord[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void listReviews()
      .then((items) => {
        if (!cancelled) {
          setReviews(items)
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Unable to load results.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <main className="relative min-h-svh overflow-hidden px-6 py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.95),_transparent_42%),radial-gradient(circle_at_bottom,_rgba(210,220,235,0.55),_transparent_46%)]"
      />
      <section className="relative mx-auto w-full max-w-3xl rounded-[28px] border border-white/70 bg-white/65 p-10 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl">
        <Link className="text-sm text-neutral-500 hover:text-neutral-800" to="/">
          Back to hub
        </Link>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-900">Results</h1>
        <p className="mt-3 max-w-xl text-base leading-7 text-neutral-600">
          Open a reviewed attempt to see the score, mistakes, and recommended book Units.
        </p>
        {error ? (
          <p className="mt-4 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        <ul className="mt-8 space-y-3">
          {reviews.map((review) => (
            <li key={review.id}>
              <Link
                className="flex items-center justify-between gap-4 rounded-3xl border border-white/70 bg-white/75 px-5 py-4 transition hover:bg-white"
                to={`/attempts/${review.attempt_id}/results`}
              >
                <div>
                  <p className="font-medium capitalize text-neutral-900">{review.skill}</p>
                  <p className="mt-1 text-sm text-neutral-500">
                    {review.summary ?? 'Review saved'}
                  </p>
                </div>
                <p className="text-sm text-neutral-600">
                  {review.skill === 'writing' || review.skill === 'speaking'
                    ? review.band_score != null
                      ? `Band ${formatBand(review.band_score)}`
                      : 'Reviewed'
                    : review.raw_score != null
                      ? `${review.raw_score} / 40`
                      : 'Reviewed'}
                </p>
              </Link>
            </li>
          ))}
        </ul>
        {reviews.length === 0 && !error ? (
          <p className="mt-8 text-sm text-neutral-500">No reviews yet.</p>
        ) : null}
      </section>
    </main>
  )
}
