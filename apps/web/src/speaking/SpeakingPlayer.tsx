import { useEffect, useMemo, useRef, useState } from 'react'
import type { SpeakingContent } from '../generated/schema.ts'
import { StudyTimerPauseButton, StudyTimerPausedOverlay } from '../exam/StudyTimerControls.tsx'
import { useStudyTimerPause } from '../exam/useStudyTimerPause.ts'
import { ExamTimer } from '../reading/ExamTimer.tsx'
import { formatTimer } from '../reading/readingModel.ts'
import {
  answersFromApi,
  answersToApi,
  loadDraft,
  mediaRefsFromAnswers,
  saveDraft,
} from './draftStorage.ts'
import { startBrowserRecording } from './recorder.ts'
import {
  PART1_DURATION_SEC,
  PART2_PREP_SEC,
  PART2_SPEAK_SEC,
  PART3_DURATION_SEC,
  remainingFromStart,
} from './timers.ts'
import {
  AUTOSAVE_DELAY_MS,
  type RecordedClip,
  type RecorderSession,
  type SpeakingDraft,
  type SpeakingPart,
  type SpeakingRecording,
  type SpeakingSavePayload,
  type SpeakingSubmitResult,
  type UploadedRecording,
} from './types.ts'
import { uploadSpeakingRecording } from './upload.ts'

type SpeakingPlayerProps = {
  attemptId: string
  title: string
  durationSec: number
  startedAt: string
  speaking: SpeakingContent
  initialAnswers: Record<string, unknown>
  onAutosave: (payload: SpeakingSavePayload) => Promise<void>
  onSubmit: (payload: SpeakingSavePayload) => Promise<SpeakingSubmitResult>
  createRecorder?: () => Promise<RecorderSession>
  uploadClip?: (clip: RecordedClip) => Promise<UploadedRecording>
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
): SpeakingDraft {
  const local = preview ? null : loadDraft(attemptId)
  if (local) {
    return local
  }
  return {
    currentPart: 1,
    currentPrompt: 0,
    part2Phase: 'ready',
    part1StartedAt: new Date().toISOString(),
    part3StartedAt: null,
    prepStartedAt: null,
    speakStartedAt: null,
    answers: answersFromApi(initialAnswers),
    updatedAt: new Date().toISOString(),
  }
}

function savePayload(draft: SpeakingDraft): SpeakingSavePayload {
  return {
    answers: answersToApi(draft.answers),
    media_refs: mediaRefsFromAnswers(draft.answers),
  }
}

function recordingForPrompt(
  recordings: SpeakingRecording[],
  promptIndex: number,
): SpeakingRecording | undefined {
  return recordings.find((item, index) => (item.prompt_index ?? index) === promptIndex)
}

