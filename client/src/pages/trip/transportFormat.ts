import type { Transport, TransportKind } from '@shared/types'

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

// By day and time; rides without a time come first on their day
export const byDate = (list: Transport[]) =>
  [...list].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
