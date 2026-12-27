export type AnswerValue = string | string[]

export type AnswerMap = Record<string, AnswerValue>

export type ListeningDraft = {
  answers: AnswerMap
  currentQuestion: number
  updatedAt: string
}

export type SubmitResult = {
  raw_score: number | null
  band_score: number | null
}

export const AUTOSAVE_DELAY_MS = 800
