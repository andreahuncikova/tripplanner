import { useEffect, useState } from 'react'
import type { ChatMessage } from '@shared/types'

// How many messages from the others came since the user last had the chat open, for the red number on the chat button.
// The last message seen is remembered per trip in this browser, so the number is still right after a reload.
// Message ids are MongoDB ids, which start with the time they were made, so a later message has a larger id.
// The chat loads the newest 60 messages, so after a long time away the number counts at most those.
export function useUnreadChat(tripId: string, messages: ChatMessage[], me: string | undefined, reading: boolean): number {
  const key = `tp-chat-seen:${tripId}`
  const [seen, setSeen] = useState<string | null>(() => read(key))
  const newest = messages[messages.length - 1]?._id

  // Another trip was opened: its own last message seen
  useEffect(() => setSeen(read(key)), [key])

  // While the chat is open, everything in it is read. The first time a trip is opened in this browser,
  // its old messages count as read too, so nobody starts with 60 unread messages.
  useEffect(() => {
    if (!newest || !(reading || seen === null)) return
    if (seen !== null && seen >= newest) return
    setSeen(newest)
    write(key, newest)
  }, [reading, newest, seen, key])

  if (reading || seen === null) return 0
  return messages.filter(m => m._id && m._id > seen && !m.system && m.userId !== me).length
}

// Browser storage can be missing or blocked (private windows); then the number only lives until a reload
function read(key: string) {
  try { return localStorage.getItem(key) } catch { return null }
}
function write(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* not saved */ }
}
