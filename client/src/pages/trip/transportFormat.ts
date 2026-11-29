import type { Transport, TransportKind } from '@shared/types'

// How a ride is written, on the Stays tab and in the Itinerary (TransportSection.tsx)

export const KINDS: { kind: TransportKind; label: string }[] = [
  { kind: 'flight', label: 'Flight' }, { kind: 'train', label: 'Train' }, { kind: 'bus', label: 'Bus' }, { kind: 'car', label: 'Car' },
]
export const kindLabel = (k: TransportKind) => KINDS.find(x => x.kind === k)!.label

// "Copenhagen → Denpasar"
export const route = (t: Transport) => `${t.from} → ${t.to}`

// By day and time; rides without a time come first on their day
export const byDate = (list: Transport[]) =>
  [...list].sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
