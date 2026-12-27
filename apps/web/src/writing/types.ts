export type WritingTaskId = 'task1' | 'task2'

export type WritingAnswers = {
  task1: string
  task2: string
}

export type WritingDraft = WritingAnswers & {
  currentTask: WritingTaskId
  updatedAt: string
}

export type WritingSubmitResult = {
  status: string
}

export const AUTOSAVE_DELAY_MS = 800
export const TASK1_MIN_WORDS = 150
export const TASK2_MIN_WORDS = 250
