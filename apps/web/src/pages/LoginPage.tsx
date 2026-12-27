import { type FormEvent, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { login } from '../auth/api.ts'
import { isAuthenticated, setAccessToken } from '../auth/session.ts'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (isAuthenticated()) {
    return <Navigate to="/" replace />
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)
    try {
      const token = await login(password)
      setAccessToken(token.access_token)
      const from = (location.state as { from?: { pathname?: string } } | null)?.from
        ?.pathname
      navigate(from && from !== '/login' ? from : '/', { replace: true })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to sign in.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-hidden px-6 py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.95),_transparent_42%),radial-gradient(circle_at_bottom,_rgba(210,220,235,0.55),_transparent_46%)]"
      />
      <section className="relative w-full max-w-md rounded-[28px] border border-white/70 bg-white/65 p-10 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl">
        <p className="text-sm font-medium tracking-[0.18em] text-neutral-500 uppercase">
          Practice hub
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-neutral-900">
          Sign in
        </h1>
        <p className="mt-4 text-base leading-7 text-neutral-600">
          Enter the account password to open your practice space.
        </p>
        <form className="mt-8 space-y-5" onSubmit={onSubmit}>
          <label className="block">
            <span className="text-sm font-medium text-neutral-700">Password</span>
            <input
              autoComplete="current-password"
              autoFocus
              className="mt-2 w-full rounded-2xl border border-white/80 bg-white/80 px-4 py-3 text-base text-neutral-900 outline-none ring-neutral-900/10 transition focus:ring-4"
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              type="password"
              value={password}
            />
          </label>
          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          <button
            className="w-full rounded-full bg-neutral-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={pending || password.length === 0}
            type="submit"
          >
            {pending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  )
}
