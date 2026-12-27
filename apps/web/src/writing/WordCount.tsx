import { countWords, isUnderMinimum } from './wordCount.ts'

type WordCountProps = {
  text: string
  minWords: number
}

export function WordCount({ text, minWords }: WordCountProps) {
  const count = countWords(text)
  const underMinimum = isUnderMinimum(count, minWords)

  return (
    <p
      className={`text-sm tabular-nums ${underMinimum ? 'text-amber-800' : 'text-neutral-600'}`}
      data-testid="word-count"
      data-under-minimum={underMinimum ? 'true' : 'false'}
    >
      {count} / {minWords} words
      {underMinimum ? ' · Below minimum' : ''}
    </p>
  )
}
