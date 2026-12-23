export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
    readonly reference = '',
  ) {
    super(message)
  }
}

/** Fired when the server says the session has ended. The sign-in screen then opens over the same address. */
export const signedOut = new EventTarget()

export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'X-Requested-With': 'adillocate' }
  const isForm = body instanceof FormData
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'offline', 'We cannot reach Adillocate. Check your connection and try again.')
  }
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login' && path !== '/auth/me') signedOut.dispatchEvent(new Event('end'))
    const e = data?.error
    throw e
      ? new ApiError(response.status, e.code, e.message, e.fields, e.reference)
      : new ApiError(response.status, 'unavailable', 'Adillocate is not responding. Try again in a minute.')
  }
  return data as T
}

export const asApiError = (e: unknown) =>
  e instanceof ApiError ? e : new ApiError(0, 'unknown', 'Something went wrong. Please try again.')
