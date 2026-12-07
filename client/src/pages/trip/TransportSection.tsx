import { useId, useState, type FormEvent, type ReactNode } from 'react'
import type { Transport, TransportInput, TransportKind, TripState } from '@shared/types'
import { useAuth } from '../../auth/useAuth'
import { Button, Input, Modal, useToast } from '../../components/ui'
import { EditIcon, PlusIcon } from '../../components/layout/icons'
import { formatMoney, parseAmount } from '../../lib/budget'
import { useCurrencies, useFxRates } from '../../lib/currencies'
import { cn } from '../../lib/cn'
import type { TripPlan } from '../../socket/useTripPlan'
import ExpenseDialog, { type ExpenseDraft } from './budget/ExpenseDialog'
import { shortDayText } from './stayFormat'
import EmptyGuide from './EmptyGuide'
import { byDate, KINDS, kindLabel, nextDay, rideDayName, rideDays, route, times, travelDayText } from './transportFormat'

type TripDays = { start: string; end: string }

// Line icons in the style of components/layout/icons.tsx
const svg = {
  width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true,
} as const
const ICONS: Record<TransportKind, ReactNode> = {
  flight: <svg {...svg}><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" /></svg>,
  train: <svg {...svg}><path d="M8 3.1V7a4 4 0 0 0 8 0V3.1M9 15l-1-1M15 15l1-1M8 19l-2 3M16 19l2 3" /><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5z" /></svg>,
  bus: <svg {...svg}><path d="M8 6v6M15 6v6M2 12h19.6M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2s-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3M9 18h5" /><circle cx="7" cy="18" r="2" /><circle cx="16" cy="18" r="2" /></svg>,
  car: <svg {...svg}><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2M9 17h6" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></svg>,
}
export const TransportIcon = ({ kind }: { kind: TransportKind }) => <>{ICONS[kind]}</>

