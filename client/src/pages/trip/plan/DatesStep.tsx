import { useId, useMemo, useState, type ReactNode } from 'react'
import type { DateRange, Member } from '@shared/types'
import { cn } from '../../../lib/cn'
import {
  addDays, dayKey, dayLabel, daysIn, fits, leadingRange, monthGrid, monthName, names, rangeText, votesText, windowMonths,
} from '../../../lib/plan'
import { Avatar, Button, ConfirmModal, Modal } from '../../../components/ui'
import { MAX_WINDOW_MONTHS, monthsBetween, nextMonths } from '../../../lib/months'
import { ItineraryIcon } from '../../../components/layout/icons'
import { StepCard } from './StepGuide'
import type { StepProps } from './step'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
// The longest trip the organiser can set with + (the server allows up to 90 days)
const MAX_DAYS = 30
const daysText = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

// Step 2 from the mockups. In the old app these were two phases on separate screens: first everyone marked days,
// then the organiser computed the free windows and the group voted. Now the calendar and the windows are side by side,
// and the calendar shows at once which days are free for everyone. The phases on the server stay the same.
export default function DatesStep(props: StepProps) {
  const { state, isOrganiser, organiser } = props
  const done = state.members.filter(m => state.readyUserIds.includes(m.userId))
  // While voting, the avatars show who has voted for a window instead of who is done marking days
  const voting = state.phase === 'date_vote'
  const counted = voting ? state.members.filter(m => state.dateRanges.some(r => r.voterIds.includes(m.userId))) : done
  const notYet = state.members.filter(m => !counted.includes(m))

  // Old trips may have no months yet; the organiser chooses them first
  if (!state.tripWindowStart || !state.tripWindowEnd) return <ChooseMonths {...props} />

  return (
    <section aria-label="Dates" className="flex flex-1 flex-col gap-4 lg:min-h-0">
      {/* Two steps in one view: Availability (everyone marks the days they can't travel) and Dates (the vote) */}
      <StepCard
        step={state.phase === 'date_vote' ? 3 : 2}
        back={props.back}
        agreed={[state.approvedDest, 'Everyone is done']}
        title={state.phase === 'date_vote' ? 'Vote for your dates' : "Mark the days you can't travel"}
      >
        {state.phase === 'date_vote'
          ? `Vote for one window. ${isOrganiser ? 'You confirm' : `${organiser} confirms`} the dates.`
          : `Tap them in the calendar, then press I'm done under it.`}
      </StepCard>

      {/* The same layout as the Itinerary: the calendar on the left, the free windows on the right (on phones below).
          On a computer both fill the rest of the window (at least the height of the calendar), and the free windows
          scroll when there are more than fit: the right column takes no height of its own (h-0) and fills the row. */}
      <div className="flex flex-col gap-8 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[minmax(0,1fr)] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Calendar {...props} />
        {/* One white card, as high as the calendar: the free windows, and under a line who is done and the buttons */}
        <div className="flex flex-col gap-4 rounded-xl bg-white p-4 shadow-card lg:h-0 lg:min-h-full lg:p-5">
          <FreeWindows {...props} whoDone={
          // One row: everyone's avatar (a green tick on those who are done, faded for the others), then the count
          <section aria-label="Who is done" className="flex min-w-0 items-center gap-2.5">
            <ul className="flex shrink-0 -space-x-1.5">
              {state.members.map(m => {
                const ready = counted.includes(m)
                return (
                  <li key={m.userId} title={`${m.username}${ready ? ', done' : ', not done yet'}`} className={cn('relative rounded-full ring-2 ring-white', !ready && 'opacity-40')}>
                    <Avatar name={m.username} color={m.color} photo={m.photo} size="sm" />
                    {ready && (
                      <span aria-hidden="true" className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-success text-[9px] font-extrabold text-white ring-2 ring-white">✓</span>
                    )}
                  </li>
                )
              })}
            </ul>
            <div className="flex min-w-0 flex-col text-sm leading-tight">
              <h3 className="font-extrabold">{counted.length} of {state.members.length} {voting ? 'voted' : 'done'}</h3>
              {notYet.length > 0 && <span className="truncate text-xs text-muted">Waiting for: {names(notYet)}</span>}
            </div>
          </section>
          } />
        </div>
      </div>
    </section>
  )
}

