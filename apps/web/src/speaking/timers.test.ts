import { describe, expect, it } from 'vitest'
import {
  PART1_DURATION_SEC,
  PART2_PREP_SEC,
  PART2_SPEAK_SEC,
  PART3_DURATION_SEC,
  partTimerSeconds,
} from './timers.ts'

describe('speaking timers', () => {
  it('uses the official Part 2 preparation and speaking lengths', () => {
    expect(PART2_PREP_SEC).toBe(60)
    expect(PART2_SPEAK_SEC).toBe(120)
    expect(partTimerSeconds('part2-prep')).toBe(60)
    expect(partTimerSeconds('part2-speak')).toBe(120)
  })

  it('gives Part 1 and Part 3 their own speaking timers', () => {
    expect(PART1_DURATION_SEC).toBe(300)
    expect(PART3_DURATION_SEC).toBe(300)
    expect(partTimerSeconds('part1')).toBe(300)
    expect(partTimerSeconds('part3')).toBe(300)
  })
})
