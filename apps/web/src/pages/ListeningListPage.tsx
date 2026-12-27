import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getAttempt, listListeningTests, startListeningAttempt } from '../api/listening.ts'
import { lastAttemptStorageKey } from '../listening/draftStorage.ts'
import type { TestRecord } from '../generated/schema.ts'

export function ListeningListPage() {
  const navigate = useNavigate()
  const [tests, setTests] = useState<TestRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void listListeningTests()
      .then((items) => {
        if (!cancelled) {
          setTests(items)
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Unable to load Listening tests.')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function startOrResume(test: TestRecord) {
    const existing = localStorage.getItem(lastAttemptStorageKey(test.id))
    if (existing) {
      try {
        const attempt = await getAttempt(existing)
        if (attempt.status === 'in_progress') {
          navigate(`/listening/attempts/${existing}`)
          return
        }
      } catch {
        // Start a fresh attempt if the saved one cannot be resumed.
      }
      localStorage.removeItem(lastAttemptStorageKey(test.id))
    }
    setPendingId(test.id)
    setError(null)
    try {
      const attempt = await startListeningAttempt(test.id)
      localStorage.setItem(lastAttemptStorageKey(test.id), attempt.id)
      navigate(`/listening/attempts/${attempt.id}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to start this Listening test.')
    } finally {
      setPendingId(null)
    }
  }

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
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-900">Listening</h1>
        <p className="mt-3 max-w-xl text-base leading-7 text-neutral-600">
          Choose a published test and continue in the exam player.
        </p>
        {error ? (
          <p className="mt-4 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        <ul className="mt-8 space-y-3">
          {tests.map((test) => {
            const resume = Boolean(localStorage.getItem(lastAttemptStorageKey(test.id)))
            return (
              <li
                className="flex items-center justify-between gap-4 rounded-3xl border border-white/70 bg-white/75 px-5 py-4"
                key={test.id}
              >
                <div>
                  <p className="font-medium text-neutral-900">{test.title}</p>
                  <p className="mt-1 text-sm text-neutral-500">
                    {Math.round(test.duration_sec / 60)} minutes
                  </p>
                </div>
                <button
                  className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                  disabled={pendingId === test.id}
                  onClick={() => void startOrResume(test)}
                  type="button"
                >
                  {resume ? 'Continue' : 'Start'}
                </button>
              </li>
            )
          })}
        </ul>
        {loading ? (
          <p className="mt-8 text-sm text-neutral-500">Loading Listening tests…</p>
        ) : null}
        {tests.length === 0 && !error && !loading ? (
          <p className="mt-8 text-sm text-neutral-500">No published Listening tests yet.</p>
        ) : null}
      </section>
    </main>
  )
}
