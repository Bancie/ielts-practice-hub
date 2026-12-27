import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { AttemptRecord, ReviewRecord } from '../generated/schema.ts'
import { ResultsView } from './ResultsView.tsx'

const readingAttempt: AttemptRecord = {
  id: '11111111-1111-1111-1111-111111111111',
  test_id: '22222222-2222-2222-2222-222222222222',
  skill: 'reading',
  status: 'reviewed',
  answers: { '2': 'ii' },
  raw_score: 32,
  band_score: 7,
  started_at: '2026-12-27T10:00:00Z',
  submitted_at: '2026-12-27T11:00:00Z',
  reviewed_at: '2026-12-27T11:00:00Z',
  updated_at: '2026-12-27T11:00:00Z',
  timer_paused: false,
  timer_paused_ms: 0,
  timer_pause_started_at: null,
  test: {
    id: '22222222-2222-2222-2222-222222222222',
    slug: 'synthetic-reading-001',
    skill: 'reading',
    status: 'published',
    title: 'Synthetic reading sample',
    source: 'synthetic',
    mode: 'academic',
    duration_sec: 3600,
    schema_version: 'v1',
    payload: {},
    published_at: '2026-12-27T09:00:00Z',
    created_at: '2026-12-27T09:00:00Z',
    updated_at: '2026-12-27T09:00:00Z',
  },
}

const readingReview: ReviewRecord = {
  id: '33333333-3333-3333-3333-333333333333',
  attempt_id: readingAttempt.id,
  skill: 'reading',
  raw_score: 32,
  band_score: 7,
  summary: 'Strong detail questions, weaker matching.',
  created_at: '2026-12-27T12:00:00Z',
  updated_at: '2026-12-27T12:00:00Z',
  feedback: {
    mistakes: [
      {
        question_number: 2,
        given: 'ii',
        expected: 'iii',
        reason: 'The heading describes the wrong paragraph focus.',
        question_type: 'matching_headings',
      },
    ],
  },
  weakness_links: [
    {
      id: '44444444-4444-4444-4444-444444444444',
      review_id: '33333333-3333-3333-3333-333333333333',
      attempt_id: readingAttempt.id,
      skill: 'reading',
      book: 'Reading Skills Practice',
      unit: 'Unit 3',
      question_type: 'matching_headings',
      note: 'Review heading choice before the next test.',
      created_at: '2026-12-27T12:00:00Z',
    },
  ],
}

const writingAttempt: AttemptRecord = {
  ...readingAttempt,
  id: '55555555-5555-5555-5555-555555555555',
  skill: 'writing',
  status: 'reviewed',
  raw_score: null,
  band_score: 6.5,
  answers: {
    task1: 'Synthetic task one essay.',
    task2: 'Synthetic task two essay.',
  },
  test: {
    ...readingAttempt.test!,
    id: '66666666-6666-6666-6666-666666666666',
    slug: 'synthetic-writing-001',
    skill: 'writing',
    title: 'Synthetic writing sample',
  },
}

const writingReview: ReviewRecord = {
  id: '77777777-7777-7777-7777-777777777777',
  attempt_id: writingAttempt.id,
  skill: 'writing',
  raw_score: null,
  band_score: 6.5,
  summary: 'Clear position with uneven cohesion.',
  created_at: '2026-12-27T12:00:00Z',
  updated_at: '2026-12-27T12:00:00Z',
  feedback: {
    mistakes: [],
    writing: {
      task1: {
        band: 6,
        task_achievement: {
          band: 6,
          comment: 'The overview is present but some figures are missing.',
        },
        coherence_and_cohesion: { band: 6, comment: 'Paragraphing is adequate.' },
        lexical_resource: {
          band: 6.5,
          comment: 'Some topic vocabulary is used accurately.',
        },
        grammatical_range_and_accuracy: {
          band: 6,
          comment: 'Simple sentences are mostly accurate.',
        },
      },
      task2: {
        band: 7,
        task_response: { band: 7, comment: 'The position is clear throughout.' },
        coherence_and_cohesion: { band: 6.5, comment: 'Ideas are sequenced logically.' },
        lexical_resource: {
          band: 7,
          comment: 'A range of vocabulary is used with some flexibility.',
        },
        grammatical_range_and_accuracy: {
          band: 6.5,
          comment: 'Complex sentences are attempted.',
        },
      },
    },
  },
  weakness_links: [
    {
      id: '88888888-8888-8888-8888-888888888888',
      review_id: '77777777-7777-7777-7777-777777777777',
      attempt_id: writingAttempt.id,
      skill: 'writing',
      book: 'Writing Task Practice',
      unit: 'Unit 4',
      question_type: 'writing_task_1',
      note: 'Practise overviews for bar charts.',
      created_at: '2026-12-27T12:00:00Z',
    },
  ],
}

