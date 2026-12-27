import { Link } from 'react-router'
import type { AttemptRecord, ReviewRecord, WritingTaskReview } from '../generated/schema.ts'
import {
  TASK1_CRITERIA,
  TASK2_CRITERIA,
  formatAnswer,
  formatBand,
  parseReviewFeedback,
  type CriterionKey,
} from './feedback.ts'

type ResultsViewProps = {
  attempt: AttemptRecord
  review: ReviewRecord | null
}

function criterionValue(task: WritingTaskReview, key: CriterionKey) {
  return task[key] ?? null
}

function WritingTaskFeedback({
  title,
  task,
  criteria,
}: {
  title: string
  task: WritingTaskReview
  criteria: { key: CriterionKey; label: string }[]
}) {
  return (
    <section className="rounded-3xl border border-white/70 bg-white/75 p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold text-neutral-900">{title}</h2>
        {task.band != null ? (
          <p className="text-sm text-neutral-500">Band {formatBand(task.band)}</p>
        ) : null}
      </div>
      <dl className="mt-5 space-y-4">
        {criteria.map(({ key, label }) => {
          const criterion = criterionValue(task, key)
          if (!criterion) {
            return null
          }
          return (
            <div key={key}>
              <dt className="text-sm font-medium text-neutral-800">
                {label}
                {criterion.band != null ? ` · ${formatBand(criterion.band)}` : ''}
              </dt>
              <dd className="mt-1 text-sm leading-6 text-neutral-600">{criterion.comment}</dd>
            </div>
          )
        })}
      </dl>
    </section>
  )
}

export function ResultsView({ attempt, review }: ResultsViewProps) {
  const feedback = parseReviewFeedback(review)
  const mistakes = feedback.mistakes ?? []
  const rawScore = review?.raw_score ?? attempt.raw_score
  const bandScore = review?.band_score ?? attempt.band_score
  const waiting = review == null && attempt.status === 'submitted'
  const skillLabel =
    attempt.skill === 'writing'
      ? 'Writing'
      : attempt.skill === 'listening'
        ? 'Listening'
        : attempt.skill === 'speaking'
          ? 'Speaking'
          : 'Reading'
  const backTo =
    attempt.skill === 'writing'
      ? '/writing'
      : attempt.skill === 'listening'
        ? '/listening'
        : attempt.skill === 'speaking'
          ? '/speaking'
          : '/reading'
  const botReviewed = attempt.skill === 'writing' || attempt.skill === 'speaking'
  const recommendations = review?.weakness_links ?? []

  return (
    <main className="relative min-h-svh overflow-hidden px-6 py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.95),_transparent_42%),radial-gradient(circle_at_bottom,_rgba(210,220,235,0.55),_transparent_46%)]"
      />
      <div className="relative mx-auto flex w-full max-w-3xl flex-col gap-5">
        <section className="rounded-[28px] border border-white/70 bg-white/65 p-10 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl">
          <p className="text-sm font-medium tracking-[0.18em] text-neutral-500 uppercase">
            {skillLabel} result
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-900">
            {attempt.test?.title ?? `${skillLabel} test`}
          </h1>
          {waiting ? (
            <p className="mt-6 text-base leading-7 text-neutral-600">Waiting for review</p>
          ) : (
            <div className="mt-6">
              {botReviewed ? (
                bandScore != null ? (
                  <p className="text-2xl font-semibold text-neutral-900">
                    Estimated band {formatBand(bandScore)}
                  </p>
                ) : (
                  <p className="text-base text-neutral-600">Band pending</p>
                )
              ) : (
                <>
                  <p className="text-2xl font-semibold text-neutral-900">
                    Raw score {rawScore ?? 0} / 40
                  </p>
                  {bandScore != null ? (
                    <p className="mt-2 text-base text-neutral-600">Band {formatBand(bandScore)}</p>
                  ) : null}
                </>
              )}
            </div>
          )}
          {review?.summary ? (
            <p className="mt-4 max-w-2xl text-base leading-7 text-neutral-600">{review.summary}</p>
          ) : null}
          {!review && attempt.status === 'reviewed' ? (
            <p className="mt-4 text-sm leading-6 text-neutral-500">
              Detailed mistakes and book recommendations appear after the bot review is saved.
            </p>
          ) : null}
        </section>

        {mistakes.length > 0 ? (
          <section className="rounded-[28px] border border-white/70 bg-white/65 p-8 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl">
            <h2 className="text-lg font-semibold text-neutral-900">Mistakes</h2>
            <ul className="mt-5 space-y-4">
              {mistakes.map((mistake) => (
                <li
                  className="rounded-3xl border border-white/70 bg-white/75 px-5 py-4"
                  key={`${mistake.question_number}-${mistake.reason}`}
                >
                  <p className="font-medium text-neutral-900">Question {mistake.question_number}</p>
                  <p className="mt-2 text-sm text-neutral-600">
                    Your answer: {formatAnswer(mistake.given)}
                  </p>
                  <p className="mt-1 text-sm text-neutral-600">
                    Expected: {formatAnswer(mistake.expected)}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-neutral-700">{mistake.reason}</p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {feedback.writing?.task1 ? (
          <WritingTaskFeedback
            criteria={TASK1_CRITERIA}
            task={feedback.writing.task1}
            title="Task 1"
          />
        ) : null}
        {feedback.writing?.task2 ? (
          <WritingTaskFeedback
            criteria={TASK2_CRITERIA}
            task={feedback.writing.task2}
            title="Task 2"
          />
        ) : null}

        {recommendations.length > 0 ? (
          <section className="rounded-[28px] border border-white/70 bg-white/65 p-8 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl">
            <h2 className="text-lg font-semibold text-neutral-900">Recommended review</h2>
            <ul className="mt-5 space-y-3">
              {recommendations.map((link) => (
                <li
                  className="rounded-3xl border border-white/70 bg-white/75 px-5 py-4"
                  key={link.id}
                >
                  <p className="font-medium text-neutral-900">{link.book}</p>
                  <p className="mt-1 text-sm text-neutral-600">{link.unit}</p>
                  {link.note ? (
                    <p className="mt-2 text-sm leading-6 text-neutral-600">{link.note}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="flex flex-wrap gap-4 px-2">
          <Link className="text-sm text-neutral-500 hover:text-neutral-800" to="/results">
            All results
          </Link>
          <Link className="text-sm text-neutral-500 hover:text-neutral-800" to={backTo}>
            Back to {skillLabel}
          </Link>
        </div>
      </div>
    </main>
  )
}
