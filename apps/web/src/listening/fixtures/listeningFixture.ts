import type { ListeningContent } from '../../generated/schema.ts'

export const LISTENING_ATTEMPT_ID = '33333333-3333-4333-8333-333333333333'

export const listeningExamContent: ListeningContent = {
  parts: [
    {
      part_number: 1,
      audio: {
        url: '/sample-audio/listening-part-1.mp3',
        duration_sec: 25,
        mime_type: 'audio/mpeg',
      },
      question_groups: [
        {
          type: 'form_note_table_flowchart_completion',
          instruction: 'Complete the form. Write ONE WORD ONLY.',
          word_limit: 1,
          questions: [
            {
              number: 1,
              prompt: 'Family name',
              options: null,
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'short_answer',
          instruction: 'Answer the question. Write NO MORE THAN TWO WORDS.',
          word_limit: 2,
          questions: [
            {
              number: 2,
              prompt: "What is the guide's name?",
              options: null,
              accepted_variants: [],
            },
          ],
        },
      ],
    },
    {
      part_number: 2,
      audio: {
        url: '/sample-audio/listening-part-2.mp3',
        duration_sec: 23,
        mime_type: 'audio/mpeg',
      },
      question_groups: [
        {
          type: 'plan_map_diagram_labelling',
          instruction: 'Label the harbour plan. Write the correct letter, A-H.',
          word_limit: null,
          image_url: '/sample-maps/harbour-plan.svg',
          questions: [
            {
              number: 3,
              prompt: 'Ticket office',
              options: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'multiple_choice',
          instruction: 'Choose the correct letter, A, B or C.',
          word_limit: null,
          questions: [
            {
              number: 4,
              prompt: 'The harbour walk starts at',
              options: ['A the museum', 'B the pier', 'C the station'],
              accepted_variants: [],
            },
          ],
        },
      ],
    },
    {
      part_number: 3,
      audio: {
        url: '/sample-audio/listening-part-3.mp3',
        duration_sec: 26,
        mime_type: 'audio/mpeg',
      },
      question_groups: [
        {
          type: 'matching',
          instruction: 'Match each student with the correct project focus.',
          word_limit: null,
          questions: [
            {
              number: 5,
              prompt: 'Lena',
              options: ['A tides', 'B water quality', 'C tourism'],
              accepted_variants: [],
            },
          ],
        },
      ],
    },
    {
      part_number: 4,
      audio: {
        url: '/sample-audio/listening-part-4.mp3',
        duration_sec: 28,
        mime_type: 'audio/mpeg',
      },
      question_groups: [
        {
          type: 'sentence_completion',
          instruction: 'Complete the sentence. Write NO MORE THAN TWO WORDS.',
          word_limit: 2,
          questions: [
            {
              number: 6,
              prompt: 'The lecture is about coastal ______.',
              options: null,
              accepted_variants: [],
            },
          ],
        },
      ],
    },
  ],
}
