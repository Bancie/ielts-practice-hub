import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CORE_READING_ATTEMPT_ID,
  coreReadingContent,
  publicSampleReadingContent,
} from './fixtures/coreReadingFixture.ts'
import { draftStorageKey } from './draftStorage.ts'
import { ReadingPlayer } from './ReadingPlayer.tsx'

function renderPlayer(
  overrides: Partial<Parameters<typeof ReadingPlayer>[0]> = {},
) {
  const onAutosave = vi.fn().mockResolvedValue(undefined)
  const onSubmit = vi.fn().mockResolvedValue({ raw_score: 27, band_score: 6.5 })
  const view = render(
    <ReadingPlayer
      attemptId={CORE_READING_ATTEMPT_ID}
      durationSec={120}
      initialAnswers={{}}
      onAutosave={onAutosave}
      onSubmit={onSubmit}
      reading={coreReadingContent}
      startedAt={new Date().toISOString()}
      title="Synthetic core reading fixture"
      {...overrides}
    />,
  )
  return { ...view, onAutosave, onSubmit }
}

describe('ReadingPlayer', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('shows the passage and questions in a split-screen layout', () => {
    renderPlayer()

    expect(screen.getByRole('heading', { name: 'Harbour lights' })).toBeInTheDocument()
    expect(screen.getByText(/last ferry could dock safely/i)).toBeInTheDocument()
    expect(screen.getByText('Why did the harbour lights stay on?')).toBeInTheDocument()
    expect(screen.getByTestId('reading-split-screen')).toBeInTheDocument()
  })

  it('highlights selected passage text and stores a note', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPlayer()

    const passage = screen.getByTestId('passage-text')
    const textNode = passage.firstChild
    expect(textNode).toBeTruthy()
    const range = document.createRange()
    range.setStart(textNode!, 4)
    range.setEnd(textNode!, 18)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    fireEvent.mouseUp(passage)

    await user.click(await screen.findByRole('button', { name: 'Highlight' }))
    expect(passage.querySelector('mark')).toHaveTextContent('harbour lights')

    await user.click(screen.getByRole('button', { name: 'Add note' }))
    await user.type(screen.getByRole('textbox', { name: 'Note' }), 'Check the ferry detail')
    await user.click(screen.getByRole('button', { name: 'Save note' }))
    expect(screen.getByText('Check the ferry detail')).toBeInTheDocument()
  })

  it('jumps to a question from the bottom navigator', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPlayer()

    await user.click(screen.getByRole('button', { name: 'Question 5' }))
    expect(screen.getByRole('heading', { name: 'Library hours' })).toBeInTheDocument()
    expect(screen.getByText('Students asked for quiet ______.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Question 5' })).toHaveAttribute(
      'aria-current',
      'true',
    )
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

  it('restores saved answers after a remount', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const first = renderPlayer()

    await user.click(screen.getByRole('radio', { name: 'TRUE' }))
    expect(localStorage.getItem(draftStorageKey(CORE_READING_ATTEMPT_ID))).toContain('TRUE')

    first.unmount()
    renderPlayer({ initialAnswers: {} })

    expect(screen.getByRole('radio', { name: 'TRUE' })).toBeChecked()
  })

  it('debounces API auto-save after an answer change', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onAutosave } = renderPlayer()

    await user.click(screen.getByRole('radio', { name: 'TRUE' }))
    expect(onAutosave).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(800)
    expect(onAutosave).toHaveBeenCalledTimes(1)
    expect(onAutosave.mock.calls[0][0]).toMatchObject({ '3': 'TRUE' })
  })

  it('pauses and resumes the study timer', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const onPause = vi.fn().mockResolvedValue(undefined)
    const onResume = vi.fn().mockResolvedValue(undefined)
    renderPlayer({ onPause, onResume })

    await user.click(screen.getByRole('button', { name: 'Pause' }))
    expect(onPause).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('heading', { name: 'Study timer stopped' })).toBeInTheDocument()
    const pausedTimer = screen.getByTestId('exam-timer').textContent
    await vi.advanceTimersByTimeAsync(2000)
    expect(screen.getByTestId('exam-timer')).toHaveTextContent(pausedTimer ?? '')

    await user.click(screen.getByRole('button', { name: 'Resume' }))
    expect(onResume).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Study timer stopped' })).not.toBeInTheDocument()
    })
  })

  it('submits answers and shows the raw score', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onSubmit } = renderPlayer()

    await user.click(screen.getByRole('radio', { name: 'A For the last ferry' }))
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await user.click(screen.getByRole('button', { name: 'Confirm submit' }))

    expect(onSubmit).toHaveBeenCalled()
    expect(await screen.findByText('Raw score 27')).toBeInTheDocument()
  })

  it('renders public sample core questions and restores a typed answer', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const first = render(
      <ReadingPlayer
        attemptId="public-sample-attempt"
        durationSec={3600}
        initialAnswers={{}}
        onAutosave={vi.fn().mockResolvedValue(undefined)}
        onSubmit={vi.fn()}
        reading={publicSampleReadingContent}
        startedAt={new Date().toISOString()}
        title="Public sample reading test"
      />,
    )

    await user.click(screen.getByRole('radio', { name: 'TRUE' }))
    await user.click(screen.getByRole('button', { name: 'Question 3' }))
    await user.type(screen.getByRole('textbox', { name: /question 3/i }), 'water temperature')

    first.unmount()
    render(
      <ReadingPlayer
        attemptId="public-sample-attempt"
        durationSec={3600}
        initialAnswers={{}}
        onAutosave={vi.fn().mockResolvedValue(undefined)}
        onSubmit={vi.fn()}
        reading={publicSampleReadingContent}
        startedAt={new Date().toISOString()}
        title="Public sample reading test"
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Question 3' }))
    expect(screen.getByRole('textbox', { name: /question 3/i })).toHaveValue(
      'water temperature',
    )
    const navigator = screen.getByRole('navigation', { name: 'Question navigator' })
    expect(within(navigator).getByRole('button', { name: 'Question 1' })).toBeInTheDocument()
  })
})