// The Transport tab: how the group gets there, around and home. Each ride has a day of the trip or a travel day just before or after it,
// so it also shows in the Itinerary; its price can go into the budget with "Add to budget".
export function TransportList({ plan, state, tripDays }: { plan: TripPlan; state: TripState; tripDays: TripDays }) {
  const { user } = useAuth()
  const fx = useFxRates()
  // null: closed; 'new': a new ride; or the ride being changed
  const [editing, setEditing] = useState<Transport | 'new' | null>(null)
  const [toBudget, setToBudget] = useState<ExpenseDraft | null>(null)
  if (!user) return null
  const list = byDate(state.transports ?? [])
  const canChange = (t: Transport) => t.userId === user._id || state.adminUserId === user._id
  const inBudget = (t: Transport) => !!t.expenseId && state.expenses.some(e => e._id === t.expenseId)

  return (
    <section aria-labelledby="transport-title" className="flex w-full flex-col gap-4">
      {/* The tab in the menu already says where we are, so the title is only for screen readers */}
      <h2 id="transport-title" className="sr-only">Transport</h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Flights, trains, buses and cars. Each one shows on its day in the Itinerary.</p>
        <Button size="sm" onClick={() => setEditing('new')} className="shrink-0"><PlusIcon />Add transport</Button>
      </div>

      {list.length === 0 ? (
        <EmptyGuide
          icon={<TransportIcon kind="flight" />} label="No transport yet"
          title="No transport yet."
          text="Add how the group gets there and around."
          steps={[
            { title: 'Add a ride', text: 'Flight, train, bus or car' },
            { title: 'See it on its day', text: 'In the Itinerary' },
            { title: 'Add it to the budget', text: 'With its price' },
          ]}
        />
      ) : (
        <ul aria-label="Transport" className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map(t => (
            <li key={t._id} className="group flex min-w-0 gap-3 rounded-lg bg-white p-4 shadow-card">
              <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-sm bg-ciel-light text-sommet">
                <TransportIcon kind={t.kind} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <strong className="wrap-anywhere">{route(t)}</strong>
                <span className="text-sm text-muted">
                  {kindLabel(t.kind)} · {shortDayText(t.date)}{travelDayText(t.date, tripDays) && ` · ${travelDayText(t.date, tripDays)}`}{t.time && ` · ${times(t)}`}
                  {t.price && <> · <span className="font-semibold text-roche">{formatMoney(t.price.amount, t.price.currency)}</span></>}
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold">
                  {t.link && <a href={t.link} target="_blank" rel="noopener noreferrer">Open booking</a>}
                  {t.price && (inBudget(t)
                    ? <span className="text-success">In the budget ✓</span>
                    : (
                      <button
                        type="button"
                        onClick={() => setToBudget({ description: `${kindLabel(t.kind)} ${route(t)}`, amount: t.price!.amount, currency: t.price!.currency, transportId: t._id })}
                        className="text-sommet hover:text-sommet-dark"
                      >
                        Add to budget
                      </button>
                    ))}
                </span>
              </div>
              {canChange(t) && (
                <button
                  type="button"
                  onClick={() => setEditing(t)}
                  aria-label={`Change ${route(t)}`}
                  className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-md text-subtle hover:bg-canvas hover:text-roche"
                >
                  <EditIcon />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <TransportModal
        key={editing === null ? 'none' : editing === 'new' ? 'new' : editing._id}
        editing={editing}
        plan={plan}
        tripDays={tripDays}
        currency={state.currency}
        onClose={() => setEditing(null)}
      />
      <ExpenseDialog
        open={toBudget !== null}
        onClose={() => setToBudget(null)}
        initial={toBudget ?? undefined}
        plan={plan}
        state={state}
        me={user._id}
        rates={fx?.rates ?? {}}
      />
    </section>
  )
}

// One ride on the dark day card of the Itinerary, above the day's activities
export function TransportOnDay({ transport: t }: { transport: Transport }) {
  const body = (
    <>
      <span className="w-11 shrink-0 pt-px text-sm font-bold text-ciel tabular-nums">{t.time || '—'}</span>
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-ciel/15 text-ciel"><TransportIcon kind={t.kind} /></span>
      <span className="flex min-w-0 flex-1 flex-col">
        <strong className="wrap-anywhere">{route(t)}</strong>
        <span className="text-xs text-white/70">
          {kindLabel(t.kind)}{t.time && t.arriveTime && ` · arrives ${t.arriveTime}${nextDay(t) ? ' next day' : ''}`}{t.link && ' · open booking'}
        </span>
      </span>
    </>
  )
  const cls = 'flex items-center gap-3 rounded-xl bg-white/10 py-2.5 pr-3.5 pl-3.5 text-white'
  return t.link
    ? <a href={t.link} target="_blank" rel="noopener noreferrer" className={cn(cls, 'hover:bg-white/15 hover:text-white')}>{body}</a>
    : <div className={cls}>{body}</div>
}

const DAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const field = cn(
  'w-full min-w-0 appearance-none rounded-md border border-line-strong bg-white px-4 py-3 text-base text-roche lg:py-2.5',
  'focus:border-sommet focus:ring-1 focus:ring-sommet focus:outline-none',
)

// Add or change a ride: what, from → to, the day of the trip, when it leaves and arrives, the booking link and the price
function TransportModal({ editing, plan, tripDays, currency: groupCurrency, onClose }: {
  editing: Transport | 'new' | null; plan: TripPlan; tripDays: TripDays; currency: string; onClose: () => void
}) {
  const toast = useToast()
  const { options } = useCurrencies()
  const currencyId = useId()
  const old = editing && editing !== 'new' ? editing : null
  // The trip's days, and travel days just before and after it (a long flight the day before)
  const days = rideDays(tripDays)
  const [kind, setKind] = useState<TransportKind>(old?.kind ?? 'flight')
  const [from, setFrom] = useState(old?.from ?? '')
  const [to, setTo] = useState(old?.to ?? '')
  const [date, setDate] = useState(old?.date ?? tripDays.start)
  const [time, setTime] = useState(old?.time ?? '')
  const [arriveTime, setArriveTime] = useState(old?.arriveTime ?? '')
  const [link, setLink] = useState(old?.link ?? '')
  const [priceText, setPriceText] = useState(old?.price ? String(old.price.amount) : '')
  const [currency, setCurrency] = useState(old?.price?.currency ?? groupCurrency)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(job: () => Promise<string | null>, done: string) {
    setBusy(true)
    setError('')
    const problem = await job()
    setBusy(false)
    if (problem) return setError(problem)
    toast(done)
    onClose()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const amount = parseAmount(priceText)
    if (priceText.trim() && !(amount > 0)) return setError('Please enter a price above zero, or leave it empty')
    const input: TransportInput = { kind, from, to, date, time, arriveTime, link, price: priceText.trim() ? { amount, currency } : null }
    run(() => (old ? plan.editTransport(old._id, input) : plan.addTransport(input)), old ? 'Transport saved' : 'Transport added')
  }

  return (
    <Modal open={editing !== null} onClose={onClose} title={old ? 'Change transport' : 'Add transport'}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Kind of transport" className="grid grid-cols-4 gap-2">
          {KINDS.map(k => (
            <button
              key={k.kind}
              type="button"
              role="radio"
              aria-checked={kind === k.kind}
              onClick={() => setKind(k.kind)}
              className={cn(
                'flex flex-col items-center gap-1 rounded-md border py-2.5 text-sm font-semibold',
                kind === k.kind ? 'border-sommet bg-ciel-light text-sommet' : 'border-line-strong bg-white text-subtle hover:bg-canvas',
              )}
            >
              <TransportIcon kind={k.kind} />{k.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input label="From" placeholder="e.g. Copenhagen" maxLength={60} required autoComplete="off" value={from} onChange={e => setFrom(e.target.value)} />
          <Input label="To" placeholder="e.g. Denpasar" maxLength={60} required autoComplete="off" value={to} onChange={e => setTo(e.target.value)} />
        </div>
        <label className="flex min-w-0 flex-col gap-2">
          <span className="text-sm font-bold">Day</span>
          <select value={date} onChange={e => setDate(e.target.value)} className={field}>
            {days.map(d => <option key={d} value={d}>{rideDayName(d, tripDays)} · {DAY.format(new Date(d + 'T12:00:00Z'))}</option>)}
          </select>
        </label>
        {/* An arrival earlier than the departure is read as the next day, e.g. a night flight */}
        <div className="grid grid-cols-2 gap-3">
          <Input label="Departure" type="time" value={time} onChange={e => setTime(e.target.value)} />
          <Input label="Arrival" type="time" value={arriveTime} onChange={e => setArriveTime(e.target.value)} hint={arriveTime && time && arriveTime < time ? 'The next day.' : undefined} />
        </div>
        <Input label="Booking link" placeholder="Optional" type="url" inputMode="url" autoComplete="off" value={link} onChange={e => setLink(e.target.value)} />
        <div className="flex gap-2.5">
          <div className="min-w-0 flex-[2_1_0]">
            <Input label="Price" placeholder="Optional" inputMode="decimal" autoComplete="off" value={priceText} onChange={e => setPriceText(e.target.value)} hint="For the whole group." />
          </div>
          <div className="flex min-w-0 flex-[1_1_0] flex-col gap-2">
            <label htmlFor={currencyId} className="text-sm font-bold">Currency</label>
            <select id={currencyId} value={currency} onChange={e => setCurrency(e.target.value)} className={field}>
              {options.map(c => <option key={c.code} value={c.code} title={c.label}>{c.code}</option>)}
            </select>
          </div>
        </div>
        {error && <p role="alert" className="rounded-md bg-danger-light px-4 py-3 text-sm font-semibold text-danger">{error}</p>}
        <div className="mt-1 flex items-center gap-2">
          {old && (
            <Button type="button" variant="dangerOutline" disabled={busy} onClick={() => run(() => plan.removeTransport(old._id), 'Transport removed')} className="mr-auto">
              Remove
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={onClose} className={cn(!old && 'ml-auto')}>Cancel</Button>
          <Button type="submit" disabled={busy || !from.trim() || !to.trim()}>{busy ? 'Saving…' : old ? 'Save' : 'Add'}</Button>
        </div>
      </form>
    </Modal>
  )
}
