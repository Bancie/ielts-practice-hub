import { useState } from 'react'
import type { components } from '../generated/openapi.d.ts'
import type { Question } from '../generated/schema.ts'
import {
  diagramAltText,
  matchingChoiceValue,
  matchingOptions,
  normalizeMatchingAnswer,
} from './readingModel.ts'
import type { AnswerValue } from './types.ts'

type ReadingQuestionGroup = components['schemas']['ReadingQuestionGroup']

type DiagramLabelQuestionProps = {
  group: ReadingQuestionGroup
  question: Question
  value: AnswerValue | undefined
  onChange: (value: AnswerValue) => void
  showImage?: boolean
}

export function DiagramFigure({ group }: { group: ReadingQuestionGroup }) {
  if (!group.image_url) {
    return (
      <p className="rounded-3xl border border-white/70 bg-white/70 p-5 text-sm text-neutral-600">
        Diagram image is unavailable.
      </p>
    )
  }

  return (
    <figure className="overflow-hidden rounded-3xl border border-white/70 bg-white/70 p-4">
      <img
        alt={diagramAltText(group.image_url)}
        className="h-auto w-full rounded-2xl bg-white"
        src={group.image_url}
      />
    </figure>
  )
}

export function DiagramLabelQuestion({
  group,
  question,
  value,
  onChange,
  showImage = true,
}: DiagramLabelQuestionProps) {
  const questionLabel = `Question ${question.number}`
  const options = matchingOptions(group, question)
  const [text, setText] = useState(typeof value === 'string' ? value : '')

  return (
    <div className="space-y-4">
      {showImage ? <DiagramFigure group={group} /> : null}
      <label className="block rounded-3xl border border-white/70 bg-white/70 p-5">
        <span className="text-sm font-medium text-neutral-500">{questionLabel}</span>
        <span className="mt-2 block text-base leading-7 text-neutral-900">{question.prompt}</span>
        {group.word_limit ? (
          <span className="mt-2 block text-sm text-neutral-500">
            Write no more than {group.word_limit} {group.word_limit === 1 ? 'word' : 'words'}.
          </span>
        ) : null}
        {options.length > 0 ? (
          <select
            aria-label={questionLabel}
            className="mt-4 w-full rounded-2xl border border-white/80 bg-white/90 px-4 py-3 text-base text-neutral-900 outline-none ring-neutral-900/10 focus:ring-4"
            onChange={(event) => {
              if (event.target.value) {
                onChange(event.target.value)
              }
            }}
            value={normalizeMatchingAnswer(value, options)}
          >
            <option value="">Select</option>
            {options.map((option) => (
              <option key={option} value={matchingChoiceValue(option)}>
                {option}
              </option>
            ))}
          </select>
        ) : (
          <input
            aria-label={questionLabel}
            className="mt-4 w-full rounded-2xl border border-white/80 bg-white/90 px-4 py-3 text-base text-neutral-900 outline-none ring-neutral-900/10 transition focus:ring-4"
            onChange={(event) => {
              setText(event.target.value)
              onChange(event.target.value)
            }}
            type="text"
            value={text}
          />
        )}
      </label>
    </div>
  )
}
