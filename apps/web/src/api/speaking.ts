import { apiFetch } from '../auth/api.ts'
import type {
  AttemptRecord,
  SpeakingContent,
  TestListResponse,
  TestRecord,
} from '../generated/schema.ts'
import { getAttempt, pauseAttempt, resumeAttempt } from './reading.ts'
import type { SpeakingSavePayload } from '../speaking/types.ts'

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  if (response.status === 401) {
    throw new Error('Please sign in again.')
  }
  if (!response.ok) {
    throw new Error(fallback)
  }
  return (await response.json()) as T
}

export async function listSpeakingTests(): Promise<TestRecord[]> {
  const response = await apiFetch('/tests?skill=speaking')
  const body = await readJson<TestListResponse>(response, 'Unable to load Speaking tests.')
  return body.items
}

export async function startSpeakingAttempt(testId: string): Promise<AttemptRecord> {
  const response = await apiFetch(`/tests/${testId}/attempts`, { method: 'POST' })
  return readJson<AttemptRecord>(response, 'Unable to start this Speaking test.')
}

export function speakingContentFromAttempt(attempt: AttemptRecord): SpeakingContent {
  const payload = attempt.test?.payload as { speaking?: SpeakingContent } | undefined
  if (!payload?.speaking) {
    throw new Error('This attempt does not include a Speaking test.')
  }
  return payload.speaking
}

export async function autosaveSpeakingAttempt(
  attemptId: string,
  payload: SpeakingSavePayload,
): Promise<AttemptRecord> {
  const response = await apiFetch(`/attempts/${attemptId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return readJson<AttemptRecord>(response, 'Unable to save recordings.')
}

export async function submitSpeakingAttempt(
  attemptId: string,
  payload: SpeakingSavePayload,
): Promise<AttemptRecord> {
  const response = await apiFetch(`/attempts/${attemptId}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return readJson<AttemptRecord>(response, 'Unable to submit this attempt.')
}

export { getAttempt, pauseAttempt, resumeAttempt }
