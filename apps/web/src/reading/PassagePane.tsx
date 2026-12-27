import { useMemo, useState, type MouseEvent } from 'react'
import type { components } from '../generated/openapi.d.ts'

type ReadingPassage = components['schemas']['ReadingPassage']
import type { PassageHighlight, PassageNote } from './types.ts'

type PassagePaneProps = {
  passages: ReadingPassage[]
  passage: ReadingPassage
  highlights: PassageHighlight[]
  notes: PassageNote[]
  onSelectPassage: (passageNumber: number) => void
  onHighlight: (quote: string) => void
  onAddNote: (quote: string, body: string) => void
}

function selectedQuote(container: HTMLElement): string | null {
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null
  }
  const range = selection.getRangeAt(0)
  if (!container.contains(range.commonAncestorContainer)) {
    return null
  }
  const quote = selection.toString().replace(/\s+/g, ' ').trim()
  return quote.length > 0 ? quote : null
}

function renderPassageText(text: string, highlights: PassageHighlight[]) {
  const quotes = highlights
    .map((item) => item.quote)
    .filter((quote) => quote.length > 0)
    .sort((left, right) => right.length - left.length)

  if (quotes.length === 0) {
    return text
  }

  const pattern = new RegExp(
    `(${quotes.map((quote) => quote.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
    'g',
  )
  const parts = text.split(pattern)
  return parts.map((part, index) =>
    quotes.includes(part) ? (
      <mark className="rounded-sm bg-amber-200/80 px-0.5" key={`${part}-${index}`}>
        {part}
      </mark>
    ) : (
      <span key={`${part}-${index}`}>{part}</span>
    ),
  )
}

export function PassagePane({
  passages,
  passage,
  highlights,
  notes,
  onSelectPassage,
  onHighlight,
  onAddNote,
}: PassagePaneProps) {
  const [pendingQuote, setPendingQuote] = useState<string | null>(null)
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteBody, setNoteBody] = useState('')
  const passageHighlights = useMemo(
    () => highlights.filter((item) => item.passageNumber === passage.passage_number),
    [highlights, passage.passage_number],
  )
  const passageNotes = notes.filter((item) => item.passageNumber === passage.passage_number)

  function captureSelection(event: MouseEvent<HTMLElement>) {
    const quote = selectedQuote(event.currentTarget)
    setPendingQuote(quote)
    if (!quote) {
      setNoteOpen(false)
    }
  }

  return (
    <section className="flex min-h-0 flex-col border-r border-white/60 bg-white/45">
      <div className="flex flex-wrap gap-2 border-b border-white/60 px-5 py-3">
        {passages.map((item) => (
          <button
            className={`rounded-full px-3 py-1 text-sm ${
              item.passage_number === passage.passage_number
                ? 'bg-neutral-900 text-white'
                : 'border border-white/80 bg-white/70 text-neutral-700'
            }`}
            key={item.passage_number}
            onClick={() => onSelectPassage(item.passage_number)}
            type="button"
          >
            Passage {item.passage_number}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        <h2 className="text-2xl font-semibold tracking-tight text-neutral-900">{passage.title}</h2>
        <div
          className="mt-4 text-base leading-8 text-neutral-800"
          data-testid="passage-text"
          onMouseUp={captureSelection}
        >
          {renderPassageText(passage.text, passageHighlights)}
        </div>
        {pendingQuote ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              className="rounded-full bg-neutral-900 px-3 py-1.5 text-sm text-white"
              onClick={() => onHighlight(pendingQuote)}
              type="button"
            >
              Highlight
            </button>
            <button
              className="rounded-full border border-white/80 bg-white/80 px-3 py-1.5 text-sm text-neutral-800"
              onClick={() => setNoteOpen(true)}
              type="button"
            >
              Add note
            </button>
          </div>
        ) : null}
        {noteOpen && pendingQuote ? (
          <div className="mt-4 rounded-3xl border border-white/70 bg-white/80 p-4">
            <label className="block">
              <span className="text-sm font-medium text-neutral-700">Note</span>
              <textarea
                aria-label="Note"
                className="mt-2 min-h-24 w-full rounded-2xl border border-white/80 bg-white px-3 py-2 text-sm outline-none ring-neutral-900/10 focus:ring-4"
                onChange={(event) => setNoteBody(event.target.value)}
                value={noteBody}
              />
            </label>
            <button
              className="mt-3 rounded-full bg-neutral-900 px-3 py-1.5 text-sm text-white"
              onClick={() => {
                if (!noteBody.trim()) {
                  return
                }
                onAddNote(pendingQuote, noteBody.trim())
                setNoteBody('')
                setNoteOpen(false)
              }}
              type="button"
            >
              Save note
            </button>
          </div>
        ) : null}
        {passageNotes.length > 0 ? (
          <ul className="mt-6 space-y-3">
            {passageNotes.map((note) => (
              <li
                className="rounded-2xl border border-white/70 bg-white/75 px-4 py-3"
                key={note.id}
              >
                <p className="text-xs tracking-wide text-neutral-500 uppercase">{note.quote}</p>
                <p className="mt-1 text-sm leading-6 text-neutral-800">{note.body}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  )
}
