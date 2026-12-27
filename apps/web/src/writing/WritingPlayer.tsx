import { useEffect, useRef, useState } from 'react'
import type { WritingContent } from '../generated/schema.ts'
import { StudyTimerPauseButton, StudyTimerPausedOverlay } from '../exam/StudyTimerControls.tsx'
import { useStudyTimerPause } from '../exam/useStudyTimerPause.ts'
import { ExamTimer } from '../reading/ExamTimer.tsx'
import { Task1PromptPane, Task2PromptPane } from './ChartPane.tsx'
import {
  answersFromApi,
  answersToApi,
  loadDraft,
  saveDraft,
} from './draftStorage.ts'
import {
  AUTOSAVE_DELAY_MS,
  type WritingDraft,
  type WritingSubmitResult,
  type WritingTaskId,
} from './types.ts'
import { countWords, isUnderMinimum } from './wordCount.ts'
import { WordCount } from './WordCount.tsx'

type WritingPlayerProps = {
  attemptId: string
  title: string
  durationSec: number
  startedAt: string
  writing: WritingContent
  initialAnswers: Record<string, unknown>
  onAutosave: (answers: Record<string, unknown>) => Promise<void>
  onSubmit: (answers: Record<string, unknown>) => Promise<WritingSubmitResult>
  preview?: boolean
  timerPaused?: boolean
  timerPausedMs?: number
  timerPauseStartedAt?: string | null
  onPause?: () => Promise<void>
  onResume?: () => Promise<void>
}

function restoreDraft(
  attemptId: string,
  initialAnswers: Record<string, unknown>,
  preview = false,
): WritingDraft {
  const local = preview ? null : loadDraft(attemptId)
  if (local) {
    return local
  }
  const restored = answersFromApi(initialAnswers)
  return {
    ...restored,
    currentTask: 'task1',
    updatedAt: new Date().toISOString(),
  }
}

