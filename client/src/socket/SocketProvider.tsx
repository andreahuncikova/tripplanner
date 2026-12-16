import { useEffect, useState, type ReactNode } from 'react'
import { io } from 'socket.io-client'
import { useAuth } from '../auth/useAuth'
import { SERVER_URL, getTicket } from '../lib/api'
import { SocketContext, type TripSocket } from './SocketContext'

// One socket connection for the whole app, open while someone is logged in.
// Screens use it through useSocket(); a trip screen emits 'join' with the trip's code.
export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [socket, setSocket] = useState<TripSocket | null>(null)
  const [connected, setConnected] = useState(false)
  // The server reads the name, colour and photo when the socket connects, so after a change it connects again
  const who = user ? `${user._id}|${user.username}|${user.color}|${user.photo}` : null

  useEffect(() => {
    if (!who) return

    // The socket goes straight to the server, where the log-in cookie is not sent, so it shows a short ticket instead
    // (session.ts on the server). auth is a function, so every reconnect asks for a new ticket.
    // With an empty SERVER_URL the socket connects to the page's own origin, which Vite proxies in development.
    const s: TripSocket = io(SERVER_URL || undefined, {
      auth: cb => { getTicket().then(ticket => cb({ ticket }), () => cb({})) },
    })
    // When the server refuses the ticket (e.g. it was still waking up), Socket.IO does not try again by itself,
    // so we do, waiting a bit longer each time (2, 4, 8 … at most 30 seconds)
    let retry: ReturnType<typeof setTimeout> | undefined
    let tries = 0
    s.on('connect', () => { tries = 0; setConnected(true) })
    s.on('disconnect', () => setConnected(false))
    s.on('connect_error', () => {
      if (s.active) return
      clearTimeout(retry)
      retry = setTimeout(() => s.connect(), Math.min(30_000, 2_000 * 2 ** tries++))
    })
    setSocket(s)

    // Log out or a changed name or photo: close this connection
    return () => {
      clearTimeout(retry)
      s.disconnect()
      setSocket(null)
      setConnected(false)
    }
  }, [who])

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  )
}
