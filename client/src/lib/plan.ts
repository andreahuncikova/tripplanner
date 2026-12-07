import type { DateRange, Destination, Member, Phase, TripState } from '@shared/types'

// Days are "YYYY-MM-DD" and read at noon local time, so the time zone cannot move them to another day
const pad = (n: number) => String(n).padStart(2, '0')
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromKey = (key: string) => new Date(key + 'T12:00:00')
export const addDays = (key: string, days: number) => { const d = fromKey(key); d.setDate(d.getDate() + days); return dayKey(d) }
// Both days count: 10 – 24 March is 15 days
export const daysIn = (start: string, end: string) => Math.round((fromKey(end).getTime() - fromKey(start).getTime()) / 86_400_000) + 1

const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })
const longDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
export const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })

// "10 – 24 March" or "28 March – 2 April"
export function rangeText(start: string, end: string) {
  const s = fromKey(start), e = fromKey(end)
  return s.getMonth() === e.getMonth() ? `${s.getDate()} – ${dayMonth.format(e)}` : `${dayMonth.format(s)} – ${dayMonth.format(e)}`
}
// "Wednesday 10 March", for screen readers on the calendar
export const dayLabel = (key: string) => longDay.format(fromKey(key))

export const votesText = (n: number) => `${n} ${n === 1 ? 'vote' : 'votes'}`
// "Leo", "Leo and Ema", "Leo, Ema and Sara"
export function names(people: Pick<Member, 'username'>[]) {
  const list = people.map(p => p.username)
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
}

// The months of the trip window, as "YYYY-MM"
export function windowMonths(start: string, end: string): string[] {
  const months: string[] = []
  const d = fromKey(start.slice(0, 7) + '-01')
  while (dayKey(d).slice(0, 7) <= end.slice(0, 7)) {
    months.push(dayKey(d).slice(0, 7))
    d.setMonth(d.getMonth() + 1)
  }
  return months
}

// One month as calendar cells, Monday first. null is an empty cell before the 1st.
export function monthGrid(month: string): (string | null)[] {
  const first = fromKey(month + '-01')
  const blanks = (first.getDay() + 6) % 7
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  return [...Array<null>(blanks).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`)]
}

// The places with the most votes first. A tie goes to the one the organiser voted for, then to the one
// suggested first, so the top of the list is always the place the organiser is asked to confirm.
export function byVotes(destinations: Destination[], adminUserId: string): Destination[] {
  const admin = (d: Destination) => (d.voterIds.includes(adminUserId) ? 1 : 0)
  // sort() keeps the order of equal places, which is the order they were suggested in
  return [...destinations].sort((a, b) => b.voterIds.length - a.voterIds.length || admin(b) - admin(a))
}

// The destination the organiser is asked to confirm: the top of byVotes. None while nobody has voted.
export function leadingDestination(destinations: Destination[], adminUserId: string): Destination | null {
  const best = byVotes(destinations, adminUserId)[0]
  return best?.voterIds.length ? best : null
}

// A free window is too short when the organiser has chosen a longer trip
export const fits = (r: DateRange, tripDays: number | null) => !tripDays || daysIn(r.start, r.end) >= tripDays

// The free window with the most votes among the long enough ones, as an index into dateRanges; -1 while nobody has voted
export function leadingRange(ranges: DateRange[], tripDays: number | null): number {
  let best = -1
  ranges.forEach((r, i) => {
    if (fits(r, tripDays) && r.voterIds.length && (best < 0 || r.voterIds.length > ranges[best].voterIds.length)) best = i
  })
  return best
}

// What "Go back a step" does, for the organiser's question. Steps the group skipped when the trip was created
// are skipped going back too (as on the server), so some steps have nothing to go back to.
export function backStep(t: Pick<TripState, 'phase' | 'datesKnown' | 'destinationKnown'>): { title: string; text: string } | null {
  // Written so it does not sound like starting over (from the usability test on 6 Dec): first what stays,
  // then the one thing that is removed. Only the data of the step the group goes back over is deleted (datevote.ts).
  if (t.phase === 'calendar' && !t.destinationKnown)
    return { title: 'Go back to choosing the destination?', text: 'The places and their votes stay, so the group can confirm another one. Only the days everyone marked are cleared.' }
  if (t.phase === 'date_vote')
    return { title: 'Go back to marking days?', text: 'The days everyone marked stay, so people can change them. Only the free dates and their votes are cleared.' }
  if (t.phase === 'done' && !t.datesKnown)
    return { title: 'Go back to voting on dates?', text: 'The free dates and the votes stay, so you can confirm other dates. The confirmed dates and the activities in the itinerary are removed. Stays, transport and the budget stay.' }
  if (t.phase === 'done' && !t.destinationKnown)
    return { title: 'Go back to choosing the destination?', text: 'Your dates stay. The destination and the activities in the itinerary are removed. Stays, transport and the budget stay.' }
  return null
}

// The planning steps the group decides together: the destination, everyone's free days, and the date vote.
// Stays, the itinerary and the budget come after them and have their own tabs.
export const PLAN_STEPS = ['Destination', 'Availability', 'Dates'] as const

// Which step the group is in: 0–2, or 3 when all are done. Steps skipped when the trip was created count as done.
export function currentStep(phase: Phase): number {
  if (phase === 'destinations') return 0
  if (phase === 'calendar') return 1
  return phase === 'date_vote' ? 2 : 3
}
