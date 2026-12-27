import type { AnswerMap } from './types.ts'
import { isAnswered } from './readingModel.ts'

type QuestionNavigatorProps = {
  questionNumbers: number[]
  currentQuestion: number
  answers: AnswerMap
  onSelect: (questionNumber: number) => void
}

export function QuestionNavigator({
  questionNumbers,
  currentQuestion,
  answers,
  onSelect,
}: QuestionNavigatorProps) {
  return (
    <nav
      aria-label="Question navigator"
      className="border-t border-white/70 bg-white/75 px-4 py-3 backdrop-blur-xl"
    >
      <ol className="flex flex-wrap gap-2">
        {questionNumbers.map((number) => {
          const current = number === currentQuestion
          const answered = isAnswered(answers[String(number)])
          return (
            <li key={number}>
              <button
                aria-current={current ? 'true' : undefined}
                aria-label={`Question ${number}`}
                className={`h-9 min-w-9 rounded-full px-3 text-sm font-medium transition ${
                  current
                    ? 'bg-neutral-900 text-white'
                    : answered
                      ? 'border border-neutral-300 bg-white text-neutral-900'
                      : 'border border-white/80 bg-white/70 text-neutral-600'
                }`}
                onClick={() => onSelect(number)}
                type="button"
              >
                {number}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
