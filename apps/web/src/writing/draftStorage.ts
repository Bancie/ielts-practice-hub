import type { WritingAnswers, WritingDraft, WritingTaskId } from './types.ts'

export function draftStorageKey(attemptId: string): string {
  return `ielts.writing.draft.${attemptId}`
}

export function lastAttemptStorageKey(testId: string): string {
  return `ielts.writing.lastAttempt.${testId}`
}

function asEssay(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asTaskId(value: unknown): WritingTaskId {
  return value === 'task2' ? 'task2' : 'task1'
}

export function answersFromApi(payload: Record<string, unknown> | undefined): WritingAnswers {
  return {
    task1: asEssay(payload?.task1),
    task2: asEssay(payload?.task2),
  }
}

export function answersToApi(answers: WritingAnswers): Record<string, unknown> {
  return {
    task1: answers.task1,
    task2: answers.task2,
  }
}

export function loadDraft(attemptId: string): WritingDraft | null {
  const raw = localStorage.getItem(draftStorageKey(attemptId))
  if (!raw) {
    return null
  }
  try {
    const parsed = JSON.parse(raw) as Partial<WritingDraft>
    if (!parsed || typeof parsed !== 'object') {
      return null
    }
    return {
      task1: asEssay(parsed.task1),
      task2: asEssay(parsed.task2),
      currentTask: asTaskId(parsed.currentTask),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    }
  } catch {
    return null
  }
}

export function saveDraft(attemptId: string, draft: WritingDraft): void {
  localStorage.setItem(draftStorageKey(attemptId), JSON.stringify(draft))
}

export function clearDraft(attemptId: string): void {
  localStorage.removeItem(draftStorageKey(attemptId))
}
