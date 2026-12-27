import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAccessToken } from '../auth/session.ts'
import { ImportLibraryPage } from './ImportLibraryPage.tsx'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderLibrary() {
  return render(
    <MemoryRouter initialEntries={['/library']}>
      <Routes>
        <Route path="/library" element={<ImportLibraryPage />} />
        <Route path="/library/:testId/preview" element={<p>Draft preview screen</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ImportLibraryPage', () => {
  beforeEach(() => {
    setAccessToken('test-token')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/tests?status=draft')) {
          return jsonResponse({ items: [] })
        }
        return jsonResponse({ detail: 'unexpected' }, 500)
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    sessionStorage.clear()
  })

  it('shows field-level errors for invalid JSON', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/tests?status=draft')) {
        return jsonResponse({ items: [] })
      }
      if (url.endsWith('/tests/import') && init?.method === 'POST') {
        return jsonResponse(
          {
            ok: false,
            errors: [
              {
                field: 'reading.passages',
                message: 'Reading tests must contain exactly 3 passages',
              },
            ],
          },
          422,
        )
      }
      return jsonResponse({ detail: 'unexpected' }, 500)
    })

    renderLibrary()
    await user.type(screen.getByLabelText('Test JSON'), '{{ "schema_version": "v1" }')
    await user.click(screen.getByRole('button', { name: 'Import as draft' }))

    expect(await screen.findByText('reading.passages')).toBeInTheDocument()
    expect(screen.getByText('Reading tests must contain exactly 3 passages')).toBeInTheDocument()
  })

  it('opens the preview after a valid import', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/tests?status=draft')) {
        return jsonResponse({ items: [] })
      }
      if (url.endsWith('/tests/import') && init?.method === 'POST') {
        return jsonResponse(
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            slug: 'synthetic-reading-001',
            skill: 'reading',
            status: 'draft',
            title: 'Synthetic reading sample',
            source: 'synthetic',
            mode: 'academic',
            duration_sec: 3600,
            schema_version: 'v1',
            payload: {},
            media_refs: null,
            published_at: null,
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-01-01T00:00:00Z',
          },
          201,
        )
      }
      return jsonResponse({ detail: 'unexpected' }, 500)
    })

    renderLibrary()
    await user.click(screen.getByLabelText('Test JSON'))
    await user.paste('{ "schema_version": "v1", "meta": { "id": "synthetic-reading-001" } }')
    await user.click(screen.getByRole('button', { name: 'Import as draft' }))

    await waitFor(() => {
      expect(screen.getByText('Draft preview screen')).toBeInTheDocument()
    })
  })
})