function renderResults(attempt: AttemptRecord, review: ReviewRecord | null) {
  return render(
    <MemoryRouter>
      <ResultsView attempt={attempt} review={review} />
    </MemoryRouter>,
  )
}

describe('ResultsView', () => {
  it('shows Reading raw score, mistakes, and book plus Unit recommendations', () => {
    renderResults(readingAttempt, readingReview)

    expect(screen.getByRole('heading', { name: 'Synthetic reading sample' })).toBeInTheDocument()
    expect(screen.getByText('Raw score 32 / 40')).toBeInTheDocument()
    expect(screen.getByText('Band 7.0')).toBeInTheDocument()
    expect(screen.getByText('Question 2')).toBeInTheDocument()
    expect(screen.getByText('The heading describes the wrong paragraph focus.')).toBeInTheDocument()
    expect(screen.getByText('Reading Skills Practice')).toBeInTheDocument()
    expect(screen.getByText('Unit 3')).toBeInTheDocument()
  })

  it('shows Writing estimated band and the four official criteria', () => {
    renderResults(writingAttempt, writingReview)

    expect(screen.getByText('Estimated band 6.5')).toBeInTheDocument()
    expect(screen.getByText(/Task Achievement/)).toBeInTheDocument()
    expect(screen.getByText(/Task Response/)).toBeInTheDocument()
    expect(screen.getAllByText(/Coherence and Cohesion/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Lexical Resource/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Grammatical Range and Accuracy/).length).toBeGreaterThan(0)
    expect(
      screen.getByText('The overview is present but some figures are missing.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Writing Task Practice')).toBeInTheDocument()
    expect(screen.getByText('Unit 4')).toBeInTheDocument()
  })

  it('shows Listening raw score and band after auto-grading', () => {
    renderResults(
      {
        ...readingAttempt,
        skill: 'listening',
        raw_score: 30,
        band_score: 7,
        test: {
          ...readingAttempt.test!,
          skill: 'listening',
          title: 'Synthetic listening sample',
        },
      },
      null,
    )

    expect(screen.getByText('Listening result')).toBeInTheDocument()
    expect(screen.getByText('Raw score 30 / 40')).toBeInTheDocument()
    expect(screen.getByText('Band 7.0')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Listening' })).toBeInTheDocument()
  })

  it('shows a waiting state when Writing is submitted without a review', () => {
    renderResults({ ...writingAttempt, status: 'submitted', band_score: null }, null)

    expect(screen.getByText('Waiting for review')).toBeInTheDocument()
    expect(screen.queryByText('Estimated band 6.5')).not.toBeInTheDocument()
  })

  it('shows a waiting state when Speaking is submitted without a review', () => {
    renderResults(
      {
        ...writingAttempt,
        skill: 'speaking',
        status: 'submitted',
        band_score: null,
        test: {
          ...writingAttempt.test!,
          skill: 'speaking',
          title: 'Synthetic speaking sample',
        },
      },
      null,
    )

    expect(screen.getByText('Speaking result')).toBeInTheDocument()
    expect(screen.getByText('Waiting for review')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Speaking' })).toBeInTheDocument()
    expect(screen.queryByText(/Raw score/)).not.toBeInTheDocument()
  })
})
