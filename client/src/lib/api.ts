// The REST API is always called on the app's own address: Vercel forwards /api to the server on Render
// (client/vercel.json), and in development Vite does (vite.config.ts). So the browser keeps the log-in cookie
// as a cookie of the app's own domain and sends it with every request, also with <img src="/api/files/…">.
// The cookie is httpOnly: JavaScript, including any injected script, cannot read it.
//
// The socket and uploads go straight to the server, because Vercel does not forward WebSockets and limits the size
// of a request. SERVER_URL is the Render address (VITE_API_URL), or empty in development: then the page's own address.
export const SERVER_URL = import.meta.env.VITE_API_URL ?? ''

// The app used to keep the log-in token in localStorage; an old one is removed
localStorage.removeItem('tp_token')

// An error answer from the server, with its HTTP status, so callers can tell
// "your token is not valid" (401) apart from "the server has a problem right now" (503, 500).
export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  // The server answers errors as { error: "message" }; pass that message on to the screen.
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error ?? `${res.status} ${res.statusText}`, res.status)
  return data
}

// A ticket for the socket or an upload: it works for 2 minutes, only for that (the server's session.ts)
// Gives up after 10 s, so a sleeping server cannot hold the socket's connection open until it expires
export const getTicket = () =>
  api<{ ticket: string }>('/api/auth/ticket', { signal: AbortSignal.timeout(10_000) }).then(r => r.ticket)