// The trip's months, one at a time, drawn like the calendar in the Itinerary but smaller. Tapping a day marks or
// unmarks it as a day the user cannot travel. The days show the whole group, the way the Itinerary shows the days
// of the trip: everyone is free (a dark number under a blue line), someone else can't (greyed out, with a dot in the
// colour of each of them), or you can't (filled dark).
function Calendar({ plan, state, me, isOrganiser }: StepProps) {
  const imDone = state.readyUserIds.includes(me)
  const [changing, setChanging] = useState(false)
  const months = useMemo(() => windowMonths(state.tripWindowStart!, state.tripWindowEnd!), [state.tripWindowStart, state.tripWindowEnd])
  const [index, setIndex] = useState(0)
  const month = months[Math.min(index, months.length - 1)]
  const today = dayKey(new Date())

  const mine = useMemo(() => new Set(state.availability.find(a => a.userId === me)?.unavailableDates ?? []), [state.availability, me])
  // Day → the other members who cannot travel then (members only: someone who left does not count)
  const others = useMemo(() => {
    const map = new Map<string, { username: string; color: string }[]>()
    for (const a of state.availability) {
      if (a.userId === me || !state.members.some(m => m.userId === a.userId)) continue
      for (const d of a.unavailableDates) map.set(d, [...(map.get(d) ?? []), { username: a.username, color: a.color }])
    }
    return map
  }, [state.availability, state.members, me])

  function toggle(day: string) {
    const next = new Set(mine)
    if (next.has(day)) next.delete(day)
    else next.add(day)
    plan.setUnavailable([...next].sort())
  }

  return (
    // A white card like a calendar in any app: a rounded tile for each day
    <div className="flex min-w-0 flex-col gap-3 rounded-xl bg-white p-4 shadow-card lg:min-h-0 lg:p-5">
      <div className="flex items-center gap-1">
        <p className="flex-1 text-lg font-extrabold">{monthName.format(new Date(month + '-15T12:00:00'))}</p>
        {/* A light blue button with a calendar, so the organiser sees it (a text link was missed). Only while the group
            marks days: once the free windows are found, the months stay. Phones have room only for "Months". */}
        {isOrganiser && state.phase === 'calendar' && (
          <Button variant="soft" size="sm" aria-label="Change months" onClick={() => setChanging(true)} className="mr-1 shrink-0 gap-1.5 px-3 [&_svg]:size-4">
            <ItineraryIcon /><span aria-hidden="true" className="sm:hidden">Months</span><span aria-hidden="true" className="hidden sm:inline">Change months</span>
          </Button>
        )}
        {months.length > 1 && (
          <>
            <MonthButton label="Previous month" disabled={index === 0} onClick={() => setIndex(i => i - 1)} path="M15 18l-6-6 6-6" />
            <MonthButton label="Next month" disabled={index >= months.length - 1} onClick={() => setIndex(i => i + 1)} path="M9 18l6-6-6-6" />
          </>
        )}
      </div>
      <div aria-hidden="true" className="grid grid-cols-7 gap-1.5">
        {WEEKDAYS.map(d => <span key={d} className="text-center text-2xs font-bold tracking-wider text-muted uppercase">{d}</span>)}
      </div>
      {/* On a computer the tiles share the height that is left, so the step always fits in the window without scrolling */}
      <div role="group" aria-label="Days of the month" className="grid grid-cols-7 gap-1.5 lg:min-h-0 lg:flex-1 lg:auto-rows-[minmax(0,3.25rem)] lg:content-start">
        {monthGrid(month).map((day, i) => {
          if (!day) return <span key={`blank-${i}`} />
          const past = day < today
          const busy = others.get(day)
          const who = busy && names(busy)
          const status = mine.has(day) ? 'you can\'t travel' : busy ? `${who} can't travel` : 'everyone is free'
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              aria-pressed={mine.has(day)}
              aria-label={`${dayLabel(day)}, ${past ? 'in the past' : status}`}
              title={who ? `${who} can't travel` : undefined}
              disabled={past}
              onClick={() => toggle(day)}
              className={cn(
                'relative flex h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md text-center transition-colors lg:h-auto',
                'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-sommet',
                past ? 'text-faint/60'
                : mine.has(day) ? 'bg-roche text-white'
                : busy ? 'bg-chemin-light text-chemin-dark hover:bg-chemin-line/60'
                : 'bg-canvas text-roche hover:bg-ciel-light',
                day === today && 'ring-2 ring-sommet ring-inset',
              )}
            >
              <span className="text-sm font-bold">{Number(day.slice(8))}</span>
              {/* A dot in the colour of each other member who can't travel that day */}
              {busy && !past && (
                <span aria-hidden="true" className="flex gap-0.5">
                  {busy.slice(0, 4).map(b => <span key={b.username} className="size-1 rounded-full" style={{ backgroundColor: b.color }} />)}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {/* One row under the days: what the colours mean on the left, and on the right "I'm done", where you finish
          marking them (from the usability test on 6 Dec: in the step card at the top it was a small pill that the
          tester did not notice). Black like every main button while you are marking, green with a tick once you are
          done; a tap takes it back. Gone while the group votes. On a narrow phone the button wraps under the colours. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line pt-3">
        <div className="flex flex-wrap gap-3 text-xs text-subtle lg:gap-4">
          <Legend sample={<span className="size-3.5 rounded-[4px] bg-roche" />}>You can't</Legend>
          <Legend sample={<span className="size-3.5 rounded-[4px] bg-chemin-light ring-1 ring-chemin-line ring-inset" />}>Someone can't</Legend>
          <Legend sample={<span className="size-3.5 rounded-[4px] bg-canvas ring-1 ring-line-strong ring-inset" />}>Everyone free</Legend>
        </div>
        {state.phase === 'calendar' && (
          <Button
            size="sm"
            aria-pressed={imDone}
            onClick={() => plan.setDone(!imDone)}
            className={cn('ml-auto shrink-0 gap-2', imDone && 'bg-success hover:bg-success/90')}
          >
            <span aria-hidden="true" className={cn('flex size-4.5 items-center justify-center rounded-full', imDone ? 'bg-white text-success' : 'ring-2 ring-white/60 ring-inset [&>svg]:hidden')}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            I'm done
          </Button>
        )}
      </div>
      <Modal open={changing} onClose={() => setChanging(false)} title="Change the months">
        {changing && <ChangeMonths plan={plan} state={state} onClose={() => setChanging(false)} />}
      </Modal>
    </div>
  )
}

// A round − or + next to the trip length
function StepButton({ label, disabled, onClick, path }: { label: string; disabled: boolean; onClick: () => void; path: string }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="flex size-7 items-center justify-center rounded-full bg-white text-roche shadow-card hover:bg-ciel-light disabled:opacity-40">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d={path} /></svg>
    </button>
  )
}

function MonthButton({ label, disabled, onClick, path }: { label: string; disabled: boolean; onClick: () => void; path: string }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="flex size-9 items-center justify-center rounded-md text-subtle hover:bg-canvas disabled:opacity-35">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
    </button>
  )
}

// A small sample of how the calendar shows a kind of day, and its name
function Legend({ sample, children }: { sample: ReactNode; children: string }) {
  return <span className="flex items-center gap-1.5"><span aria-hidden="true" className="flex">{sample}</span>{children}</span>
}

// "Free for everyone": the windows the organiser found, the trip length and the votes
// `whoDone` (the avatars) and the organiser's buttons sit at the bottom of the card, under a line.
function FreeWindows({ plan, state, me, isOrganiser, organiser, whoDone }: StepProps & { whoDone: ReactNode }) {
  const [confirming, setConfirming] = useState<number | null>(null)
  const [asking, setAsking] = useState(false)
  // The length the organiser just tapped, shown until the server sends it back. Without it, a second tap before
  // the answer counts from the old length, and quick taps on + get lost (5 taps became 3 days in a test).
  const [tapped, setTapped] = useState<number | null>(null)
  if (tapped !== null && state.tripDuration === tapped) setTapped(null)
  // Starts on 1 day instead of an empty "Length" (from the usability test on 6 Dec); the server counts a trip
  // without a length as 1 day too, when it finds the free windows and when the dates are confirmed
  const tripDays = tapped ?? state.tripDuration ?? 1
  const setLength = (days: number) => { setTapped(days); plan.setLength(days) }
  const top = leadingRange(state.dateRanges, tripDays)
  // Someone who has not marked anything looks free on every day, so the organiser is asked first
  // while anyone has not pressed "I'm done" yet
  const waiting = state.members.filter(m => !state.readyUserIds.includes(m.userId))
  const findFreeDates = () => (waiting.length ? setAsking(true) : plan.findFreeDates())

  return (
    <section aria-labelledby="free-title" className="flex flex-col gap-3 lg:min-h-0 lg:flex-1">
      {/* The title, and on the right of it the trip length: − and + for the organiser, the number for the others */}
      <div className="flex items-center justify-between gap-2">
        <h3 id="free-title" className="font-extrabold">Free for everyone</h3>
        {isOrganiser ? (
          <div role="group" aria-label="Trip length" title="Trip length" className="flex items-center gap-1 rounded-full bg-canvas p-1 text-sm">
            <StepButton label="Shorter trip" disabled={tripDays <= 1} onClick={() => setLength(tripDays - 1)} path="M5 12h14" />
            <span aria-live="polite" className="min-w-14 text-center font-bold">{daysText(tripDays)}</span>
            <StepButton label="Longer trip" disabled={tripDays >= MAX_DAYS} onClick={() => setLength(tripDays + 1)} path="M12 5v14M5 12h14" />
          </div>
        ) : <span className="text-sm text-muted"><span className="sr-only">Trip length: </span><strong className="text-roche">{daysText(tripDays)}</strong></span>}
      </div>

      {state.phase === 'calendar' ? (
        // Until the windows are found: a picture of what comes here
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-4 text-center">
          <span aria-hidden="true" className="flex size-12 items-center justify-center rounded-full bg-ciel-light text-sommet">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4" /></svg>
          </span>
          <p className="text-sm text-muted">{isOrganiser ? 'Free windows show up here.' : `Free windows show up here when ${organiser} looks for them.`}</p>
        </div>
      ) : (
        <>
          <div aria-label="Free windows" role="group" className="relative flex flex-col gap-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:[&>*]:shrink-0">
            {state.dateRanges.map((r, i) => (
              <WindowRow key={`${r.start}-${r.end}`} range={r} members={state.members} mine={r.voterIds.includes(me)} tripDays={tripDays} onVote={() => plan.voteRange(i)} />
            ))}
            {!state.dateRanges.length && (
              <p className="rounded-md bg-canvas p-3.5 text-sm text-subtle">
                There is no window when everyone is free for {daysText(tripDays)}. Change your days{isOrganiser ? ', or choose a shorter trip and look again' : ''}.
              </p>
            )}
          </div>
        </>
      )}

      {/* Under the line. Marking days: who is done on the left, Find free dates on the right.
          Voting: who has voted, and under it the organiser's two buttons, always both, so nothing moves when the
          first vote comes in (Confirm waits, greyed out, until a window has a vote). */}
      {state.phase === 'calendar' ? (
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
          <div className="min-w-0 flex-1">{whoDone}</div>
          {isOrganiser && <Button size="sm" onClick={findFreeDates} className="shrink-0">Find free dates</Button>}
        </div>
      ) : (
        <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
          {whoDone}
          {isOrganiser && (
            <div className="grid grid-cols-[auto_1fr] gap-2">
              <Button variant="secondary" size="sm" onClick={findFreeDates}>Find again</Button>
              <Button size="sm" disabled={top < 0} onClick={() => setConfirming(top)} className="min-w-0">
                <span className="truncate">{top >= 0 ? `Confirm ${rangeText(state.dateRanges[top].start, state.dateRanges[top].end)}` : 'Confirm dates'}</span>
              </Button>
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={asking}
        onClose={() => setAsking(false)}
        title="Find free dates now?"
        text={`${names(waiting)} ${waiting.length === 1 ? "hasn't" : "haven't"} pressed I'm done yet. Until they mark their days, they count as free on every day, so the dates may not work for them.`}
        confirm="Find free dates"
        tone="primary"
        onConfirm={() => { plan.findFreeDates(); setAsking(false) }}
      />

      {confirming !== null && state.dateRanges[confirming] && (
        <ConfirmDates
          range={state.dateRanges[confirming]}
          tripDays={tripDays}
          onClose={() => setConfirming(null)}
          onConfirm={start => { plan.confirmRange(confirming, start); setConfirming(null) }}
        />
      )}
    </section>
  )
}

// One free window. Under the dates the avatars of who voted for it, then "2 votes" (from the usability test on 6 Dec:
// only the number did not say who). The names are in the tooltip and for screen readers, so the row stays short.
// Members who left are not counted.
function WindowRow({ range: r, members, mine, tripDays, onVote }: {
  range: DateRange; members: Member[]; mine: boolean; tripDays: number; onVote: () => void
}) {
  const ok = fits(r, tripDays)
  const length = daysIn(r.start, r.end)
  const voters = members.filter(m => r.voterIds.includes(m.userId))
  const who = names(voters.map(v => ({ username: v.username.split(' ')[0] })))
  return (
    <div className={cn('flex items-center gap-2.5 rounded-md py-2 pr-2 pl-3', mine ? 'bg-ciel-light' : 'bg-canvas', !ok && 'opacity-60')}>
      <div className="flex min-w-0 flex-1 flex-col">
        <strong className="truncate text-sm">{rangeText(r.start, r.end)}</strong>
        {ok ? (
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
            <span className="shrink-0">{daysText(length)} ·</span>
            {voters.length > 0 && (
              // The names show at once in a small dark bubble next to the avatars on hover (next to, not above, because the list of windows scrolls and
              // would cut off a bubble above the first one) (the browser's own title tooltip
              // waits about two seconds); the avatars ignore the mouse, so their own titles do not pop up as well
              <span aria-hidden="true" className="group relative flex shrink-0 -space-x-1">
                {voters.slice(0, 4).map(v => <Avatar key={v.userId} name={v.username} color={v.color} photo={v.photo} size="xs" className="pointer-events-none size-4.5 text-[9px] ring-1 ring-white" />)}
                {voters.length > 4 && <span className="flex size-4.5 items-center justify-center rounded-full bg-line text-[9px] font-bold text-subtle ring-1 ring-white">+{voters.length - 4}</span>}
                <span className="pointer-events-none absolute top-1/2 left-full z-10 ml-1.5 -translate-y-1/2 rounded-md bg-roche px-2 py-1 text-xs font-semibold whitespace-nowrap text-white opacity-0 shadow-float transition-opacity duration-100 group-hover:opacity-100">
                  {who} voted
                </span>
              </span>
            )}
            <span className="truncate">{votesText(voters.length)}{voters.length > 0 && <span className="sr-only">: {who}</span>}</span>
          </span>
        ) : <span className="text-xs text-muted">Too short for {daysText(tripDays)}</span>}
      </div>
      {ok && (
        <Button size="sm" variant={mine ? 'primary' : 'secondary'} aria-pressed={mine} onClick={onVote} aria-label={`${mine ? 'Your vote' : 'Vote for'} ${rangeText(r.start, r.end)}`} className="min-h-8 shrink-0 px-3 text-xs lg:min-h-8 lg:px-3">
          {mine ? 'Your vote' : 'Vote'}
        </Button>
      )}
    </div>
  )
}

// The organiser confirms the dates. A window longer than the trip lets them choose the first day.
function ConfirmDates({ range, tripDays, onClose, onConfirm }: {
  range: DateRange; tripDays: number; onClose: () => void; onConfirm: (start: string) => void
}) {
  const days = tripDays
  const starts = Array.from({ length: daysIn(range.start, range.end) - days + 1 }, (_, i) => addDays(range.start, i))
  const [start, setStart] = useState(starts[0])
  return (
    <ConfirmModal
      open
      onClose={onClose}
      title="Confirm the trip dates?"
      text={starts.length > 1
        ? `Everyone is free from ${rangeText(range.start, range.end)}. Choose when the ${days}-day trip starts.`
        : `The trip will be ${rangeText(start, addDays(start, days - 1))}. After this the group plans stays and activities.`}
      confirm="Confirm dates"
      tone="primary"
      onConfirm={() => onConfirm(start)}
    >
      {starts.length > 1 && (
        <div className="flex flex-col gap-2">
          <label htmlFor="trip-start" className="text-sm font-bold">Trip dates</label>
          <select id="trip-start" value={start} onChange={e => setStart(e.target.value)} className="select rounded-md border border-line-strong bg-white py-3 pl-3.5 text-base text-roche">
            {starts.map(s => <option key={s} value={s}>{rangeText(s, addDays(s, days - 1))}</option>)}
          </select>
        </div>
      )}
    </ConfirmModal>
  )
}

// The From and To months, as on the New trip screen: from this month, at most 12 months in total
function MonthFields({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const id = useId()
  const options = useMemo(() => nextMonths(24), [])
  const toOptions = options.filter(o => o.value >= from && monthsBetween(from, o.value) <= MAX_WINDOW_MONTHS)
  const changeFrom = (value: string) => onChange(value, to < value || monthsBetween(value, to) > MAX_WINDOW_MONTHS ? value : to)
  return (
    <div className="flex gap-2.5">
      {[
        { label: 'From', value: from, set: changeFrom, list: options },
        { label: 'To', value: to, set: (v: string) => onChange(from, v), list: toOptions },
      ].map(f => (
        <div key={f.label} className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor={`${id}-${f.label}`} className="text-sm font-bold">{f.label}</label>
          <select id={`${id}-${f.label}`} value={f.value} onChange={e => f.set(e.target.value)} className="select rounded-md border border-line-strong bg-white py-2.5 pl-3 text-base text-roche">
            {f.list.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      ))}
    </div>
  )
}

// Trips from the old app can start without months. The organiser chooses them, as on the New trip screen.
function ChooseMonths({ plan, isOrganiser, organiser }: StepProps) {
  const options = useMemo(() => nextMonths(3), [])
  const [from, setFrom] = useState(options[1].value)
  const [to, setTo] = useState(options[2].value)
  const [error, setError] = useState('')

  if (!isOrganiser) return <p className="rounded-lg bg-white p-4 shadow-card text-sm text-subtle">{organiser} chooses the months the trip could happen in first.</p>
  return (
    <section aria-labelledby="months-title" className="flex flex-col gap-3 rounded-lg bg-white p-4 shadow-card">
      <h2 id="months-title" className="text-lg font-extrabold">Which months could work?</h2>
      <MonthFields from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t) }} />
      {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
      <Button onClick={async () => setError(await plan.setWindow(from, to) ?? '')}>Save months</Button>
    </section>
  )
}

// The organiser changes the months while the group marks days (not later: the free windows are found from them).
// Days marked outside the new months are removed; with new days added, everyone presses "I'm done" again.
function ChangeMonths({ plan, state, onClose }: Pick<StepProps, 'plan' | 'state'> & { onClose: () => void }) {
  const [from, setFrom] = useState(state.tripWindowStart!.slice(0, 7))
  const [to, setTo] = useState(state.tripWindowEnd!.slice(0, 7))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const unchanged = from === state.tripWindowStart!.slice(0, 7) && to === state.tripWindowEnd!.slice(0, 7)

  async function save() {
    setBusy(true)
    const problem = await plan.setWindow(from, to)
    setBusy(false)
    if (problem) return setError(problem)
    onClose()
  }

  return (
    <div className="flex flex-col gap-4">
      <MonthFields from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); setError('') }} />
      <p className="text-sm text-subtle">
        Days marked outside these months are removed. If you add months, everyone checks the new days and presses I'm done again.
      </p>
      {error && <p role="alert" className="rounded-md bg-danger-light px-4 py-3 text-sm font-semibold text-danger">{error}</p>}
      <div className="grid grid-cols-2 gap-2.5">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button onClick={save} disabled={busy || unchanged}>{busy ? 'Saving…' : 'Save months'}</Button>
      </div>
    </div>
  )
}
