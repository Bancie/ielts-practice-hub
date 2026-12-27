import { apiFetch } from '../auth/api.ts'
import type {
  AttemptRecord,
  TestListResponse,
  TestRecord,
  WritingContent,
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

export async function listWritingTests(): Promise<TestRecord[]> {
  const response = await apiFetch('/tests?skill=writing')
  const body = await readJson<TestListResponse>(response, 'Unable to load Writing tests.')
  return body.items
}

export async function startWritingAttempt(testId: string): Promise<AttemptRecord> {
  const response = await apiFetch(`/tests/${testId}/attempts`, { method: 'POST' })
  return readJson<AttemptRecord>(response, 'Unable to start this Writing test.')
}

export function writingContentFromAttempt(attempt: AttemptRecord): WritingContent {
  const payload = attempt.test?.payload as { writing?: WritingContent } | undefined
  if (!payload?.writing) {
    throw new Error('This attempt does not include a Writing test.')
  }
  return payload.writing
}

export { autosaveAttempt, getAttempt, pauseAttempt, resumeAttempt, submitAttempt }
