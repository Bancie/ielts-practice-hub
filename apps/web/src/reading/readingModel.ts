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

const MATCHING_TYPES = new Set<ReadingQuestionType>([
  'matching_headings',
  'matching_information',
  'matching_features',
  'matching_sentence_endings',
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

export function isMatchingQuestionType(type: ReadingQuestionType): boolean {
  return MATCHING_TYPES.has(type)
}

export function isDiagramQuestionType(type: ReadingQuestionType): boolean {
  return type === 'diagram_label_completion'
}

export function matchingBankTitle(type: ReadingQuestionType): string {
  if (type === 'matching_headings') {
    return 'List of Headings'
  }
  if (type === 'matching_information') {
    return 'Paragraphs'
  }
  if (type === 'matching_features') {
    return 'List of Features'
  }
  if (type === 'matching_sentence_endings') {
    return 'Sentence Endings'
  }
  return 'Options'
}

export function matchingChoiceValue(option: string): string {
  const trimmed = option.trim()
  const roman = /^(xii|xi|x|ix|viii|vii|vi|v|iv|iii|ii|i)(?=$|[\s.):])/i.exec(trimmed)
  if (roman) {
    return roman[1].toLowerCase()
  }
  const letter = /^([A-Za-z])(?=$|[\s.):])/.exec(trimmed)
  if (letter) {
    return letter[1].toUpperCase()
  }
  return trimmed
}

export function matchingOptions(
  group: ReadingQuestionGroup,
  question: Question,
): string[] {
  if (question.options && question.options.length > 0) {
    return question.options
  }
  const shared = group.questions.find((item) => item.options && item.options.length > 0)
  return shared?.options ?? []
}

export function normalizeMatchingAnswer(
  value: AnswerValue | undefined,
  options: string[],
): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return ''
  }
  const choice = matchingChoiceValue(value)
  const match = options.find(
    (option) => option === value || matchingChoiceValue(option) === choice,
  )
  return match ? matchingChoiceValue(match) : choice
}

export function diagramAltText(imageUrl: string | null | undefined): string {
  if (!imageUrl) {
    return 'Diagram'
  }
  const fileName = imageUrl.split('/').pop()?.replace(/\.[^.]+$/, '') ?? 'diagram'
  return `${fileName.replace(/[-_]+/g, ' ')} diagram`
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
  pausedMs = 0,
): number {
  const started = Date.parse(startedAt)
  if (Number.isNaN(started)) {
    return durationSec
  }
  const elapsed = Math.floor((now - started - pausedMs) / 1000)
  return Math.max(0, durationSec - elapsed)
}

export function formatTimer(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
