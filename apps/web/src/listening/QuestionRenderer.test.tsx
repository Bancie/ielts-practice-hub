import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { components } from '../generated/openapi.d.ts'
import { listeningExamContent } from './fixtures/listeningFixture.ts'
import { QuestionRenderer } from './QuestionRenderer.tsx'

type ListeningQuestionGroup = components['schemas']['ListeningQuestionGroup']

function groupByType(type: ListeningQuestionGroup['type']): ListeningQuestionGroup {
  for (const part of listeningExamContent.parts) {
    const group = part.question_groups.find((item) => item.type === type)
    if (group) {
      return group
    }
  }
  throw new Error(`Missing group ${type}`)
}

describe('Listening QuestionRenderer', () => {
  it('saves a form completion answer', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('form_note_table_flowchart_completion')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    await user.type(screen.getByRole('textbox', { name: /question 1/i }), 'Okonkwo')
    expect(onChange).toHaveBeenLastCalledWith('Okonkwo')
  })

  it('saves a short answer', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('short_answer')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    await user.type(screen.getByRole('textbox', { name: /question 2/i }), 'Chen')
    expect(onChange).toHaveBeenLastCalledWith('Chen')
  })

  it('renders the map and saves a labelling choice', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('plan_map_diagram_labelling')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    expect(screen.getByRole('img', { name: /harbour plan/i })).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: /question 3/i }), 'C')
    expect(onChange).toHaveBeenCalledWith('C')
  })

  it('saves a multiple choice selection', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('multiple_choice')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    await user.click(screen.getByRole('radio', { name: 'B the pier' }))
    expect(onChange).toHaveBeenCalledWith('B')
  })

  it('saves a matching choice', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('matching')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    await user.selectOptions(screen.getByRole('combobox', { name: /question 5/i }), 'B')
    expect(onChange).toHaveBeenCalledWith('B')
  })

  it('saves a sentence completion answer', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('sentence_completion')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    await user.type(screen.getByRole('textbox', { name: /question 6/i }), 'habitats')
    expect(onChange).toHaveBeenLastCalledWith('habitats')
  })
})
