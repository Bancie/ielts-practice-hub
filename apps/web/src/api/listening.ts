import { apiFetch } from '../auth/api.ts'
import type {
  AttemptRecord,
  ListeningContent,
  TestListResponse,
  TestRecord,
} from '../generated/schema.ts'
import { autosaveAttempt, getAttempt, pauseAttempt, resumeAttempt, submitAttempt } from './reading.ts'

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  if (response.status === 401) {
    throw new Error('Please sign in again.')
  }
  if (!response.ok) {
    throw new Error(fallback)
  }
  return (await response.json()) as T
}

export async function listListeningTests(): Promise<TestRecord[]> {
  const response = await apiFetch('/tests?skill=listening')
  const body = await readJson<TestListResponse>(response, 'Unable to load Listening tests.')
  return body.items
}

export async function startListeningAttempt(testId: string): Promise<AttemptRecord> {
  const response = await apiFetch(`/tests/${testId}/attempts`, { method: 'POST' })
  return readJson<AttemptRecord>(response, 'Unable to start this Listening test.')
}

export function listeningContentFromAttempt(attempt: AttemptRecord): ListeningContent {
  const payload = attempt.test?.payload as { listening?: ListeningContent } | undefined
  if (!payload?.listening) {
    throw new Error('This attempt does not include a Listening test.')
  }
  return payload.listening
}

export { autosaveAttempt, getAttempt, pauseAttempt, resumeAttempt, submitAttempt }
