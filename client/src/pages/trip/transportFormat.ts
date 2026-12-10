import type { Transport, TransportKind } from '@shared/types'
import { addDay, TRAVEL_DAYS } from '@shared/nights'

// How a ride is written, on the Transport tab and in the Itinerary (TransportSection.tsx)

export const KINDS: { kind: TransportKind; label: string }[] = [
  { kind: 'flight', label: 'Flight' }, { kind: 'train', label: 'Train' }, { kind: 'bus', label: 'Bus' }, { kind: 'car', label: 'Car' },
]
export const kindLabel = (k: TransportKind) => KINDS.find(x => x.kind === k)!.label

// "Copenhagen → Denpasar"
export const route = (t: Transport) => `${t.from} → ${t.to}`

// An arrival earlier than the departure is on the next day, e.g. a night flight
export const nextDay = (t: Transport) => !!t.time && !!t.arriveTime && t.arriveTime < t.time

// "10:25 – 18:40", "22:10 – 07:05 (next day)", "10:25" or "" without a time
export const times = (t: Transport) =>
  !t.time ? '' : t.arriveTime ? `${t.time} – ${t.arriveTime}${nextDay(t) ? ' (next day)' : ''}` : t.time

type TripDays = { start: string; end: string }

// The days a ride can be on: the travel days before the trip, the trip, and the travel days after it
export function rideDays(trip: TripDays): string[] {
  const days: string[] = []
  for (let d = addDay(trip.start, -TRAVEL_DAYS); d <= addDay(trip.end, TRAVEL_DAYS); d = addDay(d)) days.push(d)
  return days
}

// How many days between two days: daysFrom("2027-03-10", "2027-03-12") is 2
const daysFrom = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)

// A day before or after the trip: "Day before the trip", "2 days before the trip", "Day after the trip"; '' for a trip day
export function travelDayText(day: string, trip: TripDays): string {
  if (day < trip.start) {
    const n = daysFrom(day, trip.start)
    return n === 1 ? 'Day before the trip' : `${n} days before the trip`
  }
  if (day > trip.end) {
    const n = daysFrom(trip.end, day)
    return n === 1 ? 'Day after the trip' : `${n} days after the trip`
  }
  return ''
}

// In the Day field: "Day before", "Day 1" … "Day 4", "Day after"
export function rideDayName(day: string, trip: TripDays): string {
  const travel = travelDayText(day, trip)
  return travel ? travel.replace(' the trip', '') : `Day ${daysFrom(trip.start, day) + 1}`
}

// By day and time; rides without a time come first on their day
export const byDate = (list: Transport[]) =>
  [...list].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
