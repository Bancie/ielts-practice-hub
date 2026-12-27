import { type FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  ImportValidationError,
  importTestJson,
  listDraftTests,
} from '../api/library.ts'
import type { TestRecord, ValidationIssueRecord } from '../generated/schema.ts'

export function ImportLibraryPage() {
  const navigate = useNavigate()
  const [jsonText, setJsonText] = useState('')
  const [drafts, setDrafts] = useState<TestRecord[]>([])
  const [errors, setErrors] = useState<ValidationIssueRecord[]>([])
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let cancelled = false
    void listDraftTests()
      .then((items) => {
        if (!cancelled) {
          setDrafts(items)
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setFormError(caught instanceof Error ? caught.message : 'Unable to load draft tests.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function onFileChosen(file: File | undefined) {
    if (!file) {
      return
    }
    setJsonText(await file.text())
    setErrors([])
    setFormError(null)
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setErrors([])
    setFormError(null)
    try {
      const parsed: unknown = JSON.parse(jsonText)
      const imported = await importTestJson(parsed)
      navigate(`/library/${imported.id}/preview`)
    } catch (caught) {
      if (caught instanceof SyntaxError) {
        setFormError('Paste valid JSON before importing.')
      } else if (caught instanceof ImportValidationError) {
        setErrors(caught.errors)
      } else {
        setFormError(caught instanceof Error ? caught.message : 'Unable to import this test.')
      }
    } finally {
      setPending(false)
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
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-900">
          Import tests
        </h1>
        <p className="mt-3 max-w-xl text-base leading-7 text-neutral-600">
          Paste normalized schema v1 JSON. Valid tests stay in draft until you preview and
          publish them.
        </p>

        <form className="mt-8 space-y-4" onSubmit={(event) => void onSubmit(event)}>
          <label className="block">
            <span className="text-sm text-neutral-600">JSON file</span>
            <input
              accept="application/json,.json"
              className="mt-2 block w-full text-sm text-neutral-700"
              onChange={(event) => void onFileChosen(event.target.files?.[0])}
              type="file"
            />
          </label>
          <label className="block">
            <span className="text-sm text-neutral-600">Test JSON</span>
            <textarea
              className="mt-2 min-h-56 w-full rounded-3xl border border-white/80 bg-white/80 px-4 py-3 font-mono text-sm leading-6 text-neutral-900 outline-none ring-neutral-900/10 focus:ring-4"
              onChange={(event) => setJsonText(event.target.value)}
              spellCheck={false}
              value={jsonText}
            />
          </label>
          {formError ? (
            <p className="text-sm text-red-700" role="alert">
              {formError}
            </p>
          ) : null}
          {errors.length > 0 ? (
            <div role="alert">
              <p className="text-sm font-medium text-neutral-900">Validation errors</p>
              <ul className="mt-3 space-y-2">
                {errors.map((issue) => (
                  <li
                    className="rounded-2xl border border-white/70 bg-white/75 px-4 py-3"
                    key={`${issue.field}:${issue.message}`}
                  >
                    <p className="font-mono text-xs text-neutral-500">{issue.field}</p>
                    <p className="mt-1 text-sm text-neutral-800">{issue.message}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <button
            className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            disabled={pending || jsonText.trim() === ''}
            type="submit"
          >
            {pending ? 'Importing…' : 'Import as draft'}
          </button>
        </form>

        <div className="mt-10">
          <h2 className="text-lg font-semibold text-neutral-900">Drafts</h2>
          <ul className="mt-4 space-y-3">
            {drafts.map((test) => (
              <li
                className="flex items-center justify-between gap-4 rounded-3xl border border-white/70 bg-white/75 px-5 py-4"
                key={test.id}
              >
                <div>
                  <p className="font-medium text-neutral-900">{test.title}</p>
                  <p className="mt-1 text-sm text-neutral-500">
                    {test.skill} · {test.slug}
                  </p>
                </div>
                <Link
                  className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
                  to={`/library/${test.id}/preview`}
                >
                  Preview
                </Link>
              </li>
            ))}
          </ul>
          {drafts.length === 0 ? (
            <p className="mt-4 text-sm text-neutral-500">No drafts yet.</p>
          ) : null}
        </div>
      </section>
    </main>
  )
}
