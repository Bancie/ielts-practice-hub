import type { components } from '../generated/openapi.d.ts'
import type {
  Question,
  ReadingContent,
  ReadingQuestionType,
} from '../generated/schema.ts'

import type { AnswerValue } from './types.ts'

type ReadingPassage = components['schemas']['ReadingPassage']
type ReadingQuestionGroup = components['schemas']['ReadingQuestionGroup']

export type FlatQuestion = {
  passageNumber: number
  group: ReadingQuestionGroup
  question: Question
}

const CORE_TYPES = new Set<ReadingQuestionType>([
  'multiple_choice',
  'identifying_information',
  'identifying_writer_views',
  'sentence_completion',
  'summary_note_table_flowchart_completion',
  'short_answer',
])

export function flattenQuestions(reading: ReadingContent): FlatQuestion[] {
  const items: FlatQuestion[] = []
  for (const passage of reading.passages) {
    for (const group of passage.question_groups) {
      for (const question of group.questions) {
        items.push({
          passageNumber: passage.passage_number,
          group,
          question,
        })
      }
    }
  }
  return items.sort((left, right) => left.question.number - right.question.number)
}

export function passageForQuestion(
  reading: ReadingContent,
  questionNumber: number,
): ReadingPassage {
  const match = flattenQuestions(reading).find(
    (item) => item.question.number === questionNumber,
  )
  const passageNumber = match?.passageNumber ?? reading.passages[0]?.passage_number ?? 1
  return (
    reading.passages.find((passage) => passage.passage_number === passageNumber) ??
    reading.passages[0]
  )
}

export function isCoreQuestionType(type: ReadingQuestionType): boolean {
  return CORE_TYPES.has(type)
}

export function isMultipleAnswerChoice(instruction: string): boolean {
  return /\b(two|three|2|3)\b/i.test(instruction) && /choose/i.test(instruction)
}

export function isAnswered(value: AnswerValue | undefined): boolean {
  if (Array.isArray(value)) {
    return value.length > 0
  }
  return typeof value === 'string' && value.trim().length > 0
}

export function defaultChoiceOptions(
  type: ReadingQuestionType,
  options: string[] | null | undefined,
): string[] {
  if (options && options.length > 0) {
    return options
  }
  if (type === 'identifying_information') {
    return ['TRUE', 'FALSE', 'NOT GIVEN']
  }
  if (type === 'identifying_writer_views') {
    return ['YES', 'NO', 'NOT GIVEN']
  }
  return []
}

export function remainingSeconds(
  startedAt: string,
  durationSec: number,
  now = Date.now(),
): number {
  const started = Date.parse(startedAt)
  if (Number.isNaN(started)) {
    return durationSec
  }
  const elapsed = Math.floor((now - started) / 1000)
  return Math.max(0, durationSec - elapsed)
}

export function formatTimer(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
