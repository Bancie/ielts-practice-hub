type StudyTimerControlsProps = {
  paused: boolean
  busy?: boolean
  error?: string | null
  onPause: () => void
  onResume: () => void
}

export function StudyTimerPauseButton({
  paused,
  busy = false,
  onPause,
}: Pick<StudyTimerControlsProps, 'paused' | 'busy' | 'onPause'>) {
  if (paused) {
    return null
  }
  return (
    <button
      className="rounded-full border border-neutral-200 bg-white/80 px-4 py-2 text-sm font-medium text-neutral-800 disabled:opacity-60"
      disabled={busy}
      onClick={onPause}
      type="button"
    >
      Pause
    </button>
  )
}

export function StudyTimerPausedOverlay({
  paused,
  busy = false,
  error = null,
  onResume,
}: Pick<StudyTimerControlsProps, 'paused' | 'busy' | 'error' | 'onResume'>) {
  if (!paused) {
    return null
  }
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-neutral-900/40 px-6 backdrop-blur-md">
      <div className="w-full max-w-md rounded-[28px] border border-white/70 bg-white/90 p-8 text-center shadow-xl">
        <p className="text-sm font-medium tracking-[0.18em] text-neutral-500 uppercase">Paused</p>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-neutral-900">
          Study timer stopped
        </h2>
        <p className="mt-3 text-sm leading-6 text-neutral-600">
          Rest time is not logged. Resume when you are ready to continue.
        </p>
        {error ? (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        <button
          className="mt-6 rounded-full bg-neutral-900 px-5 py-2 text-sm font-medium text-white disabled:opacity-60"
          disabled={busy}
          onClick={onResume}
          type="button"
        >
          Resume
        </button>
      </div>
    </div>
  )
}
