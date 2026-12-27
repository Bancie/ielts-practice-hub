import { Link, useNavigate } from 'react-router'
import { clearAccessToken } from '../auth/session.ts'

const skills = ['Listening', 'Reading', 'Writing', 'Speaking'] as const

export function HomePage() {
  const navigate = useNavigate()

  function signOut() {
    clearAccessToken()
    navigate('/login', { replace: true })
  }

  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-hidden px-6 py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.95),_transparent_42%),radial-gradient(circle_at_bottom,_rgba(210,220,235,0.55),_transparent_46%)]"
      />
      <section className="relative w-full max-w-xl rounded-[28px] border border-white/70 bg-white/65 p-10 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl">
        <div className="flex items-start justify-between gap-4">
          <p className="text-sm font-medium tracking-[0.18em] text-neutral-500 uppercase">
            Practice hub
          </p>
          <button
            className="rounded-full border border-white/80 bg-white/70 px-3 py-1 text-sm text-neutral-700 transition hover:bg-white"
            onClick={signOut}
            type="button"
          >
            Sign out
          </button>
        </div>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-900">
          IELTS Practice Hub
        </h1>
        <p className="mt-4 max-w-md text-base leading-7 text-neutral-600">
          A calm, computer-based space for Listening, Reading, Writing, and
          Speaking practice.
        </p>
        <p className="mt-6 flex flex-wrap gap-4">
          <Link className="text-sm text-neutral-500 hover:text-neutral-800" to="/results">
            View results
          </Link>
          <Link className="text-sm text-neutral-500 hover:text-neutral-800" to="/progress">
            Progress
          </Link>
          <Link className="text-sm text-neutral-500 hover:text-neutral-800" to="/library">
            Import tests
          </Link>
        </p>
        <ul className="mt-8 flex flex-wrap gap-2">
          {skills.map((skill) => (
            <li key={skill}>
              <Link
                className="inline-flex rounded-full border border-white/80 bg-white/70 px-3 py-1 text-sm text-neutral-700 transition hover:bg-white"
                to={
                  skill === 'Listening'
                    ? '/listening'
                    : skill === 'Reading'
                      ? '/reading'
                      : skill === 'Writing'
                        ? '/writing'
                        : '/speaking'
                }
              >
                {skill}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
