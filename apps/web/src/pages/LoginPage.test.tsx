import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getAccessToken } from '../auth/session.ts'
import { LoginPage } from './LoginPage.tsx'

const GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com'

type AuthConfig = {
  google_enabled: boolean
  google_client_id: string | null
  password_enabled: boolean
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<p>Home dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

function mockGoogleButton() {
  const initialize = vi.fn()
  const renderButton = vi.fn((parent: HTMLElement) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = 'Sign in with Google'
    parent.appendChild(button)
  })
  window.google = {
    accounts: {
      id: {
        initialize,
        renderButton,
      },
    },
  }
  return { initialize, renderButton }
}

describe('LoginPage', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    sessionStorage.clear()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    mockGoogleButton()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    delete window.google
    sessionStorage.clear()
  })

  function mockConfig(config: AuthConfig) {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/config')) {
        return jsonResponse(config)
      }
      throw new Error(`Unexpected fetch: ${url}`)
    })
  }

  it('loads auth config and renders Google Sign-In when enabled', async () => {
    mockConfig({
      google_enabled: true,
      google_client_id: GOOGLE_CLIENT_ID,
      password_enabled: false,
    })

    renderLogin()

    expect(await screen.findByRole('heading', { name: 'IELTS Practice Hub' })).toBeInTheDocument()
    await waitFor(() => {
      expect(window.google?.accounts.id.initialize).toHaveBeenCalledWith(
        expect.objectContaining({ client_id: GOOGLE_CLIENT_ID }),
      )
    })
    expect(window.google?.accounts.id.renderButton).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
  })

  it('stores the JWT and opens the dashboard after Google Sign-In succeeds', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/auth/config')) {
        return jsonResponse({
          google_enabled: true,
          google_client_id: GOOGLE_CLIENT_ID,
          password_enabled: false,
        })
      }
      if (url.endsWith('/auth/google')) {
        expect(init?.method).toBe('POST')
        expect(JSON.parse(String(init?.body))).toEqual({ credential: 'google-id-token' })
        return jsonResponse({
          access_token: 'google-jwt',
          token_type: 'bearer',
          expires_in: 43200,
        })
      }
      throw new Error(`Unexpected fetch: ${url}`)
    })

    renderLogin()

    await waitFor(() => {
      expect(window.google?.accounts.id.initialize).toHaveBeenCalled()
    })
    const initialize = window.google?.accounts.id.initialize as ReturnType<typeof vi.fn>
    const callback = initialize.mock.calls[0]?.[0]?.callback as (response: {
      credential: string
    }) => void
    callback({ credential: 'google-id-token' })

    expect(await screen.findByText('Home dashboard')).toBeInTheDocument()
    expect(getAccessToken()).toBe('google-jwt')
  })

  it('shows a friendly error when the Google account is not allowed', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/auth/config')) {
        return jsonResponse({
          google_enabled: true,
          google_client_id: GOOGLE_CLIENT_ID,
          password_enabled: false,
        })
      }
      if (url.endsWith('/auth/google')) {
        return jsonResponse(
          { detail: 'This Google account is not authorized to access IELTS Practice Hub.' },
          403,
        )
      }
      throw new Error(`Unexpected fetch: ${url}`)
    })

    renderLogin()

    await waitFor(() => {
      expect(window.google?.accounts.id.initialize).toHaveBeenCalled()
    })
    const initialize = window.google?.accounts.id.initialize as ReturnType<typeof vi.fn>
    const callback = initialize.mock.calls[0]?.[0]?.callback as (response: {
      credential: string
    }) => void
    callback({ credential: 'google-id-token' })

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('This Google account is not authorized to access IELTS Practice Hub.')
    expect(getAccessToken()).toBeNull()
  })

  it('hides the password form when password login is disabled', async () => {
    mockConfig({
      google_enabled: true,
      google_client_id: GOOGLE_CLIENT_ID,
      password_enabled: false,
    })

    renderLogin()

    await screen.findByRole('heading', { name: 'IELTS Practice Hub' })
    await waitFor(() => {
      expect(window.google?.accounts.id.renderButton).toHaveBeenCalled()
    })
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('keeps password login available when it is enabled', async () => {
    const user = userEvent.setup()
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url.endsWith('/auth/config')) {
        return jsonResponse({
          google_enabled: false,
          google_client_id: null,
          password_enabled: true,
        })
      }
      if (url.endsWith('/auth/login')) {
        expect(JSON.parse(String(init?.body))).toEqual({ password: 'secret' })
        return jsonResponse({
          access_token: 'password-jwt',
          token_type: 'bearer',
          expires_in: 43200,
        })
      }
      throw new Error(`Unexpected fetch: ${url}`)
    })

    renderLogin()

    const password = await screen.findByLabelText('Password')
    await user.type(password, 'secret')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByText('Home dashboard')).toBeInTheDocument()
    expect(getAccessToken()).toBe('password-jwt')
  })
})
