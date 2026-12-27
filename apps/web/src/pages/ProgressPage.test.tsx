import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setAccessToken } from '../auth/session.ts'
import { ProgressPage } from './ProgressPage.tsx'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const seededProgress = {
  recurring_attempt_threshold: 2,
  linear_configured: true,
  skills: [
    {
      skill: 'reading',
      points: [
        {
          attempt_id: '11111111-1111-1111-1111-111111111111',
          recorded_at: '2026-12-20T10:00:00Z',
          raw_score: 28,
          band_score: 6.5,
          accuracy: 0.7,
        },
        {
          attempt_id: '22222222-2222-2222-2222-222222222222',
          recorded_at: '2026-12-27T10:00:00Z',
          raw_score: 32,
          band_score: 7,
          accuracy: 0.8,
        },
      ],
    },
  ],
  question_types: [
    {
      skill: 'reading',
      question_type: 'matching_headings',
      points: [
        {
          attempt_id: '22222222-2222-2222-2222-222222222222',
          recorded_at: '2026-12-27T10:00:00Z',
          accuracy: 0,
          mistake_count: 1,
        },
      ],
    },
  ],
  recurring_weaknesses: [
    {
      id: '33333333-3333-3333-3333-333333333333',
      skill: 'reading',
      question_type: 'matching_headings',
      attempt_count: 2,
      latest_attempt_id: '22222222-2222-2222-2222-222222222222',
      latest_review_id: '44444444-4444-4444-4444-444444444444',
      book: 'Reading Skills Practice',
      unit: 'Unit 3',
      linear_issue_id: 'issue-1',
      linear_issue_identifier: 'PER-9301',
      linear_issue_url: 'https://linear.app/bancie/issue/PER-9301',
    },
  ],
}

function renderProgress() {
  return render(
    <MemoryRouter initialEntries={['/progress']}>
      <Routes>
        <Route path="/progress" element={<ProgressPage />} />
        <Route path="/" element={<p>Hub</p>} />
        <Route path="/attempts/:attemptId/results" element={<p>Review results</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProgressPage', () => {
  beforeEach(() => {
    setAccessToken('test-token')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        if (url.includes('/progress') && !url.includes('sync-linear')) {
          return jsonResponse(seededProgress)
        }
        return jsonResponse({ detail: 'unexpected' }, 500)
      }),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    sessionStorage.clear()
  })

  it('shows skill trends, question-type accuracy, and recurring Linear links', async () => {
    renderProgress()

    expect(await screen.findByRole('heading', { name: 'Progress' })).toBeInTheDocument()
    expect(
      screen.getByText(/same skill and question type appear in 2 reviewed attempts/i),
    ).toBeInTheDocument()
    expect(screen.getByText('Reading')).toBeInTheDocument()
    expect(screen.getByText('Band 7.0')).toBeInTheDocument()
    expect(screen.getByText('matching headings')).toBeInTheDocument()
    expect(screen.getByText('0%')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'PER-9301' })).toHaveAttribute(
      'href',
      'https://linear.app/bancie/issue/PER-9301',
    )
    expect(screen.getByRole('link', { name: 'Open latest review' })).toHaveAttribute(
      'href',
      '/attempts/22222222-2222-2222-2222-222222222222/results',
    )
  })

  it('syncs recurring weaknesses to Linear from the dashboard', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.includes('/progress/sync-linear')) {
        expect(init?.method).toBe('POST')
        return jsonResponse({ configured: true, created: 1, linked: 0, skipped: 0 })
      }
      if (url.includes('/progress')) {
        return jsonResponse(seededProgress)
      }
      return jsonResponse({ detail: 'unexpected' }, 500)
    })

    renderProgress()
    await screen.findByRole('heading', { name: 'Progress' })
    await user.click(screen.getByRole('button', { name: 'Sync Linear' }))
    expect(await screen.findByText('Created 1 Linear issue.')).toBeInTheDocument()
  })

  it('shows an empty state when there are no stored results', async () => {
    vi.mocked(fetch).mockImplementation(async () =>
      jsonResponse({
        recurring_attempt_threshold: 2,
        linear_configured: false,
        skills: [],
        question_types: [],
        recurring_weaknesses: [],
      }),
    )

    renderProgress()
    expect(await screen.findByText('No scored attempts yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sync Linear' })).not.toBeInTheDocument()
  })
})
