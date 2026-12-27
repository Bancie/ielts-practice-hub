import { describe, expect, it } from 'vitest'
import { countWords, isUnderMinimum } from './wordCount.ts'

describe('countWords', () => {
  it('returns 0 for empty or whitespace-only text', () => {
    expect(countWords('')).toBe(0)
    expect(countWords('   \n\t  ')).toBe(0)
  })

  it('counts words separated by any whitespace', () => {
    expect(countWords('Library visits rose in Central.')).toBe(5)
    expect(countWords('  well-known   towns  ')).toBe(2)
  })

  it('flags answers below the task minimum', () => {
    expect(isUnderMinimum(149, 150)).toBe(true)
    expect(isUnderMinimum(150, 150)).toBe(false)
    expect(isUnderMinimum(249, 250)).toBe(true)
    expect(isUnderMinimum(250, 250)).toBe(false)
  })
})
