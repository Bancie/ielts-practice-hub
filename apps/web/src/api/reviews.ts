import { apiFetch } from '../auth/api.ts'
import type { ReviewListResponse, ReviewRecord } from '../generated/schema.ts'
import { getAttempt } from './reading.ts'

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  if (response.status === 401) {
    throw new Error('Please sign in again.')
  }
  if (!response.ok) {
    throw new Error(fallback)
  }
  return (await response.json()) as T
}

export async function listReviews(): Promise<ReviewRecord[]> {
  const response = await apiFetch('/reviews')
  const body = await readJson<ReviewListResponse>(response, 'Unable to load results.')
  return body.items
}

export async function getAttemptReview(attemptId: string): Promise<ReviewRecord | null> {
  const response = await apiFetch(`/attempts/${attemptId}/review`)
  if (response.status === 401) {
    throw new Error('Please sign in again.')
  }
  if (response.status === 404) {
    return null
  }
  if (!response.ok) {
    throw new Error('Unable to load this review.')
  }
  return (await response.json()) as ReviewRecord
}

export { getAttempt }
