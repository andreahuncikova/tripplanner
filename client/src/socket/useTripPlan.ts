import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ActivityInput, ActivityResult, ExpenseInput, ExpenseResult, PaymentResult, TransportInput, TransportResult, TripState, WindowResult } from '@shared/types'
import { useAuth } from '../auth/useAuth'
import { useSocket } from './useSocket'

export interface TripPlan {
  // The whole trip as the server sends it; null while it loads
  state: TripState | null
  suggest: (name: string) => void
  vote: (destinationId: string) => void
  approve: (destinationId: string) => void
  removeDestination: (destinationId: string) => void
  // All the days the user cannot travel, as "YYYY-MM-DD"
  setUnavailable: (days: string[]) => void
  setDone: (done: boolean) => void
  // The months the trip could happen in, "YYYY-MM"; resolves with an error message, or null when saved
  setWindow: (fromMonth: string, toMonth: string) => Promise<string | null>
  setLength: (days: number) => void
  findFreeDates: () => void
  voteRange: (index: number) => void
  confirmRange: (index: number, start: string) => void
  back: () => void
  // Resolves with an error message, or null when the expense was saved
  addExpense: (expense: ExpenseInput) => Promise<string | null>
  // Only for the person who added the expense; the server checks it too
  editExpense: (id: string, expense: ExpenseInput) => Promise<string | null>
  removeExpense: (id: string) => Promise<string | null>
  // The itinerary. Every member adds; only who added an activity, or the organiser, changes or removes it.
  addActivity: (activity: ActivityInput) => Promise<string | null>
  editActivity: (id: string, activity: ActivityInput) => Promise<string | null>
  removeActivity: (id: string) => Promise<string | null>
  // Settle up: "I have paid" for the user's own debt, Confirm and "Not received" for money they got, Undo for their own
  markPaid: (toUserId: string, amount: number) => Promise<string | null>
  confirmPayment: (id: string) => Promise<string | null>
  removePayment: (id: string) => Promise<string | null>
  // Transport on the Stays tab; only who added it, or the organiser, changes or removes it
  addTransport: (transport: TransportInput) => Promise<string | null>
  editTransport: (id: string, transport: TransportInput) => Promise<string | null>
  removeTransport: (id: string) => Promise<string | null>
}

// How long we wait for the server to save an expense
const SAVE_TIMEOUT_MS = 10_000

