import { useState } from 'react'
import type { components } from '../generated/openapi.d.ts'
import type { Question } from '../generated/schema.ts'
import {
  isCompletionQuestionType,
  isMultipleAnswerChoice,
  mapAltText,
  matchingChoiceValue,
  matchingOptions,
  normalizeMatchingAnswer,
} from './listeningModel.ts'
import type { AnswerValue } from './types.ts'

type ListeningQuestionGroup = components['schemas']['ListeningQuestionGroup']

type QuestionRendererProps = {
  group: ListeningQuestionGroup
  question: Question
  value: AnswerValue | undefined
  onChange: (value: AnswerValue) => void
  showMapImage?: boolean
}

export function MapFigure({ group }: { group: ListeningQuestionGroup }) {
  if (!group.image_url) {
    return (
      <p className="rounded-3xl border border-white/70 bg-white/70 p-5 text-sm text-neutral-600">
        Map image is unavailable.
      </p>
    )
  }

  return (
    <figure className="overflow-hidden rounded-3xl border border-white/70 bg-white/70 p-4">
      <img
        alt={mapAltText(group.image_url)}
        className="h-auto w-full rounded-2xl bg-white"
        src={group.image_url}
      />
    </figure>
  )
}

export function QuestionRenderer({
  group,
  question,
  value,
  onChange,
  showMapImage = true,
}: QuestionRendererProps) {
  const questionLabel = `Question ${question.number}`

  if (group.type === 'matching' || group.type === 'plan_map_diagram_labelling') {
    const options = matchingOptions(group, question)
    const selected = normalizeMatchingAnswer(value, options)
    return (
      <div className="space-y-4">
        {group.type === 'plan_map_diagram_labelling' && showMapImage ? (
          <MapFigure group={group} />
        ) : null}
        <label className="block rounded-3xl border border-white/70 bg-white/70 p-5">
          <span className="text-sm font-medium text-neutral-500">{questionLabel}</span>
          <span className="mt-2 block text-base leading-7 text-neutral-900">{question.prompt}</span>
          <select
            aria-label={questionLabel}
            className="mt-4 w-full rounded-2xl border border-white/80 bg-white/90 px-4 py-3 text-base text-neutral-900 outline-none ring-neutral-900/10 focus:ring-4"
            onChange={(event) => {
              if (event.target.value) {
                onChange(event.target.value)
              }
            }}
            value={selected}
          >
            <option value="">Select</option>
            {options.map((option) => (
              <option key={option} value={matchingChoiceValue(option)}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </div>
    )
  }

  if (group.type === 'multiple_choice') {
    const options = question.options ?? []
    const multiple = isMultipleAnswerChoice(group.instruction)
    const selected = Array.isArray(value) ? value : value ? [value] : []
    return (
      <fieldset className="rounded-3xl border border-white/70 bg-white/70 p-5">
        <legend className="px-1 text-sm font-medium text-neutral-500">{questionLabel}</legend>
        <p className="mt-1 text-base leading-7 text-neutral-900">{question.prompt}</p>
        <div className="mt-4 space-y-2">
          {options.map((option) => {
            const checked = selected.includes(option) || selected.includes(matchingChoiceValue(option))
            return (
              <label
                className="flex cursor-pointer items-start gap-3 rounded-2xl border border-transparent px-3 py-2 hover:bg-white"
                key={option}
              >
                <input
                  checked={checked}
                  className="mt-1"
                  name={multiple ? undefined : `question-${question.number}`}
                  onChange={() => {
                    const choice = matchingChoiceValue(option)
                    if (!multiple) {
                      onChange(choice)
                      return
                    }
                    const next = checked
                      ? selected.filter(
                          (item) => item !== option && item !== choice,
                        )
                      : [...selected, choice]
                    onChange(next)
                  }}
                  type={multiple ? 'checkbox' : 'radio'}
                  value={option}
                />
                <span className="text-sm leading-6 text-neutral-800">{option}</span>
              </label>
            )
          })}
        </div>
      </fieldset>
    )
  }

  if (!isCompletionQuestionType(group.type)) {
    return (
      <article className="rounded-3xl border border-white/70 bg-white/70 p-5">
        <p className="text-sm font-medium text-neutral-500">{questionLabel}</p>
        <p className="mt-2 text-base text-neutral-900">{question.prompt}</p>
      </article>
    )
  }

  return (
    <CompletionField
      onChange={onChange}
      prompt={question.prompt}
      questionLabel={questionLabel}
      value={typeof value === 'string' ? value : ''}
      wordLimit={group.word_limit}
    />
  )
}

function CompletionField({
  questionLabel,
  prompt,
  value,
  wordLimit,
  onChange,
}: {
  questionLabel: string
  prompt: string
  value: string
  wordLimit: number | null | undefined
  onChange: (value: AnswerValue) => void
}) {
  const [text, setText] = useState(value)

  return (
    <label className="block rounded-3xl border border-white/70 bg-white/70 p-5">
      <span className="text-sm font-medium text-neutral-500">{questionLabel}</span>
      <span className="mt-2 block text-base leading-7 text-neutral-900">{prompt}</span>
      {wordLimit ? (
        <span className="mt-2 block text-sm text-neutral-500">
          Write no more than {wordLimit} {wordLimit === 1 ? 'word' : 'words'}.
        </span>
      ) : null}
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
    </label>
  )
}
