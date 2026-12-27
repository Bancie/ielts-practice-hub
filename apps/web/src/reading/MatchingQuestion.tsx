import { useState, type DragEvent } from 'react'
import type { components } from '../generated/openapi.d.ts'
import type { Question } from '../generated/schema.ts'
import {
  matchingBankTitle,
  matchingChoiceValue,
  matchingOptions,
  normalizeMatchingAnswer,
} from './readingModel.ts'
import type { AnswerValue } from './types.ts'

type ReadingQuestionGroup = components['schemas']['ReadingQuestionGroup']

type MatchingQuestionProps = {
  group: ReadingQuestionGroup
  question: Question
  value: AnswerValue | undefined
  onChange: (value: AnswerValue) => void
}

export function MatchingQuestion({
  group,
  question,
  value,
  onChange,
}: MatchingQuestionProps) {
  const options = matchingOptions(group, question)
  const selected = normalizeMatchingAnswer(value, options)
  const questionLabel = `Question ${question.number}`
  const [dropActive, setDropActive] = useState(false)

  function assign(option: string) {
    onChange(matchingChoiceValue(option))
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDropActive(false)
    const dropped = event.dataTransfer.getData('text/plain')
    if (dropped) {
      assign(dropped)
    }
  }

  return (
    <article className="rounded-3xl border border-white/70 bg-white/70 p-5">
      <p className="text-sm font-medium text-neutral-500">{questionLabel}</p>
      <p className="mt-2 text-base leading-7 text-neutral-900">{question.prompt}</p>

      <div className="mt-4">
        <p className="text-sm font-medium text-neutral-700">{matchingBankTitle(group.type)}</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {options.map((option) => {
            const choice = matchingChoiceValue(option)
            const pressed = selected === choice
            return (
              <li key={option}>
                <button
                  aria-pressed={pressed}
                  className={`rounded-full border px-3 py-1.5 text-sm transition ${
                    pressed
                      ? 'border-neutral-900 bg-neutral-900 text-white'
                      : 'border-white/80 bg-white/90 text-neutral-800 hover:bg-white'
                  }`}
                  draggable
                  onClick={() => assign(option)}
                  onDragStart={(event) => {
                    event.dataTransfer.setData('text/plain', option)
                    event.dataTransfer.effectAllowed = 'copy'
                  }}
                  type="button"
                >
                  {option}
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      <div
        className={`mt-4 rounded-2xl border px-4 py-3 ${
          dropActive ? 'border-neutral-900 bg-white' : 'border-white/80 bg-white/90'
        }`}
        onDragOver={(event) => {
          event.preventDefault()
          setDropActive(true)
        }}
        onDragLeave={() => setDropActive(false)}
        onDrop={handleDrop}
      >
        <label className="block">
          <span className="text-sm text-neutral-500">Choose an answer, or drop one here.</span>
          <select
            aria-label={questionLabel}
            className="mt-2 w-full rounded-2xl border border-white/80 bg-white px-4 py-3 text-base text-neutral-900 outline-none ring-neutral-900/10 focus:ring-4"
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
    </article>
  )
}
