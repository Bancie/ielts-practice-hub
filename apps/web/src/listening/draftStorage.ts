import type { AnswerMap, ListeningDraft } from './types.ts'

export function draftStorageKey(attemptId: string): string {
  return `ielts.listening.draft.${attemptId}`
}

export function lastAttemptStorageKey(testId: string): string {
  return `ielts.listening.lastAttempt.${testId}`
}

export function loadDraft(attemptId: string): ListeningDraft | null {
  const raw = localStorage.getItem(draftStorageKey(attemptId))
  if (!raw) {
    return null
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ListeningDraft>
    if (!parsed || typeof parsed !== 'object' || !parsed.answers) {
      return null
    }
    return {
      answers: parsed.answers,
      currentQuestion:
        typeof parsed.currentQuestion === 'number' ? parsed.currentQuestion : 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    }
  } catch {
    return null
  }
}

export function saveDraft(attemptId: string, draft: ListeningDraft): void {
  localStorage.setItem(draftStorageKey(attemptId), JSON.stringify(draft))
}

export function clearDraft(attemptId: string): void {
  localStorage.removeItem(draftStorageKey(attemptId))
  localStorage.removeItem(`ielts.listening.playback.${attemptId}`)
}

export function answersFromApi(payload: Record<string, unknown> | undefined): AnswerMap {
  const answers: AnswerMap = {}
  for (const [key, value] of Object.entries(payload ?? {})) {
    if (typeof value === 'string') {
      answers[key] = value
    } else if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
      answers[key] = value
    }
  }
  return answers
}

export function answersToApi(answers: AnswerMap): Record<string, unknown> {
  return { ...answers }
}
