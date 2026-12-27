import type { WritingContent } from '../../generated/schema.ts'

export const WRITING_ATTEMPT_ID = '22222222-2222-4222-8222-222222222222'

export const syntheticWritingContent: WritingContent = {
  task1: {
    chart_type: 'bar_chart',
    image_url: '/sample-charts/library-visits.svg',
    prompt:
      'The chart shows synthetic library visits in three towns. Summarise the information by selecting and reporting the main features, and make comparisons where relevant.',
    min_words: 150,
  },
  task2: {
    essay_type: 'opinion',
    prompt:
      'Some people prefer to study alone. To what extent do you agree or disagree?',
    min_words: 250,
  },
}
