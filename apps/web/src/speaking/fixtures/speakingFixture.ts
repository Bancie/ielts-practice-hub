import type { SpeakingContent } from '../../generated/schema.ts'

export const SPEAKING_ATTEMPT_ID = '44444444-4444-4444-8444-444444444444'

export const speakingExamContent: SpeakingContent = {
  part1_prompts: [
    'Do you prefer mornings or evenings?',
    'What kind of music do you listen to?',
  ],
  part2: {
    topic: 'Describe a useful website you use.',
    bullets: ['what the website is', 'how often you use it', 'why it is useful'],
    prep_sec: 60,
    speak_sec: 120,
  },
  part3_discussion: [
    'How has the internet changed the way people learn?',
    'Should schools limit screen time?',
  ],
}
