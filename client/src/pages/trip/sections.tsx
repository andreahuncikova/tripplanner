import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ChatPanel from './ChatPanel'
import ItineraryView from './itinerary/ItinerarySection'
import StaysView from './StaysSection'
import PlanView from './plan/PlanSection'
import BudgetView from './budget/BudgetSection'
import { TransportList } from './TransportSection'
import { addDays } from '../../lib/plan'
import { useTripOutlet } from './tripOutlet'

// The trip's sections, each given what it needs from TripLayout (tripOutlet.ts)
export function PlanSection() {
  const { plan } = useTripOutlet()
  return <PlanView plan={plan} />
}
export function StaysSection() {
  const { stays, trip } = useTripOutlet()
  return <StaysView stays={stays} trip={trip} />
}
export function ItinerarySection() {
  const { plan, stays } = useTripOutlet()
  return <ItineraryView plan={plan} stays={stays} />
}

// /trips/:tripId opens the Itinerary once the destination and the dates are agreed, because then the days
// are what the group looks at; before that it opens the Plan with the step the group is in
export function TripIndex() {
  const { plan } = useTripOutlet()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const phase = plan.state?.phase
  useEffect(() => {
    // The trip loads for a moment first. Someone who already tapped another link meanwhile (Trip settings)
    // must not be sent back, so the address is checked again right before moving on.
    if (!phase || window.location.pathname !== pathname) return
    navigate(`${pathname.replace(/\/$/, '')}/${phase === 'done' ? 'itinerary' : 'plan'}`, { replace: true })
  }, [phase, pathname, navigate])
  return null
}
// The Transport tab: flights, trains, buses and cars on the days of the trip. Like Stays, it opens once the trip
// has dates, so the rides can only be on days of the trip.
export function TransportSection() {
  const { plan } = useTripOutlet()
  const s = plan.state
  if (!s) return <p className="text-muted">Loading transport…</p>
  if (!s.finalDate || !s.tripDuration) return <p className="rounded-lg bg-white p-4 text-sm text-subtle">Transport opens when the group has agreed on the dates.</p>
  return <TransportList plan={plan} state={s} tripDays={{ start: s.finalDate, end: addDays(s.finalDate, s.tripDuration - 1) }} />
}
export function BudgetSection() {
  const { plan } = useTripOutlet()
  return <BudgetView plan={plan} />
}

// On phones the chat is its own tab and fills the screen. Desktop opens it from the bubble instead,
// but someone who widens the window on this tab still sees it in a card.
export function ChatSection() {
  const { chat, stays, trip } = useTripOutlet()
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:h-150 lg:overflow-hidden lg:rounded-xl lg:border lg:border-line">
      <ChatPanel chat={chat} stays={stays} members={trip?.members} />
    </div>
  )
}
