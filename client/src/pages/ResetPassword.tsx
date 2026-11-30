import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { User } from '@shared/types'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import { Logo } from '../components/layout/icons'
import { Button, Input, useToast } from '../components/ui'

// Same rule as the server (server/src/validation.ts)
const PASSWORD_MIN = 8

// The page the "Forgot password?" e-mail opens: /reset-password?token=…
// It needs no log-in. After saving, the user is logged in with the new password and every other device is logged out.
export default function ResetPassword() {
  const [params] = useSearchParams()
  const { updateSession } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [password, setPassword] = useState('')
  // Typed twice, like at sign-up, so a typo cannot lock the user out again
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const longEnough = password.length >= PASSWORD_MIN

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (password !== repeat) return setError('The two passwords are not the same')
    setBusy(true)
    try {
      updateSession(await api<{ token: string; user: User }>('/api/auth/reset', {
        method: 'POST',
        body: JSON.stringify({ token: params.get('token') ?? '', password }),
      }))
      toast('Password changed')
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-canvas p-6">
      <Logo size={40} />
      <h1 className="text-center text-heading font-extrabold">Choose a new password</h1>
      <form onSubmit={onSubmit} className="flex w-full max-w-sm flex-col gap-4 rounded-xl bg-white p-5 shadow-card">
        <Input
          label="New password"
          type="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN}
          required
          value={password}
          onChange={e => setPassword(e.target.value)}
          hint={`${longEnough ? '✓ ' : ''}At least ${PASSWORD_MIN} characters`}
          hintTone={longEnough ? 'success' : 'muted'}
        />
        <Input
          label="Repeat new password"
          type="password"
          autoComplete="new-password"
          required
          value={repeat}
          onChange={e => setRepeat(e.target.value)}
          // Only once the second one is as long as the first, so it does not complain while the user is still typing
          error={repeat && repeat.length >= password.length && repeat !== password ? 'The passwords are not the same' : undefined}
          hint={repeat && repeat === password ? '✓ The same' : undefined}
          hintTone="success"
        />
        {error && (
          <div role="alert" className="flex flex-col gap-1 rounded-md bg-danger-light px-4 py-3 text-sm font-semibold text-danger">
            {error}
            {/* Only when the link itself no longer works (routes/auth.ts), not for two different passwords */}
            {error.startsWith('This link') && <Link to="/login?mode=forgot" className="text-danger underline hover:text-danger">Ask for a new link</Link>}
          </div>
        )}
        <Button type="submit" size="lg" fullWidth disabled={busy || !longEnough}>{busy ? 'Saving…' : 'Save and log in'}</Button>
      </form>
    </main>
  )
}
