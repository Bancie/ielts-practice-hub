export type AnswerValue = string | string[]

export type AnswerMap = Record<string, AnswerValue>

export type PassageHighlight = {
  id: string
  passageNumber: number
  quote: string
}

export type PassageNote = {
  id: string
  passageNumber: number
  quote: string
  body: string
}

export type ReadingDraft = {
  answers: AnswerMap
  highlights: PassageHighlight[]
  notes: PassageNote[]
  currentQuestion: number
  updatedAt: string
}

export type SubmitResult = {
  raw_score: number | null
  band_score: number | null
}

export const HIGHLIGHTS_KEY = '_highlights'
export const NOTES_KEY = '_notes'
export const AUTOSAVE_DELAY_MS = 800
