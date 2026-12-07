import { createContext } from 'react'
import type { User } from '@shared/types'

export interface AuthState {
  user: User | null
  // True while the server is asked on page load who the log-in cookie belongs to
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (username: string, email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  // After a change in the profile: the new user from the server's answer
  updateSession: (r: { user: User }) => void
  // Asks the server again who is logged in (e.g. after the new e-mail was confirmed)
  refresh: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)
