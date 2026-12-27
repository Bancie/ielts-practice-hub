import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { components } from '../generated/openapi.d.ts'
import { matchingDiagramReadingContent } from './fixtures/matchingDiagramFixture.ts'
import { QuestionRenderer } from './QuestionRenderer.tsx'

type ReadingQuestionGroup = components['schemas']['ReadingQuestionGroup']

function groupByType(type: ReadingQuestionGroup['type']): ReadingQuestionGroup {
  for (const passage of matchingDiagramReadingContent.passages) {
    const group = passage.question_groups.find((item) => item.type === type)
    if (group) {
      return group
    }
  }
  throw new Error(`Missing group ${type}`)
}

describe('QuestionRenderer matching and diagram types', () => {
  it('saves a matching headings choice as the heading numeral', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('matching_headings')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    expect(screen.getByText('List of Headings')).toBeInTheDocument()
    expect(screen.getByText('Paragraph A')).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: /question 1/i }), 'ii')
    expect(onChange).toHaveBeenCalledWith('ii')
  })

  it('saves a matching information paragraph letter', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('matching_information')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'B' }))
    expect(onChange).toHaveBeenCalledWith('B')
  })

  it('saves a matching features choice', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('matching_features')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    await user.selectOptions(screen.getByRole('combobox', { name: /question 4/i }), 'B')
    expect(onChange).toHaveBeenCalledWith('B')
  })

  it('saves a matching sentence ending choice', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('matching_sentence_endings')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'B quiet study rooms.' }))
    expect(onChange).toHaveBeenCalledWith('B')
  })

  it('renders a diagram image and saves a labeled gap', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType('diagram_label_completion')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value=""
      />,
    )

    expect(screen.getByRole('img', { name: /reef station diagram/i })).toHaveAttribute(
      'src',
      '/sample-diagrams/reef-station.svg',
    )
    await user.type(screen.getByRole('textbox', { name: /question 6/i }), 'sensor')
    expect(onChange).toHaveBeenLastCalledWith('sensor')
  })

  it('restores a previously saved matching answer', () => {
    const group = groupByType('matching_headings')

    render(
      <QuestionRenderer
        group={group}
        onChange={vi.fn()}
        question={group.questions[0]}
        value="ii"
      />,
    )

    expect(screen.getByRole('combobox', { name: /question 1/i })).toHaveValue('ii')
  })
})
