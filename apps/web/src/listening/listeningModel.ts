import type { components } from '../generated/openapi.d.ts'
import type { ListeningContent, ListeningQuestionType, Question } from '../generated/schema.ts'
import type { AnswerValue } from './types.ts'

type ListeningPart = components['schemas']['ListeningPart']
type ListeningQuestionGroup = components['schemas']['ListeningQuestionGroup']

export type FlatQuestion = {
  partNumber: number
  group: ListeningQuestionGroup
  question: Question
}

const COMPLETION_TYPES = new Set<ListeningQuestionType>([
  'form_note_table_flowchart_completion',
  'sentence_completion',
  'short_answer',
])

export function flattenQuestions(listening: ListeningContent): FlatQuestion[] {
  const items: FlatQuestion[] = []
  for (const part of listening.parts) {
    for (const group of part.question_groups) {
      for (const question of group.questions) {
        items.push({
          partNumber: part.part_number,
          group,
          question,
        })
      }
    }
  }
  return items.sort((left, right) => left.question.number - right.question.number)
}

export function partForQuestion(
  listening: ListeningContent,
  questionNumber: number,
): ListeningPart {
  const match = flattenQuestions(listening).find(
    (item) => item.question.number === questionNumber,
  )
  const partNumber = match?.partNumber ?? listening.parts[0]?.part_number ?? 1
  return (
    listening.parts.find((part) => part.part_number === partNumber) ?? listening.parts[0]
  )
}

export function isCompletionQuestionType(type: ListeningQuestionType): boolean {
  return COMPLETION_TYPES.has(type)
}

export function matchingChoiceValue(option: string): string {
  const trimmed = option.trim()
  const letter = /^([A-Za-z])(?=$|[\s.):])/.exec(trimmed)
  if (letter) {
    return letter[1].toUpperCase()
  }
  return trimmed
}

export function matchingOptions(
  group: ListeningQuestionGroup,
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

export function mapAltText(imageUrl: string | null | undefined): string {
  if (!imageUrl) {
    return 'Map'
  }
  const fileName = imageUrl.split('/').pop()?.replace(/\.[^.]+$/, '') ?? 'map'
  return `${fileName.replace(/[-_]+/g, ' ')} map`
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
