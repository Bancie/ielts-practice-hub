import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { getProgress, syncLinearWeaknesses } from '../api/progress.ts'
import type { ProgressResponse, QuestionTypeTrend, SkillTrend } from '../generated/schema.ts'
import { formatBand } from '../results/feedback.ts'

function skillLabel(skill: string): string {
  return skill.charAt(0).toUpperCase() + skill.slice(1)
}

function typeLabel(questionType: string): string {
  return questionType.replaceAll('_', ' ')
}

function formatAccuracy(value: number | null | undefined): string | null {
  if (value == null) {
    return null
  }
  return `${Math.round(value * 100)}%`
}

function latestSkillPoint(trend: SkillTrend) {
  return trend.points[trend.points.length - 1]
}

function latestTypePoint(trend: QuestionTypeTrend) {
  return trend.points[trend.points.length - 1]
}

export function ProgressPage() {
  const [progress, setProgress] = useState<ProgressResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)

  useEffect(() => {
    let cancelled = false
    void getProgress()
      .then((payload) => {
        if (!cancelled) {
          setProgress(payload)
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Unable to load progress.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function onSync() {
    setSyncing(true)
    setSyncMessage(null)
    try {
      const result = await syncLinearWeaknesses()
      const refreshed = await getProgress()
      setProgress(refreshed)
      if (result.created > 0) {
        setSyncMessage(
          result.created === 1
            ? 'Created 1 Linear issue.'
            : `Created ${result.created} Linear issues.`,
        )
      } else if (result.linked > 0) {
        setSyncMessage('Linked existing Linear issues.')
      } else {
        setSyncMessage('No new Linear issues.')
      }
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : 'Unable to sync Linear issues.')
    } finally {
      setSyncing(false)
    }
  }

  const hasResults = Boolean(progress && progress.skills.length > 0)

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
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-900">Progress</h1>
        <p className="mt-3 max-w-xl text-base leading-7 text-neutral-600">
          Accuracy and band trends from stored results. A weakness is recurring when the
          same skill and question type appear in {progress?.recurring_attempt_threshold ?? 2}{' '}
          reviewed attempts.
        </p>
        {error ? (
          <p className="mt-4 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        {progress?.linear_configured ? (
          <button
            className="mt-6 rounded-full border border-white/80 bg-white/70 px-4 py-2 text-sm text-neutral-700 transition hover:bg-white disabled:opacity-60"
            disabled={syncing}
            onClick={() => {
              void onSync()
            }}
            type="button"
          >
            Sync Linear
          </button>
        ) : null}
        {syncMessage ? <p className="mt-3 text-sm text-neutral-600">{syncMessage}</p> : null}

        {!progress && !error ? (
          <p className="mt-8 text-sm text-neutral-500">Loading progress…</p>
        ) : null}

        {progress && !hasResults ? (
          <p className="mt-8 text-sm text-neutral-500">No scored attempts yet.</p>
        ) : null}

        {hasResults && progress ? (
          <div className="mt-8 space-y-8">
            <section>
              <h2 className="text-lg font-medium text-neutral-900">Skills</h2>
              <ul className="mt-4 space-y-3">
                {progress.skills.map((trend) => {
                  const latest = latestSkillPoint(trend)
                  const band = formatBand(latest?.band_score)
                  const accuracy = formatAccuracy(latest?.accuracy)
                  return (
                    <li
                      className="rounded-3xl border border-white/70 bg-white/75 px-5 py-4"
                      key={trend.skill}
                    >
                      <div className="flex items-baseline justify-between gap-4">
                        <p className="font-medium text-neutral-900">{skillLabel(trend.skill)}</p>
                        <p className="text-sm text-neutral-600">
                          {band ? `Band ${band}` : accuracy ?? 'Scored'}
                        </p>
                      </div>
                      <p className="mt-2 text-sm text-neutral-500">
                        {trend.points
                          .map((point) =>
                            point.band_score != null
                              ? formatBand(point.band_score)
                              : formatAccuracy(point.accuracy) ?? '—',
                          )
                          .join(' → ')}
                      </p>
                    </li>
                  )
                })}
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-medium text-neutral-900">Question types</h2>
              <ul className="mt-4 space-y-3">
                {progress.question_types.map((trend) => {
                  const latest = latestTypePoint(trend)
                  const accuracy = formatAccuracy(latest?.accuracy)
                  return (
                    <li
                      className="flex items-center justify-between gap-4 rounded-3xl border border-white/70 bg-white/75 px-5 py-4"
                      key={`${trend.skill}-${trend.question_type}`}
                    >
                      <div>
                        <p className="font-medium text-neutral-900">
                          {typeLabel(trend.question_type)}
                        </p>
                        <p className="mt-1 text-sm capitalize text-neutral-500">{trend.skill}</p>
                      </div>
                      <p className="text-sm text-neutral-600">
                        {accuracy ?? `${latest?.mistake_count ?? 0} misses`}
                      </p>
                    </li>
                  )
                })}
              </ul>
            </section>

            <section>
              <h2 className="text-lg font-medium text-neutral-900">Recurring weaknesses</h2>
              {progress.recurring_weaknesses.length === 0 ? (
                <p className="mt-4 text-sm text-neutral-500">No recurring weaknesses yet.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {progress.recurring_weaknesses.map((weakness) => (
                    <li
                      className="rounded-3xl border border-white/70 bg-white/75 px-5 py-4"
                      key={weakness.id}
                    >
                      <p className="font-medium text-neutral-900">
                        {skillLabel(weakness.skill)} · {typeLabel(weakness.question_type)}
                      </p>
                      <p className="mt-1 text-sm text-neutral-500">
                        Seen in {weakness.attempt_count} attempts
                        {weakness.book && weakness.unit
                          ? ` · ${weakness.book}, ${weakness.unit}`
                          : ''}
                      </p>
                      <p className="mt-3 flex flex-wrap gap-4 text-sm">
                        {weakness.latest_attempt_id ? (
                          <Link
                            className="text-neutral-600 hover:text-neutral-900"
                            to={`/attempts/${weakness.latest_attempt_id}/results`}
                          >
                            Open latest review
                          </Link>
                        ) : null}
                        {weakness.linear_issue_url && weakness.linear_issue_identifier ? (
                          <a
                            className="text-neutral-600 hover:text-neutral-900"
                            href={weakness.linear_issue_url}
                            rel="noreferrer"
                            target="_blank"
                          >
                            {weakness.linear_issue_identifier}
                          </a>
                        ) : null}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : null}
      </section>
    </main>
  )
}
