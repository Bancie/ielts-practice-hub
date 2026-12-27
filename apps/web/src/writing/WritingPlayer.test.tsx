import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { draftStorageKey } from './draftStorage.ts'
import { syntheticWritingContent, WRITING_ATTEMPT_ID } from './fixtures/writingFixture.ts'
import { WritingPlayer } from './WritingPlayer.tsx'

function words(count: number): string {
  return Array.from({ length: count }, (_, index) => `word${index + 1}`).join(' ')
}

function renderPlayer(
  overrides: Partial<Parameters<typeof WritingPlayer>[0]> = {},
) {
  const onAutosave = vi.fn().mockResolvedValue(undefined)
  const onSubmit = vi.fn().mockResolvedValue({ status: 'submitted' })
  const view = render(
    <WritingPlayer
      attemptId={WRITING_ATTEMPT_ID}
      durationSec={120}
      initialAnswers={{}}
      onAutosave={onAutosave}
      onSubmit={onSubmit}
      startedAt={new Date().toISOString()}
      title="Synthetic writing fixture"
      writing={syntheticWritingContent}
      {...overrides}
    />,
  )
  return { ...view, onAutosave, onSubmit }
}

describe('WritingPlayer', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('renders Task 1 and Task 2 in a split-screen layout and accepts text', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPlayer()

    expect(screen.getByTestId('writing-split-screen')).toBeInTheDocument()
    expect(screen.getByText(/synthetic library visits/i)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Task 1 chart' })).toBeInTheDocument()

    const task1 = screen.getByRole('textbox', { name: 'Task 1 answer' })
    await user.type(task1, 'North recorded fewer visits.')
    expect(task1).toHaveValue('North recorded fewer visits.')

    await user.click(screen.getByRole('button', { name: /Task 2/ }))
    expect(screen.getByText(/prefer to study alone/i)).toBeInTheDocument()
    const task2 = screen.getByRole('textbox', { name: 'Task 2 answer' })
    await user.type(task2, 'I agree that studying alone can help focus.')
    expect(task2).toHaveValue('I agree that studying alone can help focus.')
  })

  it('updates the live word count and flags under-minimum answers', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPlayer()

    const wordCount = screen.getByTestId('word-count')
    expect(wordCount).toHaveTextContent('0 / 150 words')
    expect(wordCount).toHaveAttribute('data-under-minimum', 'true')
    expect(wordCount).toHaveTextContent('Below minimum')

    await user.click(screen.getByRole('textbox', { name: 'Task 1 answer' }))
    await user.paste(words(150))
    expect(screen.getByTestId('word-count')).toHaveTextContent('150 / 150 words')
    expect(screen.getByTestId('word-count')).toHaveAttribute('data-under-minimum', 'false')

    await user.click(screen.getByRole('button', { name: /Task 2/ }))
    expect(screen.getByTestId('word-count')).toHaveTextContent('0 / 250 words')
    expect(screen.getByTestId('word-count')).toHaveAttribute('data-under-minimum', 'true')

    await user.click(screen.getByRole('textbox', { name: 'Task 2 answer' }))
    await user.paste(words(250))
    expect(screen.getByTestId('word-count')).toHaveTextContent('250 / 250 words')
    expect(screen.getByTestId('word-count')).toHaveAttribute('data-under-minimum', 'false')
  })

  it('counts down the remaining exam time', async () => {
    renderPlayer({
      durationSec: 120,
      startedAt: new Date().toISOString(),
    })

    expect(screen.getByTestId('exam-timer')).toHaveTextContent('02:00')
    await vi.advanceTimersByTimeAsync(1000)
    await waitFor(() => {
      expect(screen.getByTestId('exam-timer')).toHaveTextContent('01:59')
    })
  })

  it('restores saved draft text after a remount', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const first = renderPlayer()

    await user.type(
      screen.getByRole('textbox', { name: 'Task 1 answer' }),
      'Harbour visits stayed lower.',
    )
    await user.click(screen.getByRole('button', { name: /Task 2/ }))
    await user.type(
      screen.getByRole('textbox', { name: 'Task 2 answer' }),
      'Studying alone is useful.',
    )
    expect(localStorage.getItem(draftStorageKey(WRITING_ATTEMPT_ID))).toContain(
      'Harbour visits stayed lower.',
    )

    first.unmount()
    renderPlayer({ initialAnswers: {} })

    await user.click(screen.getByRole('button', { name: /Task 2/ }))
    expect(screen.getByRole('textbox', { name: 'Task 2 answer' })).toHaveValue(
      'Studying alone is useful.',
    )
    await user.click(screen.getByRole('button', { name: /Task 1/ }))
    expect(screen.getByRole('textbox', { name: 'Task 1 answer' })).toHaveValue(
      'Harbour visits stayed lower.',
    )
  })

  it('restores API answers when no local draft exists', () => {
    renderPlayer({
      initialAnswers: {
        task1: 'Saved task one from the API.',
        task2: 'Saved task two from the API.',
      },
    })

    expect(screen.getByRole('textbox', { name: 'Task 1 answer' })).toHaveValue(
      'Saved task one from the API.',
    )
  })

  it('debounces API auto-save after an essay change', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onAutosave } = renderPlayer()

    await user.type(screen.getByRole('textbox', { name: 'Task 1 answer' }), 'Draft essay')
    expect(onAutosave).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(800)
    expect(onAutosave).toHaveBeenCalled()
    expect(onAutosave.mock.calls.at(-1)?.[0]).toMatchObject({
      task1: 'Draft essay',
      task2: '',
    })
  })

  it('submits both essays for review', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onSubmit } = renderPlayer()

    await user.type(screen.getByRole('textbox', { name: 'Task 1 answer' }), 'Task one essay')
    await user.click(screen.getByRole('button', { name: /Task 2/ }))
    await user.type(screen.getByRole('textbox', { name: 'Task 2 answer' }), 'Task two essay')
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await user.click(screen.getByRole('button', { name: 'Confirm submit' }))

    expect(onSubmit).toHaveBeenCalledWith({
      task1: 'Task one essay',
      task2: 'Task two essay',
    })
    expect(await screen.findByText('Both essays were stored and marked for review.')).toBeInTheDocument()
  })
})
