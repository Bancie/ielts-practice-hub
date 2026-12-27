import type { SpeakingAnswers, SpeakingDraft, SpeakingPart, SpeakingRecording } from './types.ts'

export function draftStorageKey(attemptId: string): string {
  return `ielts.speaking.draft.${attemptId}`
}

export function lastAttemptStorageKey(testId: string): string {
  return `ielts.speaking.lastAttempt.${testId}`
}

export function emptyAnswers(): SpeakingAnswers {
  return {
    part1: [],
    part2: { notes: '' },
    part3: [],
  }
}

export function answersFromApi(payload: Record<string, unknown> | undefined): SpeakingAnswers {
  const answers = emptyAnswers()
  if (!payload) {
    return answers
  }
  if (Array.isArray(payload.part1)) {
    answers.part1 = payload.part1.filter(isRecording)
  }
  if (payload.part2 && typeof payload.part2 === 'object') {
    const part2 = payload.part2 as Record<string, unknown>
    answers.part2 = {
      notes: typeof part2.notes === 'string' ? part2.notes : '',
      ...(isRecording(part2)
        ? {
            storage_key: part2.storage_key,
            duration_sec: part2.duration_sec,
            mime_type: part2.mime_type,
            byte_size: part2.byte_size,
          }
        : {}),
    }
  }
  if (Array.isArray(payload.part3)) {
    answers.part3 = payload.part3.filter(isRecording)
  }
  return answers
}

export function answersToApi(answers: SpeakingAnswers): Record<string, unknown> {
  return {
    part1: answers.part1,
    part2: answers.part2,
    part3: answers.part3,
  }
}

export function mediaRefsFromAnswers(answers: SpeakingAnswers) {
  const recordings: Array<{
    part: 'part1' | 'part2' | 'part3'
    index?: number
    storage_key: string
    mime_type: string
  }> = []
  answers.part1.forEach((item, index) => {
    recordings.push({
      part: 'part1',
      index: item.prompt_index ?? index,
      storage_key: item.storage_key,
      mime_type: item.mime_type,
    })
  })
  if (answers.part2.storage_key && answers.part2.mime_type) {
    recordings.push({
      part: 'part2',
      storage_key: answers.part2.storage_key,
      mime_type: answers.part2.mime_type,
    })
  }
  answers.part3.forEach((item, index) => {
    recordings.push({
      part: 'part3',
      index: item.prompt_index ?? index,
      storage_key: item.storage_key,
      mime_type: item.mime_type,
    })
  })
  return { recordings }
}

export function loadDraft(attemptId: string): SpeakingDraft | null {
  const raw = localStorage.getItem(draftStorageKey(attemptId))
  if (!raw) {
    return null
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SpeakingDraft>
    if (!parsed || typeof parsed !== 'object' || !parsed.answers) {
      return null
    }
    return {
      currentPart: isPart(parsed.currentPart) ? parsed.currentPart : 1,
      currentPrompt: typeof parsed.currentPrompt === 'number' ? parsed.currentPrompt : 0,
      part2Phase:
        parsed.part2Phase === 'prep' ||
        parsed.part2Phase === 'speak' ||
        parsed.part2Phase === 'done'
          ? parsed.part2Phase
          : 'ready',
      part1StartedAt: typeof parsed.part1StartedAt === 'string' ? parsed.part1StartedAt : null,
      part3StartedAt: typeof parsed.part3StartedAt === 'string' ? parsed.part3StartedAt : null,
      prepStartedAt: typeof parsed.prepStartedAt === 'string' ? parsed.prepStartedAt : null,
      speakStartedAt: typeof parsed.speakStartedAt === 'string' ? parsed.speakStartedAt : null,
      answers: answersFromApi(parsed.answers as Record<string, unknown>),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    }
  } catch {
    return null
  }
}

export function saveDraft(attemptId: string, draft: SpeakingDraft): void {
  localStorage.setItem(draftStorageKey(attemptId), JSON.stringify(draft))
}

export function clearDraft(attemptId: string): void {
  localStorage.removeItem(draftStorageKey(attemptId))
}

function isPart(value: unknown): value is SpeakingPart {
  return value === 1 || value === 2 || value === 3
}

function isRecording(value: unknown): value is SpeakingRecording {
  if (!value || typeof value !== 'object') {
    return false
  }
  const item = value as Record<string, unknown>
  return (
    typeof item.storage_key === 'string' &&
    typeof item.duration_sec === 'number' &&
    typeof item.mime_type === 'string' &&
    typeof item.byte_size === 'number'
  )
}
