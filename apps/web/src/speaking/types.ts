export type SpeakingPart = 1 | 2 | 3

export type Part2Phase = 'ready' | 'prep' | 'speak' | 'done'

export type SpeakingRecording = {
  prompt_index?: number
  storage_key: string
  duration_sec: number
  mime_type: string
  byte_size: number
}

export type SpeakingAnswers = {
  part1: SpeakingRecording[]
  part2: {
    notes: string
    storage_key?: string
    duration_sec?: number
    mime_type?: string
    byte_size?: number
  }
  part3: SpeakingRecording[]
}

export type SpeakingDraft = {
  currentPart: SpeakingPart
  currentPrompt: number
  part2Phase: Part2Phase
  part1StartedAt: string | null
  part3StartedAt: string | null
  prepStartedAt: string | null
  speakStartedAt: string | null
  answers: SpeakingAnswers
  updatedAt: string
}

export type RecordedClip = {
  blob: Blob
  mimeType: string
  durationSec: number
}

export type UploadedRecording = {
  storage_key: string
  duration_sec: number
  mime_type: string
  byte_size: number
}

export type RecorderSession = {
  stop: () => Promise<RecordedClip>
}

export type SpeakingSavePayload = {
  answers: Record<string, unknown>
  media_refs: {
    recordings: Array<{
      part: 'part1' | 'part2' | 'part3'
      index?: number
      storage_key: string
      mime_type: string
    }>
  }
}

export type SpeakingSubmitResult = {
  status: string
}

export const AUTOSAVE_DELAY_MS = 800
