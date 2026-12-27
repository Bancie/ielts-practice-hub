import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { getTest, publishTest } from '../api/library.ts'
import type {
  ListeningContent,
  ReadingContent,
  SpeakingContent,
  TestRecord,
  WritingContent,
} from '../generated/schema.ts'
import { ListeningPlayer } from '../listening/ListeningPlayer.tsx'
import { learnerPayload } from '../library/learnerPayload.ts'
import { ReadingPlayer } from '../reading/ReadingPlayer.tsx'
import { SpeakingPlayer } from '../speaking/SpeakingPlayer.tsx'
import type { RecordedClip, UploadedRecording } from '../speaking/types.ts'
import { WritingPlayer } from '../writing/WritingPlayer.tsx'

async function previewUpload(clip: RecordedClip): Promise<UploadedRecording> {
  return {
    storage_key: `preview/${clip.durationSec}`,
    duration_sec: Math.max(1, Math.round(clip.durationSec)),
    mime_type: clip.mimeType || 'audio/webm',
    byte_size: Math.max(1, clip.blob.size),
  }
}

export function DraftPreviewPage() {
  const { testId } = useParams()
  const navigate = useNavigate()
  const [test, setTest] = useState<TestRecord | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [startedAt] = useState(() => new Date().toISOString())

  useEffect(() => {
    if (!testId) {
      return
    }
    let cancelled = false
    void getTest(testId)
      .then((record) => {
        if (!cancelled) {
          setTest(record)
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Unable to load this draft.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [testId])

  async function onPublish() {
    if (!testId) {
      return
    }
    setPublishing(true)
    setError(null)
    try {
      const published = await publishTest(testId)
      const skillPath =
        published.skill === 'listening'
          ? '/listening'
          : published.skill === 'reading'
            ? '/reading'
            : published.skill === 'writing'
              ? '/writing'
              : '/speaking'
      navigate(skillPath)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to publish this test.')
    } finally {
      setPublishing(false)
    }
  }

  if (!testId) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <p className="text-base text-neutral-700">Missing test id.</p>
      </main>
    )
  }

  if (error && !test) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <div className="max-w-md text-center">
          <p className="text-base text-neutral-700">{error}</p>
          <Link className="mt-4 inline-block text-sm text-neutral-500" to="/library">
            Back to import
          </Link>
        </div>
      </main>
    )
  }

  if (!test) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6">
        <p className="text-sm text-neutral-500">Loading draft preview…</p>
      </main>
    )
  }

  const payload = learnerPayload(test.payload)
  const previewId = `preview-${test.id}`
  const noopSave = async () => undefined

  return (
    <div className="flex min-h-svh flex-col bg-[#f5f5f7]">
      <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-white/70 bg-white/80 px-5 py-3 backdrop-blur-xl">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-neutral-500 uppercase">
            Draft preview
          </p>
          <p className="text-sm text-neutral-600">
            Check numbering, media, and layout before learners can start this test.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            className="rounded-full border border-white/80 bg-white/70 px-4 py-2 text-sm text-neutral-700"
            to="/library"
          >
            Back to drafts
          </Link>
          {test.status === 'draft' ? (
            <button
              className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              disabled={publishing}
              onClick={() => void onPublish()}
              type="button"
            >
              {publishing ? 'Publishing…' : 'Publish'}
            </button>
          ) : (
            <p className="text-sm text-neutral-500">Published</p>
          )}
        </div>
      </div>
      {error ? (
        <p className="px-5 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {test.skill === 'reading' && payload.reading ? (
        <ReadingPlayer
          attemptId={previewId}
          durationSec={test.duration_sec}
          initialAnswers={{}}
          onAutosave={noopSave}
          onSubmit={async () => ({ raw_score: null, band_score: null })}
          preview
          reading={payload.reading as ReadingContent}
          startedAt={startedAt}
          title={test.title}
        />
      ) : null}
      {test.skill === 'writing' && payload.writing ? (
        <WritingPlayer
          attemptId={previewId}
          durationSec={test.duration_sec}
          initialAnswers={{}}
          onAutosave={noopSave}
          onSubmit={async () => ({ status: 'preview' })}
          preview
          startedAt={startedAt}
          title={test.title}
          writing={payload.writing as WritingContent}
        />
      ) : null}
      {test.skill === 'listening' && payload.listening ? (
        <ListeningPlayer
          attemptId={previewId}
          durationSec={test.duration_sec}
          initialAnswers={{}}
          listening={payload.listening as ListeningContent}
          onAutosave={noopSave}
          onSubmit={async () => ({ raw_score: null, band_score: null })}
          preview
          startedAt={startedAt}
          title={test.title}
        />
      ) : null}
      {test.skill === 'speaking' && payload.speaking ? (
        <SpeakingPlayer
          attemptId={previewId}
          durationSec={test.duration_sec}
          initialAnswers={{}}
          onAutosave={noopSave}
          onSubmit={async () => ({ status: 'preview' })}
          preview
          speaking={payload.speaking as SpeakingContent}
          startedAt={startedAt}
          title={test.title}
          uploadClip={previewUpload}
        />
      ) : null}
    </div>
  )
}
