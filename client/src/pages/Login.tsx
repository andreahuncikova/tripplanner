import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { api } from '../lib/api'
import { Logo } from '../components/layout/icons'
import { Button, Input, Tabs } from '../components/ui'

// Same rule as the server (server/src/validation.ts)
const PASSWORD_MIN = 8

// forgot: "Forgot password?", which sends a link to choose a new one (POST /api/auth/forgot)
type Mode = 'login' | 'signup' | 'forgot'

const PHOTO_ALT = 'A city skyline across the water at sunset'

// Log in and sign up on one page, as in the mockups "Log in / sign up" (mobile) and "Desktop · Log in / sign up".
// The mode is in the address (/login?mode=signup), so other pages can link straight to the sign-up form.
export default function Login() {
  const { user, login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const mode: Mode = params.get('mode') === 'signup' ? 'signup' : params.get('mode') === 'forgot' ? 'forgot' : 'login'
  const [password, setPassword] = useState('')
  // Sign-up asks for the password twice, so a typo cannot lock the new user out of the account
  const [repeat, setRepeat] = useState('')
  // Kept when switching to "Forgot password?", so the e-mail does not have to be typed again
  const [email, setEmail] = useState('')
  // The address the link was sent to, after "Send me a link"
  const [sentTo, setSentTo] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Back to the page the user wanted, or the dashboard.
  const next = (location.state as { from?: string } | null)?.from ?? '/dashboard'
  if (user) return <Navigate to={next} replace />

  function switchMode(m: Mode) {
    setError('')
    setSentTo('')
    // Keep location.state, so the user still comes back to the page they wanted
    setParams(m === 'login' ? {} : { mode: m }, { replace: true, state: location.state })
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setError('')
    if (mode === 'signup' && password !== repeat) return setError('The two passwords are not the same')
    setBusy(true)
    try {
      if (mode === 'forgot') {
        await api('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email }) })
        setSentTo(email)
        setBusy(false)
        return
      }
      if (mode === 'login') await login(email, password)
      else await register(String(form.get('username')), email, password)
      navigate(next, { replace: true })
    } catch (err) {
      // The server's own message, e.g. "Incorrect email or password" or "Email already in use"
      setError((err as Error).message)
      setBusy(false)
    }
  }

  const longEnough = password.length >= PASSWORD_MIN

  return (
    // Desktop: the page is exactly as tall as the window, so the photo keeps its size on both tabs;
    // a form that does not fit scrolls on its own, next to the photo.
    <div className="min-h-dvh bg-white lg:flex lg:h-dvh lg:gap-3.5 lg:p-3.5">
      {/* Mobile: photo on top, the form slides over it */}
      <div className="relative h-[220px] lg:hidden">
        <img src="/landing-hero.jpg" alt={PHOTO_ALT} className="size-full object-cover object-[60%_55%]" />
        <Link
          to="/"
          aria-label="Back to the home page"
          className="absolute left-4 top-4 flex size-11 items-center justify-center rounded-full bg-white/90 text-roche hover:text-roche"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        </Link>
      </div>

      <main className="relative -mt-7 rounded-t-2xl bg-white px-5 pb-7 pt-6.5 lg:mt-0 lg:flex lg:min-h-0 lg:flex-[1_1_460px] lg:flex-col lg:overflow-y-auto lg:rounded-none lg:px-10 lg:py-6">
        <Link to="/" className="hidden items-center gap-2.5 text-xl font-extrabold text-roche hover:text-roche lg:flex">
          <Logo size={38} />
          TripPlanner
        </Link>

        {/* Starts at the same height on both tabs, so the heading and tabs do not move when the sign-up form adds a field */}
        <div className="mx-auto flex w-full max-w-[420px] flex-col gap-[18px] lg:gap-5 lg:pt-[max(1.5rem,7vh)] lg:pb-4">
          <h1 className="font-display text-heading font-extrabold tracking-[-0.02em] lg:text-[36px] lg:tracking-[-0.03em]">
            {mode === 'login' ? 'Welcome back' : mode === 'signup' ? 'Create your account' : 'Forgot your password?'}
          </h1>

          {mode === 'forgot' ? (
            <p className="text-muted">We send you a link to choose a new one.</p>
          ) : (
            <Tabs
              label="Log in or sign up"
              value={mode}
              onChange={switchMode}
              items={[{ value: 'login', label: 'Log in' }, { value: 'signup', label: 'Sign up' }]}
            />
          )}

          {/* key: a fresh form for each mode, so the browser offers the right saved passwords */}
          <form key={mode} onSubmit={onSubmit} className="flex flex-col gap-[18px] lg:gap-4">
            {mode === 'signup' && (
              <Input label="Your name" name="username" autoComplete="name" maxLength={30} required />
            )}
            <Input label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} />
            {mode !== 'forgot' && <Input
              label="Password"
              name="password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={mode === 'signup' ? PASSWORD_MIN : undefined}
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              hint={mode === 'signup' ? `${longEnough ? '✓ ' : ''}At least ${PASSWORD_MIN} characters` : undefined}
              hintTone={longEnough ? 'success' : 'muted'}
            />}
            {mode === 'signup' && (
              <Input
                label="Repeat password"
                name="repeat"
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
            )}
            {mode === 'login' && (
              <button type="button" onClick={() => switchMode('forgot')} className="-mt-2 self-end text-sm font-bold text-sommet hover:text-sommet-dark">
                Forgot password?
              </button>
            )}
            {sentTo && (
              // The same answer whether the e-mail has an account or not (routes/auth.ts)
              <p role="status" className="rounded-md bg-ciel-light px-4 py-3 text-sm text-sommet">
                If <strong>{sentTo}</strong> has an account, we sent a link to it. It works for one hour.
              </p>
            )}

            {error && (
              <p role="alert" className="rounded-md bg-danger-light px-4 py-3 text-sm font-semibold text-danger">{error}</p>
            )}

            {/* Large on phones as in the mockup; one size smaller on desktop, where the form sits in a shorter window. */}
            <Button type="submit" size="lg" pill fullWidth disabled={busy} className="mt-1 lg:min-h-12 lg:text-base">
              {mode === 'login' ? (busy ? 'Logging in…' : 'Log in')
                : mode === 'signup' ? (busy ? 'Creating account…' : 'Create account')
                : busy ? 'Sending…' : sentTo ? 'Send it again' : 'Send me a link'}
            </Button>
          </form>

          <p className="text-center text-sm text-muted">
            {mode === 'forgot' ? (
              <>Remember it again? <SwitchLink onClick={() => switchMode('login')}>Back to log in</SwitchLink></>
            ) : mode === 'login' ? (
              <>New here? <SwitchLink onClick={() => switchMode('signup')}>Create an account</SwitchLink> — you only need a name, email and password.</>
            ) : (
              <>Already have an account? <SwitchLink onClick={() => switchMode('login')}>Log in</SwitchLink></>
            )}
          </p>
        </div>
      </main>

      {/* Desktop: photo with a short message next to the form.
          The message grows and shrinks with the photo: --s is 1% of the photo's width (or less when the photo is low),
          so at the mockup's size (1440 × 900 window) it matches the design, and clamp() keeps it readable on small screens. */}
      <aside className="relative hidden flex-[1_1_520px] overflow-hidden rounded-2xl bg-sommet [container-type:size] [--s:min(1cqw,0.85cqh)] lg:block">
        <img src="/landing-hero.jpg" alt={PHOTO_ALT} className="absolute inset-0 size-full object-cover object-[60%_55%]" />
        <div className="absolute inset-x-[clamp(16px,calc(var(--s)*3.8),44px)] bottom-[clamp(16px,calc(var(--s)*3.8),44px)] flex flex-col gap-[clamp(4px,calc(var(--s)*0.8),10px)] rounded-[clamp(12px,calc(var(--s)*2.7),24px)] bg-roche/60 px-[clamp(14px,calc(var(--s)*3),32px)] py-[clamp(12px,calc(var(--s)*2.7),28px)] text-white backdrop-blur-md">
          <strong className="font-display text-[length:clamp(18px,calc(var(--s)*3.25),34px)] leading-tight">Planned in one place.</strong>
          <span className="text-[length:clamp(13px,calc(var(--s)*2),20px)] text-[#E8ECF1]">Destination, dates, stays and costs — decided together with your friends.</span>
        </div>
        <span className="absolute right-4 top-3 text-[length:clamp(10px,calc(var(--s)*1.5),13px)] text-white/90">Photo: Danny Shives / Unsplash</span>
      </aside>
    </div>
  )
}

// Looks like a link but switches the form, so it is a button (it does not go to another page)
function SwitchLink({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className="font-bold text-sommet hover:text-sommet-dark">
      {children}
    </button>
  )
}
