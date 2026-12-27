import type { components } from '../generated/openapi.d.ts'
import { clearAccessToken, getAccessToken } from './session.ts'

type LoginRequest = components['schemas']['LoginRequest']
type GoogleLoginRequest = components['schemas']['GoogleLoginRequest']
type TokenResponse = components['schemas']['TokenResponse']
export type AuthConfigResponse = components['schemas']['AuthConfigResponse']

const UNAUTHORIZED_GOOGLE_ACCOUNT =
  'This Google account is not authorized to access IELTS Practice Hub.'

export function apiBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000'
}

async function readDetail(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { detail?: unknown }
    return typeof body.detail === 'string' ? body.detail : null
  } catch {
    return null
  }
}

export async function getAuthConfig(): Promise<AuthConfigResponse> {
  const response = await fetch(`${apiBaseUrl()}/auth/config`)
  if (!response.ok) {
    throw new Error('Unable to load sign-in options. Try again.')
  }
  return (await response.json()) as AuthConfigResponse
}

export async function login(password: string): Promise<TokenResponse> {
  const body: LoginRequest = { password }
  const response = await fetch(`${apiBaseUrl()}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (response.status === 401) {
    throw new Error('Incorrect password.')
  }
  if (response.status === 403 || response.status === 404) {
    throw new Error('Password login is disabled.')
  }
  if (!response.ok) {
    throw new Error('Unable to sign in. Try again.')
  }

  return (await response.json()) as TokenResponse
}

export async function loginWithGoogle(credential: string): Promise<TokenResponse> {
  const body: GoogleLoginRequest = { credential }
  let response: Response
  try {
    response = await fetch(`${apiBaseUrl()}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('Unable to reach the server. Try again.')
  }

  if (response.status === 403) {
    throw new Error((await readDetail(response)) ?? UNAUTHORIZED_GOOGLE_ACCOUNT)
  }
  if (response.status === 401) {
    throw new Error('Google Sign-In failed. Try again.')
  }
  if (!response.ok) {
    throw new Error('Unable to sign in with Google. Try again.')
  }

  return (await response.json()) as TokenResponse
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers)
  const token = getAccessToken()
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${apiBaseUrl()}${path}`, { ...init, headers })
  if (response.status === 401) {
    clearAccessToken()
  }
  return response
}
