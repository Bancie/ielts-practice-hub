import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { draftStorageKey } from './draftStorage.ts'
import {
  MATCHING_READING_ATTEMPT_ID,
  matchingDiagramReadingContent,
} from './fixtures/matchingDiagramFixture.ts'
import { ReadingPlayer } from './ReadingPlayer.tsx'

function renderPlayer() {
  const onAutosave = vi.fn().mockResolvedValue(undefined)
  const onSubmit = vi.fn().mockResolvedValue({ raw_score: 32, band_score: 7 })
  const view = render(
    <ReadingPlayer
      attemptId={MATCHING_READING_ATTEMPT_ID}
      durationSec={120}
      initialAnswers={{}}
      onAutosave={onAutosave}
      onSubmit={onSubmit}
      reading={matchingDiagramReadingContent}
      startedAt={new Date().toISOString()}
      title="Synthetic matching reading fixture"
    />,
  )
  return { ...view, onAutosave, onSubmit }
}

describe('ReadingPlayer matching and diagram types', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('saves matching and diagram answers and restores them after reload', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const first = renderPlayer()

    await user.selectOptions(screen.getByRole('combobox', { name: /question 1/i }), 'ii')
    await user.click(screen.getByRole('button', { name: 'Question 4' }))
    await user.selectOptions(screen.getByRole('combobox', { name: /question 4/i }), 'B')
    await user.click(screen.getByRole('button', { name: 'Question 6' }))
    await user.type(screen.getByRole('textbox', { name: /question 6/i }), 'sensor')

    expect(localStorage.getItem(draftStorageKey(MATCHING_READING_ATTEMPT_ID))).toContain('ii')
    expect(localStorage.getItem(draftStorageKey(MATCHING_READING_ATTEMPT_ID))).toContain(
      'sensor',
    )

    first.unmount()
    renderPlayer()

    await user.click(screen.getByRole('button', { name: 'Question 1' }))
    expect(screen.getByRole('combobox', { name: /question 1/i })).toHaveValue('ii')
    await user.click(screen.getByRole('button', { name: 'Question 4' }))
    expect(screen.getByRole('combobox', { name: /question 4/i })).toHaveValue('B')
    await user.click(screen.getByRole('button', { name: 'Question 6' }))
    expect(screen.getByRole('textbox', { name: /question 6/i })).toHaveValue('sensor')

    const navigator = screen.getByRole('navigation', { name: 'Question navigator' })
    expect(within(navigator).getByRole('button', { name: 'Question 1' })).toBeInTheDocument()
    expect(within(navigator).getByRole('button', { name: 'Question 6' })).toBeInTheDocument()
  })

  it('auto-saves matching and diagram answers through the player', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onAutosave } = renderPlayer()

    await user.selectOptions(screen.getByRole('combobox', { name: /question 1/i }), 'ii')
    await vi.advanceTimersByTimeAsync(800)
    await waitFor(() => {
      expect(onAutosave).toHaveBeenCalled()
    })
    expect(onAutosave.mock.calls.at(-1)?.[0]).toMatchObject({ '1': 'ii' })
  })
})
