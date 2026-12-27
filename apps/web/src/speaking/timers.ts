export const PART1_DURATION_SEC = 300
export const PART2_PREP_SEC = 60
export const PART2_SPEAK_SEC = 120
export const PART3_DURATION_SEC = 300

export type PartTimerKind = 'part1' | 'part2-prep' | 'part2-speak' | 'part3'

export function partTimerSeconds(kind: PartTimerKind): number {
  if (kind === 'part1') {
    return PART1_DURATION_SEC
  }
  if (kind === 'part2-prep') {
    return PART2_PREP_SEC
  }
  if (kind === 'part2-speak') {
    return PART2_SPEAK_SEC
  }
  return PART3_DURATION_SEC
}

export function remainingFromStart(
  startedAt: string | null,
  durationSec: number,
  now = Date.now(),
): number {
  if (!startedAt) {
    return durationSec
  }
  const started = Date.parse(startedAt)
  if (Number.isNaN(started)) {
    return durationSec
  }
  const elapsed = Math.floor((now - started) / 1000)
  return Math.max(0, durationSec - elapsed)
}
