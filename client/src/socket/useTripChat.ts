import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChatMessage, LinkPreview, OnlineUser } from '@shared/types'
import { useAuth } from '../auth/useAuth'
import { useSocket } from './useSocket'

// How long "… is typing" stays without a new typing event from that person,
// and how often we tell the others that we are still typing.
const TYPING_SHOWN_MS = 3000
const TYPING_SEND_MS = 2000
// How many messages the server sends at once, when a trip opens and each time older ones are loaded (server/src/messages.ts)
const HISTORY = 60

export interface TripChat {
  messages: ChatMessage[]
  // The chat's Saved list, newest saved first. It can hold messages older than the ones loaded above.
  saved: ChatMessage[]
  // Everyone with the trip open right now, you included.
  online: OnlineUser[]
  // Names of the others who are typing right now.
  typing: string[]
  // True once the server has opened this trip on our socket. Before that (and after a lost connection,
  // until the trip is joined again) the server would drop a message, so the chat does not send yet.
  ready: boolean
  // The invite code of the trip, for uploading chat files (lib/files.ts uploadFile)
  code: string
  // Returns false when nothing was sent, so the text can stay in the field.
  // fileId: a file uploaded with kind 'chat'; the text may then be empty.
  send: (text: string, fileId?: string) => boolean
  // Call on every change in the message field; it only sends now and then.
  notifyTyping: () => void
  // Put a message in Saved, or take it out (any member may)
  setSaved: (messageId: string, saved: boolean) => void
  // There are messages older than the first one loaded, and loading them (when the user scrolls to the top)
  hasOlder: boolean
  loadingOlder: boolean
  loadOlder: () => Promise<void>
}

// The chat of the trip that useJoinTrip() opened. Kept in TripLayout, so the messages stay
// while the desktop chat window is closed or the phone user is on another tab.
export function useTripChat(code: string): TripChat {
  const { socket } = useSocket()
  const { user } = useAuth()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [saved, setSavedList] = useState<ChatMessage[]>([])
  const [online, setOnline] = useState<OnlineUser[]>([])
  const [typing, setTyping] = useState<string[]>([])
  const [ready, setReady] = useState(false)
  const [hasOlder, setHasOlder] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const typingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const lastTypingSent = useRef(0)
  const myName = user?.username

  useEffect(() => {
    if (!socket) return
    const timers = typingTimers.current

    // Nothing from the previous trip may show while this one loads.
    setMessages([])
    setSavedList([])
    setOnline([])
    setTyping([])
    setReady(false)
    setHasOlder(false)

    const stopTyping = (name: string) => {
      clearTimeout(timers.get(name))
      timers.delete(name)
      setTyping(names => names.filter(n => n !== name))
    }

    // Also after a reconnect: the last 60 messages replace what we had, so none is missing or shown twice.
    // Older messages the user already loaded stay, so the chat does not jump after a lost connection.
    const onJoined = (data: { messages: ChatMessage[]; saved: ChatMessage[]; online: OnlineUser[] }) => {
      const first = data.messages[0]?._id
      setMessages(list => {
        const older = first ? list.filter(m => m._id && m._id < first) : []
        if (!older.length) setHasOlder(data.messages.length >= HISTORY)
        return [...older, ...data.messages]
      })
      setSavedList(data.saved)
      setOnline(data.online)
      setReady(true)
    }
    // The card for a link arrives a moment after its message
    const onPreview = ({ id, preview }: { id: string; preview: LinkPreview }) => {
      setMessages(list => list.map(m => (m._id === id ? { ...m, preview } : m)))
      setSavedList(list => list.map(m => (m._id === id ? { ...m, preview } : m)))
    }
    // Saved or taken out of Saved, by anyone in the trip: the message changes in the chat,
    // and goes to the top of Saved or leaves it
    const onSaved = (msg: ChatMessage) => {
      setMessages(list => list.map(m => (m._id === msg._id ? msg : m)))
      setSavedList(list => {
        const rest = list.filter(m => m._id !== msg._id)
        return msg.saved ? [msg, ...rest] : rest
      })
    }
    const onDisconnect = () => setReady(false)
    const onMsg = (msg: ChatMessage) => {
      setMessages(list => [...list, msg])
      // Their message arrived, so they have stopped typing it.
      if (msg.username) stopTyping(msg.username)
    }
    const onTyping = (name: string) => {
      // The same person in another tab of ours is not "someone typing".
      if (name === myName) return
      clearTimeout(timers.get(name))
      timers.set(name, setTimeout(() => stopTyping(name), TYPING_SHOWN_MS))
      setTyping(names => (names.includes(name) ? names : [...names, name]))
    }

    socket.on('joined', onJoined)
    socket.on('msg', onMsg)
    socket.on('online', setOnline)
    socket.on('typing', onTyping)
    socket.on('disconnect', onDisconnect)
    socket.on('msg:preview', onPreview)
    socket.on('msg:saved', onSaved)
    return () => {
      socket.off('msg:saved', onSaved)
      socket.off('disconnect', onDisconnect)
      socket.off('msg:preview', onPreview)
      socket.off('joined', onJoined)
      socket.off('msg', onMsg)
      socket.off('online', setOnline)
      socket.off('typing', onTyping)
      timers.forEach(clearTimeout)
      timers.clear()
    }
  }, [socket, code, myName])

  const send = useCallback((text: string, fileId?: string) => {
    const message = text.trim()
    if (!socket || (!message && !fileId) || !ready) return false
    socket.emit('msg', fileId ? { text: message, file: fileId } : message)
    // The next keystroke starts a new message, so it may tell the others straight away.
    lastTypingSent.current = 0
    return true
  }, [socket, ready])

  const notifyTyping = useCallback(() => {
    const now = Date.now()
    if (!socket || now - lastTypingSent.current < TYPING_SEND_MS) return
    lastTypingSent.current = now
    socket.emit('typing')
  }, [socket])

  const setSaved = useCallback((messageId: string, on: boolean) => {
    socket?.emit('msg:save', { id: messageId, saved: on })
  }, [socket])

  // The 60 messages before the oldest one loaded. Only one load at a time; a message already there is not added twice.
  const loadOlder = useCallback(async () => {
    const first = messages[0]?._id
    if (!socket?.connected || !first || !hasOlder || loadingOlder) return
    setLoadingOlder(true)
    try {
      const r: { messages: ChatMessage[]; more: boolean } | { error: string } = await socket.timeout(10_000).emitWithAck('msg:older', first)
      if ('messages' in r) {
        setMessages(list => [...r.messages.filter(m => !list.some(x => x._id === m._id)), ...list])
        setHasOlder(r.more)
      }
    } catch {
      // No answer: the user can scroll up or tap the button again
    } finally {
      setLoadingOlder(false)
    }
  }, [socket, messages, hasOlder, loadingOlder])

  return { messages, saved, online, typing, ready, code, send, notifyTyping, setSaved, hasOlder, loadingOlder, loadOlder }
}
