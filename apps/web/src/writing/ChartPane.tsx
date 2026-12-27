import { useState } from 'react'
import type { components } from '../generated/openapi.d.ts'

type WritingTask1 = components['schemas']['WritingTask1']
type WritingTask2 = components['schemas']['WritingTask2']

function formatLabel(value: string): string {
  return value.replaceAll('_', ' ')
}

export function Task1PromptPane({ task }: { task: WritingTask1 }) {
  const [imageFailed, setImageFailed] = useState(false)

  return (
    <section className="min-h-0 overflow-y-auto border-b border-white/70 px-5 py-5 md:border-r md:border-b-0">
      <p className="text-xs font-medium tracking-[0.18em] text-neutral-500 uppercase">
        Task 1 · {formatLabel(task.chart_type)}
      </p>
      <p className="mt-3 text-base leading-7 text-neutral-800">{task.prompt}</p>
      <p className="mt-3 text-sm text-neutral-500">Write at least {task.min_words} words.</p>
      {task.image_url && !imageFailed ? (
        <figure className="mt-5 overflow-hidden rounded-3xl border border-white/70 bg-white/70 p-4">
          <img
            alt="Task 1 chart"
            className="h-auto w-full rounded-2xl bg-white"
            onError={() => setImageFailed(true)}
            src={task.image_url}
          />
        </figure>
      ) : (
        <p className="mt-5 rounded-3xl border border-white/70 bg-white/70 p-5 text-sm text-neutral-600">
          Chart image is unavailable.
        </p>
      )}
    </section>
  )
}

export function Task2PromptPane({ task }: { task: WritingTask2 }) {
  return (
    <section className="min-h-0 overflow-y-auto border-b border-white/70 px-5 py-5 md:border-r md:border-b-0">
      <p className="text-xs font-medium tracking-[0.18em] text-neutral-500 uppercase">
        Task 2 · {formatLabel(task.essay_type)}
      </p>
      <p className="mt-3 text-base leading-7 text-neutral-800">{task.prompt}</p>
      <p className="mt-3 text-sm text-neutral-500">Write at least {task.min_words} words.</p>
    </section>
  )
}
