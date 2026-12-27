import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { components } from '../generated/openapi.d.ts'
import { coreReadingContent, publicSampleReadingContent } from './fixtures/coreReadingFixture.ts'
import { QuestionRenderer } from './QuestionRenderer.tsx'

type ReadingQuestionGroup = components['schemas']['ReadingQuestionGroup']

function groupByType(
  content: typeof coreReadingContent,
  type: ReadingQuestionGroup['type'],
): ReadingQuestionGroup {
  for (const passage of content.passages) {
    const group = passage.question_groups.find((item) => item.type === type)
    if (group) {
      return group
    }
  }
  throw new Error(`Missing group ${type}`)
}

describe('QuestionRenderer core types', () => {
  it('captures a single-answer multiple choice selection', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType(coreReadingContent, 'multiple_choice')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    await user.click(screen.getByRole('radio', { name: 'A For the last ferry' }))
    expect(onChange).toHaveBeenCalledWith('A For the last ferry')
  })

  it('captures multiple-answer multiple choice selections', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = coreReadingContent.passages[0].question_groups[1]

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={['A Ferry safety']}
      />,
    )

    await user.click(screen.getByRole('checkbox', { name: 'C Night docking' }))
    expect(onChange).toHaveBeenCalledWith(['A Ferry safety', 'C Night docking'])
  })

  it('renders True/False/Not Given from the public sample', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = publicSampleReadingContent.passages[0].question_groups[0]

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    expect(screen.getByRole('radio', { name: 'TRUE' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'FALSE' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'NOT GIVEN' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'TRUE' }))
    expect(onChange).toHaveBeenCalledWith('TRUE')
  })

  it('renders Yes/No/Not Given and captures the chosen view', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType(coreReadingContent, 'identifying_writer_views')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value={undefined}
      />,
    )

    await user.click(screen.getByRole('radio', { name: 'YES' }))
    expect(onChange).toHaveBeenCalledWith('YES')
  })

  it('captures a sentence completion answer from the public sample', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = publicSampleReadingContent.passages[2].question_groups[0]

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value=""
      />,
    )

    await user.type(screen.getByRole('textbox', { name: /question 3/i }), 'water temperature')
    expect(onChange).toHaveBeenLastCalledWith('water temperature')
  })

  it('captures summary, note, table, and flow-chart completion answers', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType(coreReadingContent, 'summary_note_table_flowchart_completion')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value=""
      />,
    )

    await user.type(screen.getByRole('textbox', { name: /question 7/i }), 'water temperature')
    expect(onChange).toHaveBeenLastCalledWith('water temperature')
  })

  it('captures a short-answer response', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const group = groupByType(coreReadingContent, 'short_answer')

    render(
      <QuestionRenderer
        group={group}
        onChange={onChange}
        question={group.questions[0]}
        value=""
      />,
    )

    await user.type(screen.getByRole('textbox', { name: /question 6/i }), 'the council')
    expect(onChange).toHaveBeenLastCalledWith('the council')
  })
})
