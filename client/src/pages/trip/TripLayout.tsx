import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useMatch, useParams } from 'react-router-dom'
import { cn } from '../../lib/cn'
import { countdown, people } from '../../lib/trips'
import { useTripChat } from '../../socket/useTripChat'
import { useUnreadChat } from '../../socket/useUnreadChat'
import { useAuth } from '../../auth/useAuth'
import { useTripPlan } from '../../socket/useTripPlan'
import { useTripStays } from '../../socket/useTripStays'
import {
  BackIcon, BudgetIcon, TransportIcon, ChatIcon, ChevronDownIcon, CloseIcon, InviteIcon, ItineraryIcon, LockIcon, MoreIcon, PlanIcon, StaysIcon,
} from '../../components/layout/icons'
import { AvatarGroup, useToast } from '../../components/ui'
import { useSocket } from '../../socket/useSocket'
import ChatPanel from './ChatPanel'
import InviteModal from './InviteModal'
import OnlineStatus from './OnlineStatus'
import type { TripOutlet } from './tripOutlet'
import { useTripSummary } from './useTripSummary'

// `afterDates`: the section is only useful once the dates are confirmed, so until then it is shown locked
const sections = [
  { path: 'plan', label: 'Plan', icon: PlanIcon, afterDates: false },
  { path: 'stays', label: 'Stays', icon: StaysIcon, afterDates: true },
  { path: 'transport', label: 'Transport', icon: TransportIcon, afterDates: true },
  { path: 'itinerary', label: 'Itinerary', icon: ItineraryIcon, afterDates: true },
  { path: 'budget', label: 'Budget', icon: BudgetIcon, afterDates: true },
]
const LOCKED = 'Opens when the dates are confirmed'

