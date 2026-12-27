import { apiFetch } from '../auth/api.ts'
import type {
  TestImportErrorReport,
  TestListResponse,
  TestRecord,
  ValidationIssueRecord,
} from '../generated/schema.ts'

export class ImportValidationError extends Error {
  readonly errors: ValidationIssueRecord[]

  constructor(errors: ValidationIssueRecord[]) {
    super('This JSON did not pass schema v1 validation.')
    this.name = 'ImportValidationError'
    this.errors = errors
  }
}

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  if (response.status === 401) {
    throw new Error('Please sign in again.')
  }
  if (!response.ok) {
    throw new Error(fallback)
  }
  return (await response.json()) as T
}

function issuesFromBody(body: unknown): ValidationIssueRecord[] | null {
  if (!body || typeof body !== 'object') {
    return null
  }
  const record = body as { errors?: unknown; detail?: unknown }
  if (Array.isArray(record.errors)) {
    return record.errors as ValidationIssueRecord[]
  }
  if (record.detail && typeof record.detail === 'object') {
    const detail = record.detail as { errors?: unknown }
    if (Array.isArray(detail.errors)) {
      return detail.errors as ValidationIssueRecord[]
    }
  }
  return null
}

export async function importTestJson(document: unknown): Promise<TestRecord> {
  const response = await apiFetch('/tests/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(document),
  })
  if (response.status === 401) {
    throw new Error('Please sign in again.')
  }
  if (response.status === 409) {
    throw new Error('A test with this slug already exists.')
  }
  if (response.status === 422) {
    const body = (await response.json()) as TestImportErrorReport | { detail?: unknown }
    const errors = issuesFromBody(body)
    if (errors?.length) {
      throw new ImportValidationError(errors)
    }
    throw new Error('This JSON did not pass schema v1 validation.')
  }
  if (!response.ok) {
    throw new Error('Unable to import this test.')
  }
  return (await response.json()) as TestRecord
}

export async function listDraftTests(): Promise<TestRecord[]> {
  const response = await apiFetch('/tests?status=draft')
  const body = await readJson<TestListResponse>(response, 'Unable to load draft tests.')
  return body.items
}

export async function getTest(testId: string): Promise<TestRecord> {
  const response = await apiFetch(`/tests/${testId}`)
  return readJson<TestRecord>(response, 'Unable to load this test.')
}

export async function publishTest(testId: string): Promise<TestRecord> {
  const response = await apiFetch(`/tests/${testId}/publish`, { method: 'POST' })
  if (response.status === 401) {
    throw new Error('Please sign in again.')
  }
  if (response.status === 422) {
    const body = (await response.json()) as TestImportErrorReport | { detail?: unknown }
    const errors = issuesFromBody(body)
    if (errors?.length) {
      throw new ImportValidationError(errors)
    }
  }
  return readJson<TestRecord>(response, 'Unable to publish this test.')
}