export function SpeakingPlayer({
  attemptId,
  title,
  durationSec,
  startedAt,
  speaking,
  initialAnswers,
  onAutosave,
  onSubmit,
  createRecorder = startBrowserRecording,
  uploadClip = uploadSpeakingRecording,
  preview = false,
  timerPaused = false,
  timerPausedMs = 0,
  timerPauseStartedAt = null,
  onPause,
  onResume,
}: SpeakingPlayerProps) {
  const [draft, setDraft] = useState<SpeakingDraft>(() =>
    restoreDraft(attemptId, initialAnswers, preview),
  )
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [recordError, setRecordError] = useState<string | null>(null)
  const [recording, setRecording] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [now, setNow] = useState(() => Date.now())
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
  const sessionRef = useRef<RecorderSession | null>(null)
  const stoppingRef = useRef(false)
  const startRecordingRef = useRef<() => Promise<void>>(async () => undefined)
  const stopRecordingRef = useRef<() => Promise<void>>(async () => undefined)

  useEffect(() => {
    latestDraft.current = draft
  }, [draft])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      const currentDraft = latestDraft.current
      if (
        currentDraft.currentPart === 2 &&
        currentDraft.part2Phase === 'prep' &&
        currentDraft.prepStartedAt &&
        remainingFromStart(currentDraft.prepStartedAt, PART2_PREP_SEC, current) === 0
      ) {
        setDraft((existing) => ({
          ...existing,
          part2Phase: 'speak',
          speakStartedAt: existing.speakStartedAt ?? new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }))
        if (!sessionRef.current) {
          void startRecordingRef.current()
        }
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [])

  function updateDraft(updater: (currentDraft: SpeakingDraft) => SpeakingDraft) {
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
      setSaveState('saving')
      void onAutosave(savePayload(draft))
        .then(() => setSaveState('saved'))
        .catch(() => setSaveState('error'))
    }, AUTOSAVE_DELAY_MS)
    return () => window.clearTimeout(handle)
  }, [draft, onAutosave, preview, submitted, studyTimer.paused])

  const part1Prompts = speaking.part1_prompts
  const part3Prompts = speaking.part3_discussion
  const currentPromptText =
    draft.currentPart === 1
      ? part1Prompts[draft.currentPrompt]
      : draft.currentPart === 3
        ? part3Prompts[draft.currentPrompt]
        : speaking.part2.topic

  const partTimer = useMemo(() => {
    if (draft.currentPart === 1) {
      return remainingFromStart(draft.part1StartedAt, PART1_DURATION_SEC, now)
    }
    if (draft.currentPart === 3) {
      return remainingFromStart(draft.part3StartedAt, PART3_DURATION_SEC, now)
    }
    if (draft.part2Phase === 'speak' || draft.part2Phase === 'done') {
      return remainingFromStart(draft.speakStartedAt, PART2_SPEAK_SEC, now)
    }
    return remainingFromStart(
      draft.part2Phase === 'prep' ? draft.prepStartedAt : null,
      PART2_PREP_SEC,
      now,
    )
  }, [draft, now])

  const currentRecording =
    draft.currentPart === 1
      ? recordingForPrompt(draft.answers.part1, draft.currentPrompt)
      : draft.currentPart === 3
        ? recordingForPrompt(draft.answers.part3, draft.currentPrompt)
        : draft.answers.part2.storage_key
          ? {
              storage_key: draft.answers.part2.storage_key,
              duration_sec: draft.answers.part2.duration_sec ?? 1,
              mime_type: draft.answers.part2.mime_type ?? 'audio/webm',
              byte_size: draft.answers.part2.byte_size ?? 1,
            }
          : undefined

  async function stopActiveRecording() {
    const session = sessionRef.current
    if (!session || stoppingRef.current) {
      return
    }
    stoppingRef.current = true
    setRecording(false)
    setUploading(true)
    setRecordError(null)
    try {
      const clip = await session.stop()
      sessionRef.current = null
      const uploaded = await uploadClip(clip)
      const recordingValue: SpeakingRecording = {
        prompt_index: latestDraft.current.currentPrompt,
        ...uploaded,
      }
      updateDraft((currentDraft) => {
        if (currentDraft.currentPart === 2) {
          return {
            ...currentDraft,
            part2Phase: 'done',
            answers: {
              ...currentDraft.answers,
              part2: { ...currentDraft.answers.part2, ...uploaded },
            },
          }
        }
        const key = currentDraft.currentPart === 1 ? 'part1' : 'part3'
        const nextRecordings = currentDraft.answers[key].filter(
          (item, index) => (item.prompt_index ?? index) !== currentDraft.currentPrompt,
        )
        nextRecordings.push(recordingValue)
        nextRecordings.sort((left, right) => (left.prompt_index ?? 0) - (right.prompt_index ?? 0))
        return {
          ...currentDraft,
          answers: { ...currentDraft.answers, [key]: nextRecordings },
        }
      })
    } catch (caught) {
      sessionRef.current = null
      setRecordError(caught instanceof Error ? caught.message : 'Unable to save this recording.')
    } finally {
      stoppingRef.current = false
      setUploading(false)
    }
  }

  async function startRecording() {
    setRecordError(null)
    try {
      const session = await createRecorder()
      sessionRef.current = session
      setRecording(true)
    } catch (caught) {
      setRecordError(caught instanceof Error ? caught.message : 'Unable to start recording.')
    }
  }

  useEffect(() => {
    startRecordingRef.current = startRecording
    stopRecordingRef.current = stopActiveRecording
  })

  useEffect(() => {
    if (!recording) {
      return
    }
    const expired =
      (draft.currentPart === 2 &&
        draft.part2Phase === 'speak' &&
        remainingFromStart(draft.speakStartedAt, PART2_SPEAK_SEC, now) === 0) ||
      (draft.currentPart === 1 &&
        remainingFromStart(draft.part1StartedAt, PART1_DURATION_SEC, now) === 0) ||
      (draft.currentPart === 3 &&
        remainingFromStart(draft.part3StartedAt, PART3_DURATION_SEC, now) === 0)
    if (expired) {
      void stopRecordingRef.current()
    }
  }, [draft, now, recording])

  function selectPart(part: SpeakingPart) {
    updateDraft((currentDraft) => ({
      ...currentDraft,
      currentPart: part,
      currentPrompt: 0,
      part3StartedAt:
        part === 3 ? (currentDraft.part3StartedAt ?? new Date().toISOString()) : currentDraft.part3StartedAt,
    }))
  }

  function startPreparation() {
    updateDraft((currentDraft) => ({
      ...currentDraft,
      currentPart: 2,
      part2Phase: 'prep',
      prepStartedAt: new Date().toISOString(),
    }))
  }

  function startSpeakingNow() {
    updateDraft((currentDraft) => ({
      ...currentDraft,
      part2Phase: 'speak',
      speakStartedAt: new Date().toISOString(),
    }))
    void startRecording()
  }

  function goToPrompt(nextIndex: number) {
    updateDraft((currentDraft) => ({ ...currentDraft, currentPrompt: nextIndex }))
  }

  async function submitAttempt() {
    setSubmitting(true)
    setSubmitError(null)
    try {
      if (sessionRef.current) {
        await stopActiveRecording()
      }
      const payload = savePayload(latestDraft.current)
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
            Speaking submitted
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-900">{title}</h1>
          <p className="mt-6 text-base leading-7 text-neutral-600">
            Your recordings were stored and marked for review.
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

  const part2Locked = draft.currentPart === 2 && (draft.part2Phase === 'ready' || draft.part2Phase === 'prep')
  const prompts = draft.currentPart === 1 ? part1Prompts : part3Prompts

  return (
    <div className="flex min-h-svh flex-col bg-[#f5f5f7]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/70 bg-white/70 px-5 py-3 backdrop-blur-xl">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-neutral-500 uppercase">
            Speaking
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
          <p
            className="rounded-full border border-white/80 bg-white/80 px-3 py-1 font-medium tabular-nums text-neutral-800"
            data-testid="part-timer"
          >
            {formatTimer(partTimer)}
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

      <div className="flex flex-wrap gap-2 border-b border-white/70 bg-white/60 px-5 py-3">
        {([1, 2, 3] as const).map((part) => (
          <button
            className={`rounded-full px-3 py-1 text-sm ${
              draft.currentPart === part
                ? 'bg-neutral-900 text-white'
                : 'border border-white/80 bg-white/80 text-neutral-700'
            }`}
            key={part}
            onClick={() => selectPart(part)}
            type="button"
          >
            Part {part}
          </button>
        ))}
      </div>

      <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 py-8">
        <p className="text-sm font-medium tracking-[0.18em] text-neutral-500 uppercase">
          {draft.currentPart === 2
            ? draft.part2Phase === 'speak' || draft.part2Phase === 'done'
              ? 'Part 2 · Speaking'
              : 'Part 2 · Cue card'
            : `Part ${draft.currentPart}`}
        </p>

        {draft.currentPart === 2 ? (
          <div className="mt-4 rounded-[28px] border border-white/70 bg-white/75 p-8 shadow-[0_20px_60px_rgba(15,23,42,0.06)]">
            <h2 className="text-2xl font-semibold tracking-tight text-neutral-900">
              {speaking.part2.topic}
            </h2>
            <p className="mt-3 text-sm text-neutral-500">You should say:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-base leading-7 text-neutral-700">
              {speaking.part2.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
            {draft.part2Phase === 'ready' || draft.part2Phase === 'prep' ? (
              <label className="mt-6 block">
                <span className="text-sm text-neutral-600">Notes</span>
                <textarea
                  className="mt-2 min-h-28 w-full rounded-3xl border border-white/80 bg-white/80 px-4 py-3 text-base leading-7 text-neutral-900 outline-none ring-neutral-900/10 focus:ring-4"
                  onChange={(event) =>
                    updateDraft((currentDraft) => ({
                      ...currentDraft,
                      answers: {
                        ...currentDraft.answers,
                        part2: { ...currentDraft.answers.part2, notes: event.target.value },
                      },
                    }))
                  }
                  value={draft.answers.part2.notes}
                />
              </label>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 rounded-[28px] border border-white/70 bg-white/75 p-8 shadow-[0_20px_60px_rgba(15,23,42,0.06)]">
            <p className="text-sm text-neutral-500">
              Question {draft.currentPrompt + 1} of {prompts.length}
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-neutral-900">
              {currentPromptText}
            </h2>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {draft.currentPart === 2 && draft.part2Phase === 'ready' ? (
            <button
              className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
              onClick={startPreparation}
              type="button"
            >
              Start preparation
            </button>
          ) : null}
          {draft.currentPart === 2 && draft.part2Phase === 'prep' ? (
            <button
              className="rounded-full border border-neutral-200 bg-white px-4 py-2 text-sm"
              onClick={startSpeakingNow}
              type="button"
            >
              Start speaking now
            </button>
          ) : null}
          {!part2Locked && !recording ? (
            <button
              className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              disabled={uploading}
              onClick={() => void startRecording()}
              type="button"
            >
              {currentRecording ? 'Re-record answer' : 'Record answer'}
            </button>
          ) : null}
          {recording ? (
            <button
              className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
              onClick={() => void stopActiveRecording()}
              type="button"
            >
              Stop recording
            </button>
          ) : null}
          {uploading ? <p className="text-sm text-neutral-500">Uploading recording…</p> : null}
          {currentRecording && !recording ? (
            <p className="text-sm text-neutral-500">Recording saved</p>
          ) : null}
        </div>

        {recordError ? (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {recordError}
          </p>
        ) : null}

        {draft.currentPart !== 2 ? (
          <div className="mt-8 flex justify-between">
            <button
              className="rounded-full border border-neutral-200 px-4 py-2 text-sm disabled:opacity-50"
              disabled={draft.currentPrompt === 0}
              onClick={() => goToPrompt(draft.currentPrompt - 1)}
              type="button"
            >
              Previous
            </button>
            <button
              className="rounded-full border border-neutral-200 px-4 py-2 text-sm disabled:opacity-50"
              disabled={draft.currentPrompt >= prompts.length - 1}
              onClick={() => goToPrompt(draft.currentPrompt + 1)}
              type="button"
            >
              Next
            </button>
          </div>
        ) : null}
      </section>

      <StudyTimerPausedOverlay
        busy={studyTimer.busy}
        error={studyTimer.error}
        onResume={() => void studyTimer.resume()}
        paused={studyTimer.paused}
      />

      {confirmOpen ? (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-neutral-900/20 px-6 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-xl">
            <h2 className="text-xl font-semibold text-neutral-900">Submit this Speaking test?</h2>
            <p className="mt-2 text-sm leading-6 text-neutral-600">
              Your recordings will be stored and marked for review. The attempt will close.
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
                disabled={submitting || uploading}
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