// The planning steps of the trip that useJoinTrip() opened: destinations, marked days, free windows and votes.
// Kept in TripLayout like the chat, so nothing is missed while another tab is open.
// The server sends the whole trip after most changes, and smaller updates for suggestions, marked days and date votes.
export function useTripPlan(code: string): TripPlan {
  const { socket } = useSocket()
  const { user } = useAuth()
  const [state, setState] = useState<TripState | null>(null)

  useEffect(() => {
    if (!socket) return
    // Nothing from the previous trip may show while this one loads
    setState(null)

    // An update meant for a trip that was just closed is ignored
    const onState = (s: TripState) => { if (s.inviteCode === code) setState(s) }
    const onDest = (d: TripState['destinations'][number]) =>
      setState(s => s && (s.destinations.some(x => x._id === d._id) ? s : { ...s, destinations: [...s.destinations, d] }))
    const onAvail = (a: TripState['availability'][number]) =>
      setState(s => s && { ...s, availability: [...s.availability.filter(x => x.userId !== a.userId), a] })
    const onRanges = (dateRanges: TripState['dateRanges']) => setState(s => s && { ...s, dateRanges })
    const onExpense = (e: TripState['expenses'][number]) =>
      setState(s => s && (s.expenses.some(x => x._id === e._id) ? s : { ...s, expenses: [...s.expenses, e] }))
    const onExpenseRemoved = (id: string) => setState(s => s && { ...s, expenses: s.expenses.filter(e => e._id !== id) })
    const onActivity = (a: TripState['activities'][number]) =>
      setState(s => s && (s.activities.some(x => x._id === a._id) ? s : { ...s, activities: [...s.activities, a] }))

    socket.on('joined', onState)
    socket.on('state', onState)
    socket.on('dest:new', onDest)
    socket.on('avail:update', onAvail)
    socket.on('range:votes', onRanges)
    socket.on('expense:new', onExpense)
    socket.on('expense:removed', onExpenseRemoved)
    socket.on('activity:new', onActivity)
    return () => {
      socket.off('activity:new', onActivity)
      socket.off('expense:new', onExpense)
      socket.off('expense:removed', onExpenseRemoved)
      socket.off('joined', onState)
      socket.off('state', onState)
      socket.off('dest:new', onDest)
      socket.off('avail:update', onAvail)
      socket.off('range:votes', onRanges)
    }
  }, [socket, code])

  // The calendar changes at once on the user's own screen; the server sends the same days back to everyone
  const setUnavailable = useCallback((days: string[]) => {
    if (!socket || !user) return
    setState(s => s && {
      ...s,
      availability: [
        ...s.availability.filter(a => a.userId !== user._id),
        { userId: user._id, username: user.username, color: user.color, unavailableDates: days },
      ],
    })
    socket.emit('avail:set', days)
  }, [socket, user])

  const actions = useMemo(() => ({
    suggest: (name: string) => socket?.emit('dest:suggest', name),
    vote: (id: string) => socket?.emit('dest:vote', id),
    approve: (id: string) => socket?.emit('dest:approve', id),
    removeDestination: (id: string) => socket?.emit('dest:remove', id),
    setDone: (done: boolean) => socket?.emit(done ? 'avail:ready' : 'avail:unready'),
    setLength: (days: number) => socket?.emit('trip:setDuration', days),
    findFreeDates: () => socket?.emit('avail:compute'),
    voteRange: (idx: number) => socket?.emit('range:vote', idx),
    confirmRange: (idx: number, start: string) => socket?.emit('range:confirm', { idx, start }),
    back: () => socket?.emit('phase:back'),
  }), [socket])

  // Adding, changing and deleting an expense wait for the server's answer, so the form can show what went wrong
  const expenses = useMemo(() => {
    const done = (resolve: (r: string | null) => void) => (err: Error | null, result: ExpenseResult) =>
      resolve(err ? 'The server did not answer — please try again' : 'error' in result ? result.error : null)
    const offline = 'You are offline — please try again'
    return {
      addExpense: (expense: ExpenseInput) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('expense:add', expense, done(resolve))
      }),
      editExpense: (id: string, expense: ExpenseInput) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('expense:edit', { ...expense, id }, done(resolve))
      }),
      removeExpense: (id: string) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('expense:remove', id, done(resolve))
      }),
    }
  }, [socket])

  // The itinerary's activities, answered the same way
  const activities = useMemo(() => {
    const done = (resolve: (r: string | null) => void) => (err: Error | null, result: ActivityResult) =>
      resolve(err ? 'The server did not answer — please try again' : 'error' in result ? result.error : null)
    const offline = 'You are offline — please try again'
    return {
      addActivity: (activity: ActivityInput) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('activity:add', activity, done(resolve))
      }),
      editActivity: (id: string, activity: ActivityInput) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('activity:edit', { ...activity, id }, done(resolve))
      }),
      removeActivity: (id: string) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('activity:remove', id, done(resolve))
      }),
    }
  }, [socket])

  // Payments in Settle up, answered the same way
  const payments = useMemo(() => {
    const done = (resolve: (r: string | null) => void) => (err: Error | null, result: PaymentResult) =>
      resolve(err ? 'The server did not answer — please try again' : 'error' in result ? result.error : null)
    const offline = 'You are offline — please try again'
    return {
      markPaid: (toUserId: string, amount: number) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('payment:add', { toUserId, amount }, done(resolve))
      }),
      confirmPayment: (id: string) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('payment:confirm', id, done(resolve))
      }),
      removePayment: (id: string) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('payment:remove', id, done(resolve))
      }),
    }
  }, [socket])

  // The months, answered the same way
  const setWindow = useCallback((fromMonth: string, toMonth: string) => new Promise<string | null>(resolve => {
    if (!socket?.connected) return resolve('You are offline — please try again')
    socket.timeout(SAVE_TIMEOUT_MS).emit('trip:setWindow', { fromMonth, toMonth }, (err: Error | null, result: WindowResult) =>
      resolve(err ? 'The server did not answer — please try again' : 'error' in result ? result.error : null))
  }), [socket])

  // Transport, answered the same way
  const transports = useMemo(() => {
    const done = (resolve: (r: string | null) => void) => (err: Error | null, result: TransportResult) =>
      resolve(err ? 'The server did not answer — please try again' : 'error' in result ? result.error : null)
    const offline = 'You are offline — please try again'
    return {
      addTransport: (transport: TransportInput) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('transport:add', transport, done(resolve))
      }),
      editTransport: (id: string, transport: TransportInput) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('transport:edit', { ...transport, id }, done(resolve))
      }),
      removeTransport: (id: string) => new Promise<string | null>(resolve => {
        if (!socket?.connected) return resolve(offline)
        socket.timeout(SAVE_TIMEOUT_MS).emit('transport:remove', id, done(resolve))
      }),
    }
  }, [socket])

  return { state, setUnavailable, setWindow, ...expenses, ...activities, ...payments, ...transports, ...actions }
}
