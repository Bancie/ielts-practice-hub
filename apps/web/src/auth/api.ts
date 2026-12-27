import type { components } from '../generated/openapi.d.ts'
import { clearAccessToken, getAccessToken } from './session.ts'

type LoginRequest = components['schemas']['LoginRequest']
type TokenResponse = components['schemas']['TokenResponse']

export function apiBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000'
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
  if (!response.ok) {
    throw new Error('Unable to sign in. Try again.')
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
