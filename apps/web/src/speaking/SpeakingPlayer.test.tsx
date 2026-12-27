import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SPEAKING_ATTEMPT_ID, speakingExamContent } from './fixtures/speakingFixture.ts'
import { SpeakingPlayer } from './SpeakingPlayer.tsx'
import type { RecordedClip, RecorderSession, UploadedRecording } from './types.ts'

function clip(label: string): RecordedClip {
  return {
    blob: new Blob([label], { type: 'audio/webm' }),
    mimeType: 'audio/webm',
    durationSec: 12,
  }
}

function uploaded(storageKey: string, durationSec = 12): UploadedRecording {
  return {
    storage_key: storageKey,
    duration_sec: durationSec,
    mime_type: 'audio/webm',
    byte_size: 2048,
  }
}

function renderPlayer(
  overrides: Partial<Parameters<typeof SpeakingPlayer>[0]> = {},
) {
  const onAutosave = vi.fn().mockResolvedValue(undefined)
  const onSubmit = vi.fn().mockResolvedValue({ status: 'submitted' })
  const createRecorder = vi.fn(
    async (): Promise<RecorderSession> => ({
      stop: async () => clip('part-audio'),
    }),
  )
  const uploadClip = vi.fn(async (recorded: RecordedClip) =>
    uploaded(
      `speaking/${recorded.durationSec.toString().padStart(8, '0')}-aaaa-4aaa-8aaa-aaaaaaaaaaaa.webm`,
    ),
  )
  const view = render(
    <SpeakingPlayer
      attemptId={SPEAKING_ATTEMPT_ID}
      createRecorder={createRecorder}
      durationSec={840}
      initialAnswers={{}}
      onAutosave={onAutosave}
      onSubmit={onSubmit}
      speaking={speakingExamContent}
      startedAt={new Date().toISOString()}
      title="Synthetic speaking fixture"
      uploadClip={uploadClip}
      {...overrides}
    />,
  )
  return { ...view, onAutosave, onSubmit, createRecorder, uploadClip }
}

describe('SpeakingPlayer', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('shows Part 1 prompts and a Part 1 timer', () => {
    renderPlayer()

    expect(screen.getByRole('heading', { name: 'Synthetic speaking fixture' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Part 1' })).toBeInTheDocument()
    expect(screen.getByText('Do you prefer mornings or evenings?')).toBeInTheDocument()
    expect(screen.getByTestId('part-timer')).toHaveTextContent('05:00')
    expect(screen.getByTestId('exam-timer')).toBeInTheDocument()
  })

  it('runs the Part 2 cue card with 60-second preparation and 120-second speaking timers', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPlayer()

    await user.click(screen.getByRole('button', { name: 'Part 2' }))
    expect(screen.getByText('Describe a useful website you use.')).toBeInTheDocument()
    expect(screen.getByText('what the website is')).toBeInTheDocument()
    expect(screen.getByTestId('part-timer')).toHaveTextContent('01:00')

    await user.click(screen.getByRole('button', { name: 'Start preparation' }))
    await vi.advanceTimersByTimeAsync(60_000)
    await waitFor(() => {
      expect(screen.getByTestId('part-timer')).toHaveTextContent('02:00')
    })
    expect(screen.getByText('Part 2 · Speaking')).toBeInTheDocument()
  })

  it('shows Part 3 discussion prompts and a Part 3 timer', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    renderPlayer()

    await user.click(screen.getByRole('button', { name: 'Part 3' }))
    expect(screen.getByText('How has the internet changed the way people learn?')).toBeInTheDocument()
    expect(screen.getByTestId('part-timer')).toHaveTextContent('05:00')
  })

  it('records a compressed clip, uploads it, and links the storage key to the attempt', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { createRecorder, uploadClip, onAutosave } = renderPlayer()

    await user.click(screen.getByRole('button', { name: 'Record answer' }))
    await user.click(screen.getByRole('button', { name: 'Stop recording' }))

    expect(createRecorder).toHaveBeenCalled()
    expect(uploadClip).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(800)
    expect(onAutosave).toHaveBeenCalled()
    const payload = onAutosave.mock.calls.at(-1)?.[0] as {
      answers: { part1?: Array<{ storage_key: string; mime_type: string }> }
      media_refs: { recordings: Array<{ storage_key: string }> }
    }
    expect(payload.answers.part1?.[0]?.mime_type).toBe('audio/webm')
    expect(payload.answers.part1?.[0]?.storage_key).toMatch(/^speaking\//)
    expect(payload.media_refs.recordings[0]?.storage_key).toBe(payload.answers.part1?.[0]?.storage_key)
  })

  it('submits recordings and marks the attempt for review', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { onSubmit } = renderPlayer({
      initialAnswers: {
        part1: [
          {
            prompt_index: 0,
            storage_key: 'speaking/550e8400-e29b-41d4-a716-446655440011.webm',
            duration_sec: 20,
            mime_type: 'audio/webm',
            byte_size: 2048,
          },
          {
            prompt_index: 1,
            storage_key: 'speaking/550e8400-e29b-41d4-a716-446655440012.webm',
            duration_sec: 20,
            mime_type: 'audio/webm',
            byte_size: 2048,
          },
        ],
        part2: {
          notes: 'Notes',
          storage_key: 'speaking/550e8400-e29b-41d4-a716-446655440013.webm',
          duration_sec: 90,
          mime_type: 'audio/webm',
          byte_size: 4096,
        },
        part3: [
          {
            prompt_index: 0,
            storage_key: 'speaking/550e8400-e29b-41d4-a716-446655440014.webm',
            duration_sec: 30,
            mime_type: 'audio/webm',
            byte_size: 2048,
          },
          {
            prompt_index: 1,
            storage_key: 'speaking/550e8400-e29b-41d4-a716-446655440015.webm',
            duration_sec: 30,
            mime_type: 'audio/webm',
            byte_size: 2048,
          },
        ],
      },
    })

    await user.click(screen.getByRole('button', { name: 'Submit' }))
    await user.click(screen.getByRole('button', { name: 'Confirm submit' }))

    expect(onSubmit).toHaveBeenCalled()
    expect(await screen.findByText(/marked for review/i)).toBeInTheDocument()
  })
})
