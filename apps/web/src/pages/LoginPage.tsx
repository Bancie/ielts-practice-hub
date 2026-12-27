import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import {
  getAuthConfig,
  login,
  loginWithGoogle,
  type AuthConfigResponse,
} from '../auth/api.ts'
import { loadGoogleIdentityScript } from '../auth/googleIdentity.ts'
import { isAuthenticated, setAccessToken } from '../auth/session.ts'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const googleButtonRef = useRef<HTMLDivElement>(null)
  const [config, setConfig] = useState<AuthConfigResponse | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [configError, setConfigError] = useState<string | null>(null)
  const [googleReady, setGoogleReady] = useState(false)
  const [googleLoadError, setGoogleLoadError] = useState<string | null>(null)

  function finishLogin(accessToken: string) {
    setAccessToken(accessToken)
    const from = (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname
    navigate(from && from !== '/login' ? from : '/', { replace: true })
  }

  useEffect(() => {
    let cancelled = false
    getAuthConfig()
      .then((next) => {
        if (!cancelled) {
          setConfig(next)
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setConfigError(
            caught instanceof Error
              ? caught.message
              : 'Unable to load sign-in options. Try again.',
          )
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!config?.google_enabled || !config.google_client_id) {
      return
    }

    let cancelled = false
    const clientId = config.google_client_id

    async function mountGoogleButton() {
      try {
        await loadGoogleIdentityScript()
        if (cancelled || !googleButtonRef.current || !window.google?.accounts.id) {
          return
        }
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            void (async () => {
              setError(null)
              setPending(true)
              try {
                const token = await loginWithGoogle(response.credential)
                setAccessToken(token.access_token)
                const from = (
                  location.state as { from?: { pathname?: string } } | null
                )?.from?.pathname
                navigate(from && from !== '/login' ? from : '/', { replace: true })
              } catch (caught) {
                setError(
                  caught instanceof Error
                    ? caught.message
                    : 'Unable to sign in with Google.',
                )
              } finally {
                setPending(false)
              }
            })()
          },
        })
        googleButtonRef.current.replaceChildren()
        const buttonWidth = Math.max(
          240,
          Math.min(320, googleButtonRef.current.clientWidth || 320),
        )
        window.google.accounts.id.renderButton(googleButtonRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'pill',
          width: buttonWidth,
        })
        if (!cancelled) {
          setGoogleReady(true)
          setGoogleLoadError(null)
        }
      } catch (caught) {
        if (!cancelled) {
          setGoogleLoadError(
            caught instanceof Error
              ? caught.message
              : 'Google Sign-In is unavailable right now.',
          )
        }
      }
    }

    void mountGoogleButton()
    return () => {
      cancelled = true
    }
  }, [config, location.state, navigate])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)
    try {
      const token = await login(password)
      finishLogin(token.access_token)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to sign in.')
    } finally {
      setPending(false)
    }
  }

  if (isAuthenticated()) {
    return <Navigate to="/" replace />
  }

  const googleEnabled = Boolean(config?.google_enabled && config.google_client_id)
  const passwordEnabled = Boolean(config?.password_enabled)
  const passwordIsSecondary = googleEnabled && passwordEnabled

  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-hidden px-6 py-16">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.95),_transparent_42%),radial-gradient(circle_at_bottom,_rgba(210,220,235,0.55),_transparent_46%)]"
      />
      <section className="relative w-full max-w-md rounded-[28px] border border-white/70 bg-white/65 p-10 shadow-[0_20px_60px_rgba(15,23,42,0.08)] backdrop-blur-2xl">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/80 bg-white/80 text-sm font-semibold tracking-tight text-neutral-800 shadow-[0_8px_24px_rgba(15,23,42,0.06)]"
          >
            IH
          </span>
          <p className="text-sm font-medium tracking-[0.18em] text-neutral-500 uppercase">
            Practice hub
          </p>
        </div>
        <h1 className="mt-5 text-4xl font-semibold tracking-tight text-neutral-900">
          IELTS Practice Hub
        </h1>
        <p className="mt-4 text-base leading-7 text-neutral-600">
          Đăng nhập để mở không gian luyện thi.
          <span className="mt-1 block text-sm text-neutral-500">
            Sign in to open your practice space.
          </span>
        </p>

        {configError ? (
          <p
            className="mt-8 rounded-2xl border border-red-200/80 bg-red-50/80 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            {configError}
          </p>
        ) : null}

        {!config && !configError ? (
          <p className="mt-8 text-sm text-neutral-500">Loading sign-in…</p>
        ) : null}

        {googleEnabled ? (
          <div className="mt-8">
            <div className="flex justify-center" ref={googleButtonRef} />
            {!googleReady && !googleLoadError ? (
              <p className="mt-3 text-center text-sm text-neutral-500">
                Preparing Google Sign-In…
              </p>
            ) : null}
            {googleLoadError ? (
              <p
                className="mt-3 rounded-2xl border border-red-200/80 bg-red-50/80 px-4 py-3 text-sm text-red-700"
                role="alert"
              >
                {googleLoadError}
              </p>
            ) : null}
          </div>
        ) : null}

        {config && !googleEnabled && !passwordEnabled ? (
          <p
            className="mt-8 rounded-2xl border border-red-200/80 bg-red-50/80 px-4 py-3 text-sm text-red-700"
            role="alert"
          >
            Sign-in is not configured yet.
          </p>
        ) : null}

        {passwordEnabled ? (
          <div className="mt-8">
            {passwordIsSecondary ? (
              <>
                <div className="mb-6 flex items-center gap-3 text-xs tracking-[0.16em] text-neutral-400 uppercase">
                  <span className="h-px flex-1 bg-neutral-200/80" />
                  or use password
                  <span className="h-px flex-1 bg-neutral-200/80" />
                </div>
                <details className="rounded-2xl border border-white/70 bg-white/50 px-4 py-3">
                  <summary className="cursor-pointer text-sm font-medium text-neutral-700">
                    Password sign-in
                  </summary>
                  <PasswordForm
                    onSubmit={onSubmit}
                    password={password}
                    pending={pending}
                    setPassword={setPassword}
                  />
                </details>
              </>
            ) : (
              <PasswordForm
                onSubmit={onSubmit}
                password={password}
                pending={pending}
                setPassword={setPassword}
              />
            )}
          </div>
        ) : null}

        {error ? (
          <p className="mt-5 text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </main>
  )
}

function PasswordForm({
  onSubmit,
  password,
  pending,
  setPassword,
}: {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  password: string
  pending: boolean
  setPassword: (value: string) => void
}) {
  return (
    <form className="mt-5 space-y-5" onSubmit={onSubmit}>
      <label className="block">
        <span className="text-sm font-medium text-neutral-700">Password</span>
        <input
          autoComplete="current-password"
          className="mt-2 w-full rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-base text-neutral-900 outline-none ring-neutral-900/10 transition focus:ring-4"
          name="password"
          onChange={(event) => setPassword(event.target.value)}
          type="password"
          value={password}
        />
      </label>
      <button
        className="w-full rounded-full bg-neutral-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-400"
        disabled={pending || password.length === 0}
        type="submit"
      >
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  )
}
