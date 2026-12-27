import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAccessToken } from '../auth/session.ts'
import { coreReadingContent } from '../reading/fixtures/coreReadingFixture.ts'
import { DraftPreviewPage } from './DraftPreviewPage.tsx'

const TEST_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const draftRecord = {
  id: TEST_ID,
  slug: 'preview-reading-001',
  skill: 'reading',
  status: 'draft',
  title: 'Synthetic core reading fixture',
  source: 'synthetic',
  mode: 'academic',
  duration_sec: 3600,
  schema_version: 'v1',
  payload: {
    schema_version: 'v1',
    meta: {
      id: 'preview-reading-001',
      skill: 'reading',
      source: 'synthetic',
      title: 'Synthetic core reading fixture',
      duration_sec: 3600,
      mode: 'academic',
    },
    reading: coreReadingContent,
  },
  media_refs: null,
  published_at: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

function renderPreview() {
  return render(
    <MemoryRouter initialEntries={[`/library/${TEST_ID}/preview`]}>
      <Routes>
        <Route path="/library/:testId/preview" element={<DraftPreviewPage />} />
        <Route path="/reading" element={<p>Published reading list</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('DraftPreviewPage', () => {
  beforeEach(() => {
    setAccessToken('test-token')
    localStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    sessionStorage.clear()
    localStorage.clear()
  })

  it('renders the draft in the exam player and publishes it', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        if (url.endsWith(`/tests/${TEST_ID}`)) {
          return jsonResponse(draftRecord)
        }
        if (url.endsWith(`/tests/${TEST_ID}/publish`) && init?.method === 'POST') {
          return jsonResponse({ ...draftRecord, status: 'published' })
        }
        return jsonResponse({ detail: 'unexpected' }, 500)
      }),
    )

    renderPreview()

    expect(await screen.findByRole('heading', { name: 'Harbour lights' })).toBeInTheDocument()
    expect(screen.getByTestId('reading-split-screen')).toBeInTheDocument()
    expect(screen.getByText('Why did the harbour lights stay on?')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Publish' }))

    await waitFor(() => {
      expect(screen.getByText('Published reading list')).toBeInTheDocument()
    })
  })
})
