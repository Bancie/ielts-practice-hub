import { apiFetch } from '../auth/api.ts'
import type {
  LinearSyncResponse,
  ProgressResponse,
} from '../generated/schema.ts'

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  if (response.status === 401) {
    throw new Error('Please sign in again.')
  }
  if (!response.ok) {
    throw new Error(fallback)
  }
  return (await response.json()) as T
}

export async function getProgress(): Promise<ProgressResponse> {
  const response = await apiFetch('/progress')
  return readJson<ProgressResponse>(response, 'Unable to load progress.')
}

export async function syncLinearWeaknesses(): Promise<LinearSyncResponse> {
  const response = await apiFetch('/progress/sync-linear', { method: 'POST' })
  return readJson<LinearSyncResponse>(response, 'Unable to sync Linear issues.')
}
