import type { ReadingContent, TestDocument } from '../../generated/schema.ts'

export const CORE_READING_ATTEMPT_ID = '11111111-1111-4111-8111-111111111111'

export const coreReadingContent: ReadingContent = {
  passages: [
    {
      passage_number: 1,
      title: 'Harbour lights',
      text: 'The harbour lights stayed on after midnight so the last ferry could dock safely. Crew members checked the lamps every hour.',
      question_groups: [
        {
          type: 'multiple_choice',
          instruction: 'Choose the correct letter, A, B, or C.',
          word_limit: null,
          questions: [
            {
              number: 1,
              prompt: 'Why did the harbour lights stay on?',
              options: ['A For the last ferry', 'B For a festival', 'C For repairs'],
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'multiple_choice',
          instruction: 'Choose TWO letters, A-E.',
          word_limit: null,
          questions: [
            {
              number: 2,
              prompt: 'Which TWO reasons are given for keeping the lights on?',
              options: [
                'A Ferry safety',
                'B Tourism',
                'C Night docking',
                'D Fuel sales',
                'E Noise control',
              ],
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'identifying_information',
          instruction:
            'Do the following statements agree with the information in the passage? Write TRUE, FALSE, or NOT GIVEN.',
          word_limit: null,
          questions: [
            {
              number: 3,
              prompt: 'The last ferry docked after midnight.',
              options: ['TRUE', 'FALSE', 'NOT GIVEN'],
              accepted_variants: [],
            },
          ],
        },
      ],
    },
    {
      passage_number: 2,
      title: 'Library hours',
      text: 'The city library now opens on Sunday mornings. Students asked for quiet study rooms, and the council agreed to a trial season.',
      question_groups: [
        {
          type: 'identifying_writer_views',
          instruction:
            'Do the following statements agree with the views of the writer? Write YES, NO, or NOT GIVEN.',
          word_limit: null,
          questions: [
            {
              number: 4,
              prompt: 'Sunday opening is a useful change for students.',
              options: ['YES', 'NO', 'NOT GIVEN'],
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'sentence_completion',
          instruction: 'Complete the sentence. Write NO MORE THAN TWO WORDS.',
          word_limit: 2,
          questions: [
            {
              number: 5,
              prompt: 'Students asked for quiet ______.',
              options: null,
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'short_answer',
          instruction: 'Answer the question. Write NO MORE THAN THREE WORDS.',
          word_limit: 3,
          questions: [
            {
              number: 6,
              prompt: 'Who agreed to the trial season?',
              options: null,
              accepted_variants: [],
            },
          ],
        },
      ],
    },
    {
      passage_number: 3,
      title: 'Reef notes',
      text: 'Divers recorded water temperature at each reef site before counting fish. The survey compared healthy and damaged coral.',
      question_groups: [
        {
          type: 'summary_note_table_flowchart_completion',
          instruction: 'Complete the notes. Write NO MORE THAN TWO WORDS.',
          word_limit: 2,
          questions: [
            {
              number: 7,
              prompt: 'Divers first recorded the ______ of each site.',
              options: null,
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'matching_headings',
          instruction: 'Choose the correct heading for the paragraph.',
          word_limit: null,
          questions: [
            {
              number: 8,
              prompt: 'Paragraph A',
              options: ['i Night work', 'ii Reef survey', 'iii Library trial'],
              accepted_variants: [],
            },
          ],
        },
      ],
    },
  ],
}

export const coreReadingDocument: TestDocument = {
  schema_version: 'v1',
  meta: {
    id: 'synthetic-core-reading-001',
    skill: 'reading',
    source: 'synthetic',
    title: 'Synthetic core reading fixture',
    duration_sec: 120,
    mode: 'academic',
  },
  reading: coreReadingContent,
}

export const publicSampleReadingContent: ReadingContent = {
  passages: [
    {
      passage_number: 1,
      title: 'Urban gardens',
      text: 'A community garden opened beside the public library. Volunteers planted vegetables in spring and shared the harvest with nearby residents.',
      question_groups: [
        {
          type: 'identifying_information',
          instruction: 'Do the following statements agree with the information in the text?',
          word_limit: null,
          questions: [
            {
              number: 1,
              prompt: 'The garden opened in spring.',
              options: ['TRUE', 'FALSE', 'NOT GIVEN'],
              accepted_variants: [],
            },
          ],
        },
      ],
    },
    {
      passage_number: 2,
      title: 'Night trains',
      text: 'Overnight rail routes returned after a long pause. Passengers used the night trains to avoid daytime traffic and hotel costs.',
      question_groups: [
        {
          type: 'matching_headings',
          instruction: 'Choose the correct heading for the paragraph.',
          word_limit: null,
          questions: [
            {
              number: 2,
              prompt: 'Paragraph A',
              options: ['i A slow revival', 'ii Ticket prices', 'iii Night routes'],
              accepted_variants: [],
            },
          ],
        },
      ],
    },
    {
      passage_number: 3,
      title: 'Coral surveys',
      text: 'Divers recorded water temperature at each reef site before counting fish. The survey helped researchers compare healthy and damaged coral.',
      question_groups: [
        {
          type: 'sentence_completion',
          instruction: 'Complete the sentence. Write NO MORE THAN TWO WORDS.',
          word_limit: 2,
          questions: [
            {
              number: 3,
              prompt: 'Divers recorded the ______ of each site.',
              options: null,
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'matching_information',
          instruction: 'Which paragraph contains the following information?',
          word_limit: null,
          questions: [
            {
              number: 4,
              prompt: 'A measurement taken before fish were counted.',
              options: ['A', 'B', 'C'],
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'matching_features',
          instruction: 'Match each statement with the correct person, A-C.',
          word_limit: null,
          questions: [
            {
              number: 5,
              prompt: 'Counted fish at each reef site.',
              options: ['A Divers', 'B Librarians', 'C Drivers'],
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'matching_sentence_endings',
          instruction: 'Complete each sentence with the correct ending, A-C.',
          word_limit: null,
          questions: [
            {
              number: 6,
              prompt: 'The survey helped researchers',
              options: [
                'A compare healthy and damaged coral.',
                'B open a night train route.',
                'C plant vegetables in spring.',
              ],
              accepted_variants: [],
            },
          ],
        },
        {
          type: 'diagram_label_completion',
          instruction: 'Label the diagram. Write NO MORE THAN TWO WORDS.',
          word_limit: 2,
          image_url: '/sample-diagrams/reef-station.svg',
          questions: [
            {
              number: 7,
              prompt: 'The ______ above the station.',
              options: null,
              accepted_variants: [],
            },
            {
              number: 8,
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
