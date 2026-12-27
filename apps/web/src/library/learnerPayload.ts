type JsonRecord = Record<string, unknown>

function stripGroups(groups: unknown): void {
  if (!Array.isArray(groups)) {
    return
  }
  for (const group of groups) {
    if (!group || typeof group !== 'object') {
      continue
    }
    const questions = (group as JsonRecord).questions
    if (!Array.isArray(questions)) {
      continue
    }
    for (const question of questions) {
      if (!question || typeof question !== 'object') {
        continue
      }
      const item = question as JsonRecord
      delete item.answer_key
      item.accepted_variants = []
    }
  }
}

export function learnerPayload(payload: JsonRecord): JsonRecord {
  const cleaned = structuredClone(payload)
  const reading = cleaned.reading
  if (reading && typeof reading === 'object') {
    const passages = (reading as JsonRecord).passages
    if (Array.isArray(passages)) {
      for (const passage of passages) {
        if (passage && typeof passage === 'object') {
          stripGroups((passage as JsonRecord).question_groups)
        }
      }
    }
  }
  const listening = cleaned.listening
  if (listening && typeof listening === 'object') {
    const parts = (listening as JsonRecord).parts
    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (part && typeof part === 'object') {
          stripGroups((part as JsonRecord).question_groups)
        }
      }
    }
  }
  return cleaned
}
