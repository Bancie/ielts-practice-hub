import type { ReadingContent } from '../../generated/schema.ts'

export const MATCHING_READING_ATTEMPT_ID = '22222222-2222-4222-8222-222222222222'

export const matchingDiagramReadingContent: ReadingContent = {
  passages: [
    {
      passage_number: 1,
      title: 'Harbour lights',
      text: 'The harbour lights stayed on after midnight so the last ferry could dock safely. Crew members checked the lamps every hour. Paragraph B explains why the night watch kept a spare lamp.',
      question_groups: [
        {
          type: 'matching_headings',
          instruction: 'Choose the correct heading for each paragraph from the list of headings.',
          word_limit: null,
          image_url: null,
          questions: [
            {
              number: 1,
              prompt: 'Paragraph A',
              options: ['i Night watch', 'ii Ferry safety', 'iii Spare lamps'],
              accepted_variants: [],
            },
            {
              number: 2,
              prompt: 'Paragraph B',
              options: ['i Night watch', 'ii Ferry safety', 'iii Spare lamps'],
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'matching_information',
          instruction:
            'Which paragraph contains the following information? You may use any letter more than once.',
          word_limit: null,
          image_url: null,
          questions: [
            {
              number: 3,
              prompt: 'A reason the lamps were checked every hour.',
              options: ['A', 'B', 'C'],
              accepted_variants: [],
            },
          ],
        },
      ],
    },
    {
      passage_number: 2,
      title: 'Library hours',
      text: 'The city library now opens on Sunday mornings. Students asked for quiet study rooms, and the council agreed to a trial season. The librarian kept a weekend log.',
      question_groups: [
        {
          type: 'matching_features',
          instruction: 'Match each statement with the correct person, A-C.',
          word_limit: null,
          image_url: null,
          questions: [
            {
              number: 4,
              prompt: 'Agreed to a trial season.',
              options: ['A Students', 'B The council', 'C The librarian'],
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'matching_sentence_endings',
          instruction: 'Complete each sentence with the correct ending, A-C.',
          word_limit: null,
          image_url: null,
          questions: [
            {
              number: 5,
              prompt: 'Students asked for',
              options: [
                'A a weekend log.',
                'B quiet study rooms.',
                'C a longer holiday.',
              ],
              accepted_variants: [],
            },
          ],
        },
      ],
    },
    {
      passage_number: 3,
      title: 'Reef notes',
      text: 'Divers recorded water temperature at each reef site before counting fish. A sensor above the station logged the current, and a marker buoy showed the survey line.',
      question_groups: [
        {
          type: 'diagram_label_completion',
          instruction: 'Label the diagram. Write NO MORE THAN TWO WORDS.',
          word_limit: 2,
          image_url: '/sample-diagrams/reef-station.svg',
          questions: [
            {
              number: 6,
              prompt: 'The ______ above the station.',
              options: null,
              accepted_variants: [],
            },
            {
              number: 7,
              prompt: 'The marker ______ on the survey line.',
              options: null,
              accepted_variants: [],
            },
          ],
        },
      ],
    },
  ],
}
