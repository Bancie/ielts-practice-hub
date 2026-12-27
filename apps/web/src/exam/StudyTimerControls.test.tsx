import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { StudyTimerPauseButton, StudyTimerPausedOverlay } from './StudyTimerControls.tsx'

describe('StudyTimerControls', () => {
  it('pauses study time from the exam header', async () => {
    const user = userEvent.setup()
    const onPause = vi.fn()
    render(<StudyTimerPauseButton onPause={onPause} paused={false} />)

    await user.click(screen.getByRole('button', { name: 'Pause' }))
    expect(onPause).toHaveBeenCalledTimes(1)
  })

  it('shows a resume overlay while the study timer is paused', async () => {
    const user = userEvent.setup()
    const onResume = vi.fn()
    render(<StudyTimerPausedOverlay onResume={onResume} paused />)

    expect(screen.getByRole('heading', { name: 'Study timer stopped' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Resume' }))
    expect(onResume).toHaveBeenCalledTimes(1)
  })
})
