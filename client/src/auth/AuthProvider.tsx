import { useEffect, useState, type ReactNode } from 'react'
import { ApiError, api } from '../lib/api'
import type { User } from '@shared/types'
import { AuthContext } from './AuthContext'

// Keeps the logged-in user for the whole app. The log-in itself is an httpOnly cookie that the server sets and the
// browser sends; the app never sees it. On page load the app asks the server who the cookie belongs to.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api<{ user: User }>('/api/auth/me')
      .then(r => setUser(r.user))
      // 401: nobody is logged in (or the session ended). When the server or the database is down (503, 500, no
      // connection) the cookie stays too, for the next visit; the app shows the log-in screen until then.
      .catch(err => { if (!(err instanceof ApiError) || err.status !== 401) console.warn('[auth]', err.message) })
      .finally(() => setLoading(false))
  }, [])

  async function login(email: string, password: string) {
    const r = await api<{ user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
    setUser(r.user)
  }

  async function register(username: string, email: string, password: string) {
    const r = await api<{ user: User }>('/api/auth/register', { method: 'POST', body: JSON.stringify({ username, email, password }) })
    setUser(r.user)
  }

  function updateSession(r: { user: User }) {
    setUser(r.user)
  }

  async function refresh() {
    const r = await api<{ user: User }>('/api/auth/me')
    setUser(r.user)
  }

  // The server deletes the session, so the cookie stops working even if someone had copied it
  async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {})
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateSession, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}
