import type {
  CriterionFeedback,
  MistakeItem,
  ReviewFeedback,
  ReviewRecord,
  WritingTaskReview,
} from '../generated/schema.ts'

export type CriterionKey =
  | 'task_achievement'
  | 'task_response'
  | 'coherence_and_cohesion'
  | 'lexical_resource'
  | 'grammatical_range_and_accuracy'

export const TASK1_CRITERIA: { key: CriterionKey; label: string }[] = [
  { key: 'task_achievement', label: 'Task Achievement' },
  { key: 'coherence_and_cohesion', label: 'Coherence and Cohesion' },
  { key: 'lexical_resource', label: 'Lexical Resource' },
  { key: 'grammatical_range_and_accuracy', label: 'Grammatical Range and Accuracy' },
]

export const TASK2_CRITERIA: { key: CriterionKey; label: string }[] = [
  { key: 'task_response', label: 'Task Response' },
  { key: 'coherence_and_cohesion', label: 'Coherence and Cohesion' },
  { key: 'lexical_resource', label: 'Lexical Resource' },
  { key: 'grammatical_range_and_accuracy', label: 'Grammatical Range and Accuracy' },
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asCriterion(value: unknown): CriterionFeedback | null {
  if (!isRecord(value) || typeof value.comment !== 'string') {
    return null
  }
  return {
    band: typeof value.band === 'number' ? value.band : null,
    comment: value.comment,
  }
}

function asMistake(value: unknown): MistakeItem | null {
  if (!isRecord(value) || typeof value.reason !== 'string') {
    return null
  }
  const questionNumber = value.question_number
  if (typeof questionNumber !== 'number' && typeof questionNumber !== 'string') {
    return null
  }
  return {
    question_number: questionNumber,
    given: value.given,
    expected: value.expected,
    reason: value.reason,
    question_type: typeof value.question_type === 'string' ? value.question_type : null,
  }
}

function asWritingTask(value: unknown): WritingTaskReview | null {
  if (!isRecord(value)) {
    return null
  }
  const coherence = asCriterion(value.coherence_and_cohesion)
  const lexical = asCriterion(value.lexical_resource)
  const grammar = asCriterion(value.grammatical_range_and_accuracy)
  if (!coherence || !lexical || !grammar) {
    return null
  }
  return {
    band: typeof value.band === 'number' ? value.band : null,
    task_achievement: asCriterion(value.task_achievement),
    task_response: asCriterion(value.task_response),
    coherence_and_cohesion: coherence,
    lexical_resource: lexical,
    grammatical_range_and_accuracy: grammar,
  }
}

export function parseReviewFeedback(review: ReviewRecord | null): ReviewFeedback {
  if (!review) {
    return { mistakes: [] }
  }
  const raw = review.feedback
  const mistakes = Array.isArray(raw.mistakes)
    ? raw.mistakes.map(asMistake).filter((item): item is MistakeItem => item !== null)
    : []
  const writingRaw = isRecord(raw.writing) ? raw.writing : null
  return {
    mistakes,
    writing: writingRaw
      ? {
          task1: asWritingTask(writingRaw.task1),
          task2: asWritingTask(writingRaw.task2),
        }
      : null,
  }
}

export function formatBand(value: number | null | undefined): string | null {
  if (value == null) {
    return null
  }
  return value.toFixed(1)
}

export function formatAnswer(value: unknown): string {
  if (value == null || value === '') {
    return 'No answer'
  }
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).join(', ')
  }
  return String(value)
}
