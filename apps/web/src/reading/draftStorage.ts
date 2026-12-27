import type { AnswerMap, PassageHighlight, PassageNote, ReadingDraft } from './types.ts'
import { HIGHLIGHTS_KEY, NOTES_KEY } from './types.ts'

export function draftStorageKey(attemptId: string): string {
  return `ielts.reading.draft.${attemptId}`
}

export function lastAttemptStorageKey(testId: string): string {
  return `ielts.reading.lastAttempt.${testId}`
}

export function loadDraft(attemptId: string): ReadingDraft | null {
  const raw = localStorage.getItem(draftStorageKey(attemptId))
  if (!raw) {
    return null
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ReadingDraft>
    if (!parsed || typeof parsed !== 'object' || !parsed.answers) {
      return null
    }
    return {
      answers: parsed.answers,
      highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      currentQuestion:
        typeof parsed.currentQuestion === 'number' ? parsed.currentQuestion : 1,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    }
  } catch {
    return null
  }
}

export function saveDraft(attemptId: string, draft: ReadingDraft): void {
  localStorage.setItem(draftStorageKey(attemptId), JSON.stringify(draft))
}

export function clearDraft(attemptId: string): void {
  localStorage.removeItem(draftStorageKey(attemptId))
}

export function answersFromApi(payload: Record<string, unknown> | undefined): {
  answers: AnswerMap
  highlights: PassageHighlight[]
  notes: PassageNote[]
} {
  const answers: AnswerMap = {}
  let highlights: PassageHighlight[] = []
  let notes: PassageNote[] = []

  for (const [key, value] of Object.entries(payload ?? {})) {
    if (key === HIGHLIGHTS_KEY && Array.isArray(value)) {
      highlights = value as PassageHighlight[]
      continue
    }
    if (key === NOTES_KEY && Array.isArray(value)) {
      notes = value as PassageNote[]
      continue
    }
    if (typeof value === 'string') {
      answers[key] = value
    } else if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
      answers[key] = value
    }
  }

  return { answers, highlights, notes }
}

export function answersToApi(
  answers: AnswerMap,
  highlights: PassageHighlight[],
  notes: PassageNote[],
): Record<string, unknown> {
  return {
    ...answers,
    [HIGHLIGHTS_KEY]: highlights,
    [NOTES_KEY]: notes,
  }
}