// The frame of one trip. Phones: header on top, the sections as tabs at the bottom, chat as the fifth tab.
// Desktop: the sections as tabs under the trip name, and the chat in a window opened from a bubble.
export default function TripLayout() {
  const { tripId = '' } = useParams()
  // A message from the server that is not the answer to a form, e.g. "Too many actions at once" when a chat
  // message was dropped by the server's rate limit
  const { socket } = useSocket()
  const toast = useToast()
  useEffect(() => {
    if (!socket) return
    socket.on('err', toast)
    return () => { socket.off('err', toast) }
  }, [socket, toast])
  const [chatOpen, setChatOpen] = useState(false)
  // A trip that was just created opens with "Invite friends" (NewTrip sends { invite: true })
  const location = useLocation()
  const [inviteOpen, setInviteOpen] = useState(() => (location.state as { invite?: boolean } | null)?.invite === true)
  // The phone chat tab fills the screen between the header and the tabs, and only its messages scroll.
  const onChatTab = useMatch('/trips/:tripId/chat') !== null
  // The Plan tab fills the window, so its last row (Confirm, Go back a step) is always at the bottom.
  // On a computer it fills it exactly, and long lists scroll inside it (PlanSection).
  const onPlanTab = useMatch('/trips/:tripId/plan') !== null
  // On a computer the Plan and the Itinerary fill the window: their lists scroll inside the page, not the whole page
  const onItineraryTab = useMatch('/trips/:tripId/itinerary') !== null
  const fillsWindow = onPlanTab || onItineraryTab

  // Live updates for this trip (it also opens the trip on the socket). The chat lives here and not in ChatPanel,
  // so nothing is missed while the chat window is closed or another tab is open.
  const { trip } = useTripSummary(tripId)
  const chat = useTripChat(tripId)
  // New messages from the others while the chat is closed: a red number on the chat button and the Chat tab
  const { user } = useAuth()
  const unread = useUnreadChat(tripId, chat.messages, user?._id, chatOpen || onChatTab)
  const plan = useTripPlan(tripId)
  const stays = useTripStays(tripId)
  // The header is the same in every phase: the section switch. While the group chooses the destination and the dates,
  // Stays, Itinerary and Budget are locked, and how far the planning is shows only in the card on the Plan tab.
  const phase = plan.state?.phase ?? trip?.phase
  const planning = phase !== undefined && phase !== 'done'
  const locked = (s: (typeof sections)[number]) => planning && s.afterDates

  return (
    <div className={cn('flex flex-col pb-24 lg:min-h-dvh lg:pb-0', onChatTab ? 'h-dvh lg:h-auto' : 'min-h-dvh', fillsWindow && 'lg:h-dvh lg:min-h-0')}>
      {/* Desktop: on the page itself; the countdown to the trip on the left, the sections as a switch
          in the space between them, the people and actions on the right. The middle column takes only the space that is
          left, so the switch can never run under the people when a trip has many members. The trip's name, place and
          dates are in the sidebar there, so the name here is only for screen readers. */}
      <header className="sticky top-0 z-20 flex items-center gap-1 border-b border-line-strong bg-white px-4 pt-3 pb-2.5 lg:static lg:mx-12 lg:grid lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-6 lg:border-0 lg:bg-transparent lg:px-0 lg:py-5 xl:mx-16">
        <Link to="/dashboard" aria-label="Back to trips" className="flex size-11 items-center justify-center text-roche hover:text-roche lg:hidden">
          <BackIcon />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col lg:sr-only">
          <h1 className="truncate text-lg font-bold lg:text-title lg:font-extrabold">{trip?.name ?? 'Trip'}</h1>
          {onChatTab && <span className="lg:hidden"><OnlineStatus online={chat.online} /></span>}
          {trip && <span className={cn('text-sm text-muted lg:hidden', onChatTab && 'hidden')}>{people(trip.members.length)}</span>}
        </div>
        <div className="hidden lg:block">
          {trip && countdown(trip) && (
            <span className="inline-flex h-10 items-center gap-2 rounded-md bg-white px-4 shadow-card text-sm font-semibold text-roche [&_svg]:size-4.5 [&_svg]:text-sommet">
              <ItineraryIcon />{countdown(trip)}
            </span>
          )}
        </div>

        {/* Five sections: on a laptop the icons are left out and the padding is smaller, so the switch fits between the
            countdown and the people; on a wide screen they come back */}
        <nav aria-label="Trip sections" className="hidden h-10 gap-1 justify-self-center rounded-md bg-white p-1 shadow-card lg:flex">
          {sections.map(s => locked(s) ? (
            <span
              key={s.path}
              role="link"
              aria-disabled="true"
              title={LOCKED}
              className="flex cursor-not-allowed items-center gap-2 rounded-sm px-3 text-sm whitespace-nowrap text-faint [&_svg]:size-4 [&>svg:first-child]:hidden xl:px-4 xl:[&>svg:first-child]:block 2xl:px-5"
            >
              <s.icon />{s.label}<span className="sr-only">, {LOCKED.toLowerCase()}</span><LockIcon />
            </span>
          ) : (
            <NavLink
              key={s.path}
              to={s.path}
              className={({ isActive }) => cn(
                'flex items-center gap-2 rounded-sm px-3 text-sm whitespace-nowrap transition-colors [&_svg]:size-4 [&>svg:first-child]:hidden xl:px-4 xl:[&>svg:first-child]:block 2xl:px-5',
                isActive ? 'bg-sommet font-semibold text-white [&_svg]:text-ciel' : 'font-medium text-subtle hover:bg-canvas hover:text-roche',
              )}
            >
              <s.icon />{s.label}
            </NavLink>
          ))}
        </nav>

        {/* Desktop: one white box like the switch, with the members, Invite and the settings */}
        <div className="flex items-center gap-1 lg:h-10 lg:justify-self-end lg:rounded-md lg:bg-white lg:p-1 lg:shadow-card">
          {trip && (
            <span className="hidden px-2 xl:block" title={people(trip.members.length)}>
              <AvatarGroup people={trip.members.map(m => ({ name: m.username, color: m.color, photo: m.photo }))} max={4} />
            </span>
          )}
          <button type="button" onClick={() => setInviteOpen(true)} className="flex items-center gap-1.5 rounded-md bg-ciel-light px-3.5 py-2.5 text-sm font-bold text-sommet hover:bg-ciel/40 lg:h-full lg:rounded-sm lg:bg-transparent lg:px-3.5 lg:py-0 lg:text-sm lg:font-medium lg:text-subtle lg:hover:bg-canvas lg:hover:text-roche lg:[&_svg]:text-sommet">
            <span className="hidden lg:inline"><InviteIcon /></span>Invite
          </button>
          <Link to={`/trips/${tripId}/settings`} aria-label="Trip settings" className="flex size-11 items-center justify-center rounded-md text-subtle hover:bg-canvas hover:text-roche lg:size-8 lg:rounded-sm lg:text-muted lg:hover:bg-canvas lg:hover:text-roche">
            <MoreIcon />
          </Link>
        </div>
      </header>

      <main className={cn('relative flex-1 lg:px-12 lg:pt-5 lg:pb-7 xl:px-16', onChatTab ? 'flex min-h-0 flex-col lg:block' : 'px-6 py-4 lg:pb-10', fillsWindow && 'flex flex-col lg:min-h-0 lg:overflow-y-auto')}>
        <Outlet context={{ chat, plan, stays, trip } satisfies TripOutlet} />
      </main>

      {/* Phones: the sections and the chat as tabs at the bottom. */}
      <nav aria-label="Trip" className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-line-strong bg-white px-2 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:hidden">
        {[...sections, { path: 'chat', label: 'Chat', icon: ChatIcon, afterDates: false }].map(s => locked(s) ? (
          <span key={s.path} role="link" aria-disabled="true" title={LOCKED} className="relative flex min-w-0 flex-1 flex-col items-center gap-0.75 p-1 text-2xs font-semibold text-faint">
            <s.icon />
            {s.label}<span className="sr-only">, {LOCKED.toLowerCase()}</span>
            <span aria-hidden="true" className="absolute top-0 right-[calc(50%-1.25rem)] [&_svg]:size-3"><LockIcon /></span>
          </span>
        ) : (
          <NavLink
            key={s.path}
            to={s.path}
            className={({ isActive }) => cn(
              'flex min-w-0 flex-1 flex-col items-center gap-0.75 p-1 text-2xs',
              isActive ? 'font-bold text-sommet' : 'font-semibold text-muted hover:text-roche',
            )}
          >
            <span className="relative">
              <s.icon />
              {s.path === 'chat' && <UnreadBadge count={unread} className="absolute -top-1.5 -right-2.5" />}
            </span>
            {s.label}
            {s.path === 'chat' && unread > 0 && <span className="sr-only">, {unread} unread</span>}
          </NavLink>
        ))}
      </nav>

      {trip && <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} trip={trip} />}

      {/* Desktop: the chat window and the bubble that opens it. Not on the Chat tab itself, where the chat is open
          already and the bubble would cover its Send button on a smaller laptop. */}
      {chatOpen && !onChatTab && (
        <section aria-label="Group chat" className="fixed right-7 bottom-26 z-30 hidden h-150 max-h-[calc(100dvh-260px)] w-95 flex-col overflow-hidden rounded-xl border border-line bg-white shadow-float lg:flex">
          <header className="flex items-center gap-3 border-b border-line pt-4 pr-4 pb-3.5 pl-5">
            <div className="flex min-w-0 flex-1 flex-col">
              <strong>Group chat</strong>
              <OnlineStatus online={chat.online} names />
            </div>
            <button type="button" aria-label="Close chat" onClick={() => setChatOpen(false)} className="flex size-10 items-center justify-center rounded-[10px] text-subtle hover:bg-canvas">
              <CloseIcon />
            </button>
          </header>
          <ChatPanel chat={chat} stays={stays} members={trip?.members} inWindow />
        </section>
      )}
      {!onChatTab && <button
        type="button"
        aria-label={chatOpen ? 'Close group chat' : `Open group chat${unread ? ` (${unread} unread)` : ''}`}
        aria-expanded={chatOpen}
        onClick={() => setChatOpen(o => !o)}
        // Black like the main buttons of the app (Button variant primary)
        className="fixed right-7 bottom-7 z-30 hidden size-15 items-center justify-center rounded-full bg-roche text-white shadow-float hover:bg-roche-light lg:flex"
      >
        {chatOpen ? <ChevronDownIcon /> : <ChatIcon />}
        {!chatOpen && <UnreadBadge count={unread} className="absolute -top-0.5 -right-0.5 ring-2 ring-canvas" />}
      </button>}
    </div>
  )
}

// The number of unread messages in a small red circle; nothing when there are none. 10 and more show as "9+".
// Screen readers hear the number in the name of the button or the tab instead ("Chat, 2 unread").
function UnreadBadge({ count, className }: { count: number; className?: string }) {
  if (!count) return null
  return (
    <span aria-hidden="true" className={cn('flex h-5 min-w-5 items-center justify-center rounded-full bg-alert px-1.5 text-2xs leading-none font-bold text-white', className)}>
      {count > 9 ? '9+' : count}
    </span>
  )
}
