import { useState } from 'react'
import type { components } from '../generated/openapi.d.ts'
import type { Question } from '../generated/schema.ts'
import { DiagramLabelQuestion } from './DiagramLabelQuestion.tsx'
import { MatchingQuestion } from './MatchingQuestion.tsx'
import {
  defaultChoiceOptions,
  isCoreQuestionType,
  isDiagramQuestionType,
  isMatchingQuestionType,
  isMultipleAnswerChoice,
} from './readingModel.ts'
import type { AnswerValue } from './types.ts'

type ReadingQuestionGroup = components['schemas']['ReadingQuestionGroup']

type QuestionRendererProps = {
  group: ReadingQuestionGroup
  question: Question
  value: AnswerValue | undefined
  onChange: (value: AnswerValue) => void
  showDiagramImage?: boolean
}

export function QuestionRenderer({
  group,
  question,
  value,
  onChange,
  showDiagramImage = true,
}: QuestionRendererProps) {
  const options = defaultChoiceOptions(group.type, question.options)
  const questionLabel = `Question ${question.number}`

  if (isMatchingQuestionType(group.type)) {
    return (
      <MatchingQuestion
        group={group}
        onChange={onChange}
        question={question}
        value={value}
      />
    )
  }

  if (isDiagramQuestionType(group.type)) {
    return (
      <DiagramLabelQuestion
        group={group}
        onChange={onChange}
        question={question}
        showImage={showDiagramImage}
        value={value}
      />
    )
  }

  if (!isCoreQuestionType(group.type)) {
    return (
      <article className="rounded-3xl border border-white/70 bg-white/70 p-5">
        <p className="text-sm font-medium text-neutral-500">{questionLabel}</p>
        <p className="mt-2 text-base text-neutral-900">{question.prompt}</p>
        <p className="mt-3 text-sm leading-6 text-neutral-600">
          This question type will be available in a later update.
        </p>
      </article>
    )
  }

  if (
    group.type === 'multiple_choice' ||
    group.type === 'identifying_information' ||
    group.type === 'identifying_writer_views'
  ) {
    const multiple = group.type === 'multiple_choice' && isMultipleAnswerChoice(group.instruction)
    const selected = Array.isArray(value) ? value : value ? [value] : []

    return (
      <fieldset className="rounded-3xl border border-white/70 bg-white/70 p-5">
        <legend className="px-1 text-sm font-medium text-neutral-500">{questionLabel}</legend>
        <p className="mt-1 text-base leading-7 text-neutral-900">{question.prompt}</p>
        <div className="mt-4 space-y-2">
          {options.map((option) => {
            const checked = selected.includes(option)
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
                    if (!multiple) {
                      onChange(option)
                      return
                    }
                    const next = checked
                      ? selected.filter((item) => item !== option)
                      : [...selected, option]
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
