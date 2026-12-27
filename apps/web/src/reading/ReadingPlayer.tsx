import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReadingContent } from '../generated/schema.ts'
import {
  answersFromApi,
  answersToApi,
  loadDraft,
  saveDraft,
} from './draftStorage.ts'
import { DiagramFigure } from './DiagramLabelQuestion.tsx'
import { StudyTimerPauseButton, StudyTimerPausedOverlay } from '../exam/StudyTimerControls.tsx'
import { useStudyTimerPause } from '../exam/useStudyTimerPause.ts'
import { ExamTimer } from './ExamTimer.tsx'
import { PassagePane } from './PassagePane.tsx'
import { QuestionNavigator } from './QuestionNavigator.tsx'
import { QuestionRenderer } from './QuestionRenderer.tsx'
import {
  flattenQuestions,
  isDiagramQuestionType,
  passageForQuestion,
} from './readingModel.ts'
import {
  AUTOSAVE_DELAY_MS,
  type AnswerValue,
  type PassageHighlight,
  type PassageNote,
  type ReadingDraft,
  type SubmitResult,
} from './types.ts'

type ReadingPlayerProps = {
  attemptId: string
  title: string
  durationSec: number
  startedAt: string
  reading: ReadingContent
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

function createId(): string {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function restoreDraft(
  attemptId: string,
  initialAnswers: Record<string, unknown>,
  preview = false,
): ReadingDraft {
  const local = preview ? null : loadDraft(attemptId)
  if (local) {
    return local
  }
  const restored = answersFromApi(initialAnswers)
  return {
    answers: restored.answers,
    highlights: restored.highlights,
    notes: restored.notes,
    currentQuestion: 1,
    updatedAt: new Date().toISOString(),
  }
}

export function ReadingPlayer({
  attemptId,
  title,
  durationSec,
  startedAt,
  reading,
  initialAnswers,
  onAutosave,
  onSubmit,
  preview = false,
  timerPaused = false,
  timerPausedMs = 0,
  timerPauseStartedAt = null,
  onPause,
  onResume,
}: ReadingPlayerProps) {
  const questions = useMemo(() => flattenQuestions(reading), [reading])
  const [draft, setDraft] = useState<ReadingDraft>(() =>
    restoreDraft(attemptId, initialAnswers, preview),
  )
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<SubmitResult | null>(null)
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

  const current =
    questions.find((item) => item.question.number === draft.currentQuestion) ?? questions[0]
  const passage = passageForQuestion(reading, current?.question.number ?? 1)
  const passageQuestions = questions.filter(
    (item) => item.passageNumber === passage.passage_number,
  )

  function updateDraft(updater: (currentDraft: ReadingDraft) => ReadingDraft) {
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
      const payload = answersToApi(draft.answers, draft.highlights, draft.notes)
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
      const payload = answersToApi(
        latestDraft.current.answers,
        latestDraft.current.highlights,
        latestDraft.current.notes,
      )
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
            Reading result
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
            Reading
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

      <div
        className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-2"
        data-testid="reading-split-screen"
      >
        <PassagePane
          highlights={draft.highlights}
          notes={draft.notes}
          onAddNote={(quote, body) => {
            const note: PassageNote = {
              id: createId(),
              passageNumber: passage.passage_number,
              quote,
              body,
            }
            updateDraft((currentDraft) => ({
              ...currentDraft,
              notes: [...currentDraft.notes, note],
            }))
          }}
          onHighlight={(quote) => {
            const highlight: PassageHighlight = {
              id: createId(),
              passageNumber: passage.passage_number,
              quote,
            }
            updateDraft((currentDraft) => ({
              ...currentDraft,
              highlights: [...currentDraft.highlights, highlight],
            }))
          }}
          onSelectPassage={(passageNumber) => {
            const first = questions.find((item) => item.passageNumber === passageNumber)
            if (first) {
              selectQuestion(first.question.number)
            }
          }}
          passage={passage}
          passages={reading.passages}
        />

        <section className="min-h-0 overflow-y-auto px-5 py-5">
          <div className="space-y-6">
            {passageQuestions.map((item, index) => {
              const previous = passageQuestions[index - 1]
              const showGroup = !previous || previous.group !== item.group
              return (
                <div id={`question-${item.question.number}`} key={item.question.number}>
                  {showGroup ? (
                    <p className="mb-3 text-sm leading-6 text-neutral-600">{item.group.instruction}</p>
                  ) : null}
                  {showGroup && isDiagramQuestionType(item.group.type) ? (
                    <div className="mb-4">
                      <DiagramFigure group={item.group} />
                    </div>
                  ) : null}
                  <QuestionRenderer
                    group={item.group}
                    onChange={(value) => setAnswer(item.question.number, value)}
                    question={item.question}
                    showDiagramImage={!isDiagramQuestionType(item.group.type)}
                    value={draft.answers[String(item.question.number)]}
                  />
                </div>
              )
            })}
          </div>
        </section>
      </div>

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
            <h2 className="text-xl font-semibold text-neutral-900">Submit this Reading test?</h2>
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