export function WritingPlayer({
  attemptId,
  title,
  durationSec,
  startedAt,
  writing,
  initialAnswers,
  onAutosave,
  onSubmit,
  preview = false,
  timerPaused = false,
  timerPausedMs = 0,
  timerPauseStartedAt = null,
  onPause,
  onResume,
}: WritingPlayerProps) {
  const [draft, setDraft] = useState<WritingDraft>(() =>
    restoreDraft(attemptId, initialAnswers, preview),
  )
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const skipNextSave = useRef(true)
  const latestDraft = useRef(draft)
  const studyTimer = useStudyTimerPause({
    preview,
    timerPaused,
    timerPausedMs,
    timerPauseStartedAt,
    onPause,
    onResume,
  })

  useEffect(() => {
    latestDraft.current = draft
  }, [draft])

  const currentTask = draft.currentTask
  const currentText = currentTask === 'task1' ? draft.task1 : draft.task2
  const minWords =
    currentTask === 'task1' ? writing.task1.min_words : writing.task2.min_words
  const task1Count = countWords(draft.task1)
  const task2Count = countWords(draft.task2)
  const task1Short = isUnderMinimum(task1Count, writing.task1.min_words)
  const task2Short = isUnderMinimum(task2Count, writing.task2.min_words)

  function updateDraft(updater: (currentDraft: WritingDraft) => WritingDraft) {
    setDraft((currentDraft) => {
      const next = updater(currentDraft)
      return { ...next, updatedAt: new Date().toISOString() }
    })
  }

  useEffect(() => {
    if (preview) {
      return
    }
    saveDraft(attemptId, draft)
  }, [attemptId, draft, preview])

  useEffect(() => {
    if (preview) {
      return
    }
    if (skipNextSave.current) {
      skipNextSave.current = false
      return
    }
    if (submitted || studyTimer.paused) {
      return
    }
    const handle = window.setTimeout(() => {
      const payload = answersToApi(draft)
      setSaveState('saving')
      void onAutosave(payload)
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('error'))
    }, AUTOSAVE_DELAY_MS)
    return () => window.clearTimeout(handle)
  }, [draft, onAutosave, preview, submitted, studyTimer.paused])

  function setEssay(task: WritingTaskId, value: string) {
    updateDraft((currentDraft) => ({
      ...currentDraft,
      currentTask: task,
      [task]: value,
    }))
  }

  function selectTask(task: WritingTaskId) {
    updateDraft((currentDraft) => ({ ...currentDraft, currentTask: task }))
  }

  async function submitAttempt() {
    setSubmitting(true)
    setSubmitError(null)
    try {
      const payload = answersToApi(latestDraft.current)
      await onAutosave(payload)
      await onSubmit(payload)
      setSubmitted(true)
      setConfirmOpen(false)
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Unable to submit this attempt.')
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6 py-16">
        <section className="w-full max-w-lg rounded-[28px] border border-white/70 bg-white/70 p-10 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl">
          <p className="text-sm font-medium tracking-[0.18em] text-neutral-500 uppercase">
            Writing submitted
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-900">{title}</h1>
          <p className="mt-6 text-base leading-7 text-neutral-600">
            Both essays were stored and marked for review.
          </p>
          <a
            className="mt-8 inline-block text-sm text-neutral-500"
            href={`/attempts/${attemptId}/results`}
          >
            View feedback
          </a>
        </section>
      </main>
    )
  }

  return (
    <div className="flex min-h-svh flex-col bg-[#f5f5f7]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/70 bg-white/70 px-5 py-3 backdrop-blur-xl">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-neutral-500 uppercase">
            Writing
          </p>
          <h1 className="text-lg font-semibold text-neutral-900">{title}</h1>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-sm text-neutral-500">
            {preview
              ? 'Preview'
              : saveState === 'saving'
                ? 'Saving…'
                : saveState === 'saved'
                  ? 'Saved'
                  : saveState === 'error'
                    ? 'Save failed'
                    : 'Draft'}
          </p>
          <ExamTimer
            durationSec={durationSec}
            pauseStartedAt={studyTimer.pauseStartedAt}
            paused={studyTimer.paused}
            pausedMs={studyTimer.pausedMs}
            startedAt={startedAt}
          />
          {studyTimer.enabled ? (
            <StudyTimerPauseButton
              busy={studyTimer.busy}
              onPause={() => void studyTimer.pause()}
              paused={studyTimer.paused}
            />
          ) : null}
          {preview ? null : (
            <button
              className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
              onClick={() => setConfirmOpen(true)}
              type="button"
            >
              Submit
            </button>
          )}
        </div>
      </header>

      <div className="flex gap-2 border-b border-white/70 bg-white/50 px-5 py-3">
        {(['task1', 'task2'] as const).map((task) => {
          const selected = currentTask === task
          const short = task === 'task1' ? task1Short : task2Short
          return (
            <button
              aria-pressed={selected}
              className={`rounded-full px-4 py-2 text-sm font-medium ${
                selected
                  ? 'bg-neutral-900 text-white'
                  : 'border border-white/80 bg-white/70 text-neutral-700'
              }`}
              key={task}
              onClick={() => selectTask(task)}
              type="button"
            >
              {task === 'task1' ? 'Task 1' : 'Task 2'}
              {short ? ' · short' : ''}
            </button>
          )
        })}
      </div>

      <div
        className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-2"
        data-testid="writing-split-screen"
      >
        {currentTask === 'task1' ? (
          <Task1PromptPane task={writing.task1} />
        ) : (
          <Task2PromptPane task={writing.task2} />
        )}

        <section className="flex min-h-0 flex-col px-5 py-5">
          <label className="flex min-h-0 flex-1 flex-col">
            <span className="sr-only">
              {currentTask === 'task1' ? 'Task 1 answer' : 'Task 2 answer'}
            </span>
            <textarea
              className="min-h-[320px] flex-1 resize-none rounded-3xl border border-white/80 bg-white/80 px-4 py-4 text-base leading-7 text-neutral-900 outline-none ring-neutral-900/10 transition focus:ring-4"
              onChange={(event) => setEssay(currentTask, event.target.value)}
              spellCheck={false}
              value={currentText}
            />
          </label>
          <div className="mt-3 flex items-center justify-between gap-3">
            <WordCount minWords={minWords} text={currentText} />
          </div>
        </section>
      </div>

      <StudyTimerPausedOverlay
        busy={studyTimer.busy}
        error={studyTimer.error}
        onResume={() => void studyTimer.resume()}
        paused={studyTimer.paused}
      />

      {confirmOpen ? (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-neutral-900/20 px-6 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-xl">
            <h2 className="text-xl font-semibold text-neutral-900">Submit this Writing test?</h2>
            <p className="mt-2 text-sm leading-6 text-neutral-600">
              Both essays will be stored and marked for review. The attempt will close.
            </p>
            <ul className="mt-3 space-y-1 text-sm text-neutral-600">
              <li>
                Task 1: {task1Count} / {writing.task1.min_words} words
                {task1Short ? ' · Below minimum' : ''}
              </li>
              <li>
                Task 2: {task2Count} / {writing.task2.min_words} words
                {task2Short ? ' · Below minimum' : ''}
              </li>
            </ul>
            {submitError ? (
              <p className="mt-3 text-sm text-red-700" role="alert">
                {submitError}
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <button
                className="rounded-full border border-neutral-200 px-4 py-2 text-sm"
                onClick={() => setConfirmOpen(false)}
                type="button"
              >
                Keep working
              </button>
              <button
                className="rounded-full bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-60"
                disabled={submitting}
                onClick={() => void submitAttempt()}
                type="button"
              >
                Confirm submit
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
