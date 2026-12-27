import { useEffect, useMemo, useRef, useState } from 'react'
import type { ListeningContent } from '../generated/schema.ts'
import { StudyTimerPauseButton, StudyTimerPausedOverlay } from '../exam/StudyTimerControls.tsx'
import { useStudyTimerPause } from '../exam/useStudyTimerPause.ts'
import { ExamTimer } from '../reading/ExamTimer.tsx'
import { QuestionNavigator } from '../reading/QuestionNavigator.tsx'
import { AudioPlayer } from './AudioPlayer.tsx'
import {
  answersFromApi,
  answersToApi,
  loadDraft,
  saveDraft,
} from './draftStorage.ts'
import { flattenQuestions, partForQuestion } from './listeningModel.ts'
import { MapFigure, QuestionRenderer } from './QuestionRenderer.tsx'
import {
  AUTOSAVE_DELAY_MS,
  type AnswerValue,
  type ListeningDraft,
  type SubmitResult,
} from './types.ts'

type ListeningPlayerProps = {
  attemptId: string
  title: string
  durationSec: number
  startedAt: string
  listening: ListeningContent
  initialAnswers: Record<string, unknown>
  onAutosave: (answers: Record<string, unknown>) => Promise<void>
  onSubmit: (answers: Record<string, unknown>) => Promise<SubmitResult>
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
): ListeningDraft {
  const local = preview ? null : loadDraft(attemptId)
  if (local) {
    return local
  }
  return {
    answers: answersFromApi(initialAnswers),
    currentQuestion: 1,
    updatedAt: new Date().toISOString(),
  }
}

export function ListeningPlayer({
  attemptId,
  title,
  durationSec,
  startedAt,
  listening,
  initialAnswers,
  onAutosave,
  onSubmit,
  preview = false,
  timerPaused = false,
  timerPausedMs = 0,
  timerPauseStartedAt = null,
  onPause,
  onResume,
}: ListeningPlayerProps) {
  const questions = useMemo(() => flattenQuestions(listening), [listening])
  const [draft, setDraft] = useState<ListeningDraft>(() =>
    restoreDraft(attemptId, initialAnswers, preview),
  )
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<SubmitResult | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const skipNextSave = useRef(true)
  const studyTimer = useStudyTimerPause({
    preview,
    timerPaused,
    timerPausedMs,
    timerPauseStartedAt,
    onPause,
    onResume,
  })
  const latestDraft = useRef(draft)

  useEffect(() => {
    latestDraft.current = draft
  }, [draft])

  const current =
    questions.find((item) => item.question.number === draft.currentQuestion) ?? questions[0]
  const part = partForQuestion(listening, current?.question.number ?? 1)
  const partQuestions = questions.filter((item) => item.partNumber === part.part_number)

  function updateDraft(updater: (currentDraft: ListeningDraft) => ListeningDraft) {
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
    if (result || studyTimer.paused) {
      return
    }
    const handle = window.setTimeout(() => {
      const payload = answersToApi(draft.answers)
      setSaveState('saving')
      void onAutosave(payload)
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('error'))
    }, AUTOSAVE_DELAY_MS)
    return () => window.clearTimeout(handle)
  }, [draft, onAutosave, preview, result, studyTimer.paused])

  function setAnswer(questionNumber: number, value: AnswerValue) {
    updateDraft((currentDraft) => ({
      ...currentDraft,
      currentQuestion: questionNumber,
      answers: { ...currentDraft.answers, [String(questionNumber)]: value },
    }))
  }

  function selectQuestion(questionNumber: number) {
    updateDraft((currentDraft) => ({ ...currentDraft, currentQuestion: questionNumber }))
  }

  async function submitAttempt() {
    setSubmitting(true)
    setSubmitError(null)
    try {
      const payload = answersToApi(latestDraft.current.answers)
      await onAutosave(payload)
      const submitted = await onSubmit(payload)
      setResult(submitted)
      setConfirmOpen(false)
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Unable to submit this attempt.')
    } finally {
      setSubmitting(false)
    }
  }

  if (result) {
    return (
      <main className="flex min-h-svh items-center justify-center px-6 py-16">
        <section className="w-full max-w-lg rounded-[28px] border border-white/70 bg-white/70 p-10 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl">
          <p className="text-sm font-medium tracking-[0.18em] text-neutral-500 uppercase">
            Listening result
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-900">{title}</h1>
          <p className="mt-6 text-2xl font-semibold text-neutral-900">
            Raw score {result.raw_score ?? 0}
          </p>
          {result.band_score != null ? (
            <p className="mt-2 text-base text-neutral-600">Band {result.band_score.toFixed(1)}</p>
          ) : null}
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
      <header className="flex items-center justify-between gap-4 border-b border-white/70 bg-white/70 px-5 py-3 backdrop-blur-xl">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-neutral-500 uppercase">
            Listening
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

      <AudioPlayer attemptId={attemptId} parts={listening.parts} />

      <div className="flex flex-wrap gap-2 border-b border-white/70 bg-white/60 px-5 py-3">
        {listening.parts.map((item) => {
          const first = questions.find((question) => question.partNumber === item.part_number)
          const active = item.part_number === part.part_number
          return (
            <button
              className={`rounded-full px-3 py-1 text-sm ${
                active
                  ? 'bg-neutral-900 text-white'
                  : 'border border-white/80 bg-white/80 text-neutral-700'
              }`}
              key={item.part_number}
              onClick={() => {
                if (first) {
                  selectQuestion(first.question.number)
                }
              }}
              type="button"
            >
              Part {item.part_number}
            </button>
          )
        })}
      </div>

      <section className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        <div className="mx-auto max-w-3xl space-y-6">
          {partQuestions.map((item, index) => {
            const previous = partQuestions[index - 1]
            const showGroup = !previous || previous.group !== item.group
            return (
              <div id={`question-${item.question.number}`} key={item.question.number}>
                {showGroup ? (
                  <p className="mb-3 text-sm leading-6 text-neutral-600">{item.group.instruction}</p>
                ) : null}
                {showGroup && item.group.type === 'plan_map_diagram_labelling' ? (
                  <div className="mb-4">
                    <MapFigure group={item.group} />
                  </div>
                ) : null}
                <QuestionRenderer
                  group={item.group}
                  onChange={(value) => setAnswer(item.question.number, value)}
                  question={item.question}
                  showMapImage={item.group.type !== 'plan_map_diagram_labelling'}
                  value={draft.answers[String(item.question.number)]}
                />
              </div>
            )
          })}
        </div>
      </section>

      <QuestionNavigator
        answers={draft.answers}
        currentQuestion={current?.question.number ?? 1}
        onSelect={selectQuestion}
        questionNumbers={questions.map((item) => item.question.number)}
      />

      <StudyTimerPausedOverlay
        busy={studyTimer.busy}
        error={studyTimer.error}
        onResume={() => void studyTimer.resume()}
        paused={studyTimer.paused}
      />

      {confirmOpen ? (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-neutral-900/20 px-6 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-xl">
            <h2 className="text-xl font-semibold text-neutral-900">Submit this Listening test?</h2>
            <p className="mt-2 text-sm leading-6 text-neutral-600">
              Your answers will be graded and the attempt will close.
            </p>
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
