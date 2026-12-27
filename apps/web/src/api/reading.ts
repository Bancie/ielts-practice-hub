import { apiFetch } from '../auth/api.ts'
import type { AttemptRecord, ReadingContent, TestListResponse, TestRecord } from '../generated/schema.ts'

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  if (response.status === 401) {
    throw new Error('Please sign in again.')
  }
  if (!response.ok) {
    throw new Error(fallback)
  }
  return (await response.json()) as T
}

export async function listReadingTests(): Promise<TestRecord[]> {
  const response = await apiFetch('/tests?skill=reading')
  const body = await readJson<TestListResponse>(response, 'Unable to load Reading tests.')
  return body.items
}

export async function startReadingAttempt(testId: string): Promise<AttemptRecord> {
  const response = await apiFetch(`/tests/${testId}/attempts`, { method: 'POST' })
  return readJson<AttemptRecord>(response, 'Unable to start this Reading test.')
}

export async function getAttempt(attemptId: string): Promise<AttemptRecord> {
  const response = await apiFetch(`/attempts/${attemptId}`)
  return readJson<AttemptRecord>(response, 'Unable to load this attempt.')
}

export async function autosaveAttempt(
  attemptId: string,
  answers: Record<string, unknown>,
): Promise<AttemptRecord> {
  const response = await apiFetch(`/attempts/${attemptId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers }),
  })
  return readJson<AttemptRecord>(response, 'Unable to save answers.')
}

export async function submitAttempt(
  attemptId: string,
  answers: Record<string, unknown>,
): Promise<AttemptRecord> {
  const response = await apiFetch(`/attempts/${attemptId}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers }),
  })
  return readJson<AttemptRecord>(response, 'Unable to submit this attempt.')
}

export async function pauseAttempt(attemptId: string): Promise<AttemptRecord> {
  const response = await apiFetch(`/attempts/${attemptId}/pause`, { method: 'POST' })
  return readJson<AttemptRecord>(response, 'Unable to pause this attempt.')
}

export async function resumeAttempt(attemptId: string): Promise<AttemptRecord> {
  const response = await apiFetch(`/attempts/${attemptId}/resume`, { method: 'POST' })
  return readJson<AttemptRecord>(response, 'Unable to resume this attempt.')
}

export function readingContentFromAttempt(attempt: AttemptRecord): ReadingContent {
  const payload = attempt.test?.payload as { reading?: ReadingContent } | undefined
  if (!payload?.reading) {
    throw new Error('This attempt does not include a Reading test.')
  }
  return payload.reading
}
