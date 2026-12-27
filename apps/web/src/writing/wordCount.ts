export function countWords(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) {
    return 0
  }
  return trimmed.split(/\s+/).length
}

export function isUnderMinimum(count: number, minWords: number): boolean {
  return count < minWords
}
