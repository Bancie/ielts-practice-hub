import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LISTENING_ATTEMPT_ID, listeningExamContent } from './fixtures/listeningFixture.ts'
import { draftStorageKey } from './draftStorage.ts'
import { ListeningPlayer } from './ListeningPlayer.tsx'

function renderPlayer(
  overrides: Partial<Parameters<typeof ListeningPlayer>[0]> = {},
) {
  const onAutosave = vi.fn().mockResolvedValue(undefined)
  const onSubmit = vi.fn().mockResolvedValue({ raw_score: 32, band_score: 7.5 })
  const view = render(
    <ListeningPlayer
      attemptId={LISTENING_ATTEMPT_ID}
      durationSec={120}
      initialAnswers={{}}
      listening={listeningExamContent}
      onAutosave={onAutosave}
      onSubmit={onSubmit}
      startedAt={new Date().toISOString()}
      title="Synthetic listening fixture"
      {...overrides}
    />,
  )
  return { ...view, onAutosave, onSubmit }
}

describe('ListeningPlayer', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function play(this: HTMLMediaElement) {
      this.dispatchEvent(new Event('play'))
      return Promise.resolve()
    })
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('shows four parts, the timer, and the question navigator', () => {
    renderPlayer()

    expect(screen.getByRole('heading', { name: 'Synthetic listening fixture' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Part 1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Part 4' })).toBeInTheDocument()
    expect(screen.getByTestId('exam-timer')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Question navigator' })).toBeInTheDocument()
    expect(screen.getByText('Family name')).toBeInTheDocument()
  })

  it('plays exam audio from the recording control', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPlayer()

    const audio = screen.getByTestId('listening-audio') as HTMLAudioElement
    expect(audio).toHaveAttribute('src', '/sample-audio/listening-part-1.mp3')
    expect(screen.queryByRole('button', { name: /pause/i })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Play recording' }))
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled()
    expect(screen.getByText(/recording playing/i)).toBeInTheDocument()
  })

  it('renders all six official question types across the four parts', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPlayer()

    expect(screen.getByRole('textbox', { name: /question 1/i })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /question 2/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Part 2' }))
    expect(screen.getByRole('img', { name: /harbour plan/i })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'B the pier' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Part 3' }))
    expect(screen.getByRole('combobox', { name: /question 5/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Part 4' }))
    expect(screen.getByRole('textbox', { name: /question 6/i })).toBeInTheDocument()
  })

  it('saves answers for each type and restores them after a remount', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const first = renderPlayer()

    await user.type(screen.getByRole('textbox', { name: /question 1/i }), 'Okonkwo')
    await user.click(screen.getByRole('button', { name: 'Part 2' }))
    await user.click(screen.getByRole('radio', { name: 'B the pier' }))
    await user.click(screen.getByRole('button', { name: 'Part 3' }))
    await user.selectOptions(screen.getByRole('combobox', { name: /question 5/i }), 'B')

    expect(localStorage.getItem(draftStorageKey(LISTENING_ATTEMPT_ID))).toContain('Okonkwo')

    first.unmount()
    renderPlayer({ initialAnswers: {} })

    await user.click(screen.getByRole('button', { name: 'Part 1' }))
    expect(screen.getByRole('textbox', { name: /question 1/i })).toHaveValue('Okonkwo')
    await user.click(screen.getByRole('button', { name: 'Part 2' }))
    expect(screen.getByRole('radio', { name: 'B the pier' })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Part 3' }))
    expect(screen.getByRole('combobox', { name: /question 5/i })).toHaveValue('B')
  })

  it('saves a multiple choice answer as the option letter', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onAutosave } = renderPlayer()

    await user.click(screen.getByRole('button', { name: 'Part 2' }))
    await user.click(screen.getByRole('radio', { name: 'B the pier' }))
    await vi.advanceTimersByTimeAsync(800)
    expect(onAutosave.mock.calls.at(-1)?.[0]).toMatchObject({ '4': 'B' })
  })

  it('does not allow the recording to be replayed after reload', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const first = renderPlayer()

    await user.click(screen.getByRole('button', { name: 'Play recording' }))
    expect(screen.getByText(/recording playing/i)).toBeInTheDocument()

    first.unmount()
    renderPlayer()
    expect(screen.getByRole('button', { name: 'Play recording' })).toBeDisabled()
    expect(screen.getByText(/already played/i)).toBeInTheDocument()
  })

  it('debounces API auto-save after an answer change', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onAutosave } = renderPlayer()

    await user.type(screen.getByRole('textbox', { name: /question 1/i }), 'Okonkwo')
    expect(onAutosave).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(800)
    expect(onAutosave).toHaveBeenCalledTimes(1)
    expect(onAutosave.mock.calls[0][0]).toMatchObject({ '1': 'Okonkwo' })
  })

  it('submits answers and shows the raw score out of 40', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onSubmit } = renderPlayer()

    await user.type(screen.getByRole('textbox', { name: /question 1/i }), 'Okonkwo')
    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await user.click(screen.getByRole('button', { name: 'Confirm submit' }))

    expect(onSubmit).toHaveBeenCalled()
    expect(await screen.findByText('Raw score 32')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByText('Band 7.5')).toBeInTheDocument()
    })
  })
})
