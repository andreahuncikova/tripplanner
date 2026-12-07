// Types shared by the client and the server: the data they send each other and every socket event.
// Written from the current server (models/Group.js and socket/*.js); extend it whenever an event or field changes.
// Ids and dates arrive as strings, because everything is sent as JSON.

// ── Data ──────────────────────────────────────────────

// The user as the server sends it (User.toSafe()).
export interface User {
  _id: string
  email: string
  username: string
  color: string
  // The profile photo ("/api/files/<id>"), or null: then the coloured letter is shown
  photo: string | null
  // A new e-mail waiting for its owner to click the link sent to it
  pendingEmail: string | null
}

// Someone with the trip open right now.
export interface OnlineUser {
  username: string
  color: string
}

export interface Member {
  userId: string
  username: string
  color: string
  photo?: string | null
  joinedAt: string
}

export interface ChatMessage {
  userId?: string
  username?: string
  color?: string
  text: string
  time: string
  _id?: string
  // Messages from the server itself, e.g. "Bali was chosen".
  system?: boolean
  // Filled in by the server a moment after a message with a link was sent ('msg:preview')
  preview?: LinkPreview
  // A photo or a PDF sent with the message; the text may then be empty
  file?: ChatFile
  // Kept in the chat's Saved list, so a link or file does not get lost among the messages
  saved?: SavedBy
}

// Who saved a message to the chat's Saved list, and when (ISO time)
export interface SavedBy {
  userId: string
  username: string
  at: string
}

// A file in the chat: UploadedFile without its id. url is our own /api/files/<id> (lib/files.ts fileSrc).
export interface ChatFile {
  url: string
  type: UploadedFile['type']
  name: string
  size: number                // bytes
}

// What the client sends with 'msg': the text, and the id of a file uploaded with kind 'chat' (UploadedFile.id)
export interface ChatMessageInput {
  text: string
  file?: string
}

// People are identified by user id, because two members can have the same name.
// Names and colours for the screen come from TripState.members (find the member with that userId).

export interface Destination {
  _id: string
  name: string
  // Name of who suggested it, for display; byUserId is who it really is (may edit or remove it).
  by: string
  byUserId: string
  // User ids of the members who voted for it.
  voterIds: string[]
}

export interface Availability {
  userId: string
  username: string
  color: string
  // Days this person cannot travel, as "YYYY-MM-DD".
  unavailableDates: string[]
}

// A free window computed from everyone's availability, which the group then votes on.
export interface DateRange {
  label: string
  start: string
  end: string
  // User ids of the members who voted for this window.
  voterIds: string[]
  selected: boolean
}

export interface Activity {
  _id: string
  text: string
  addedBy: string
  userId: string
  // Optional place on the trip calendar: a day of the trip and a time, "HH:MM". Without a day it is an idea for later.
  calDate?: string
  calTime?: string
  // Optional end: the day it ends (the same day or later) and the time, e.g. a cruise from 17:00 until 07:00 the next day.
  // An activity over several days shows on each of them.
  endDate?: string | null
  endTime?: string | null
  place?: string              // where, e.g. "Tegallalang rice terraces"
  note?: string
  createdAt: string
}

// How the group travels: to the destination, between the areas, or home. Shown on its day in the Itinerary.
export type TransportKind = 'flight' | 'train' | 'bus' | 'car'
export interface Transport {
  _id: string
  kind: TransportKind
  from: string                // "Copenhagen"
  to: string                  // "Denpasar"
  date: string                // a day of the trip, "YYYY-MM-DD"
  time?: string | null        // when it leaves, "HH:MM"
  arriveTime?: string | null  // when it arrives, "HH:MM"; earlier than time means the next day
  link?: string | null        // the booking or the ticket
  price?: { amount: number; currency: string } | null
  // The expense made from it with "Add to budget", so it is not added twice
  expenseId?: string | null
  userId: string              // who added it (may change or remove it, like the organiser)
  createdAt: string
}
export interface TransportInput {
  kind: TransportKind
  from: string
  to: string
  date: string
  time?: string
  arriveTime?: string
  link?: string
  price?: { amount: number; currency: string } | null
}
export type TransportResult = { ok: true } | { error: string }
export type WindowResult = { ok: true } | { error: string }

export interface Expense {
  _id: string
  description: string
  amount: number
  currency: string
  // User ids: who paid, who shares the cost, and who added it (may edit or remove it).
  paidByUserId: string
  splitAmongUserIds: string[]
  // Only when split by exact amounts: what each person pays, in the expense's currency. Otherwise equal parts.
  shares?: ExpenseShare[]
  addedByUserId: string
  createdAt: string
}

// A payment that settles the trip, e.g. Leo paid Mia €182 by bank transfer, MobilePay or in cash. There is no record while it is not paid.
// 'paid': the payer said they paid; 'confirmed': the person who got the money said it arrived.
// Both count in Settle up; the one who got the money can say it never arrived, which takes the payment away again.
export type PaymentStatus = 'paid' | 'confirmed'
export interface Payment {
  _id: string
  fromUserId: string
  toUserId: string
  amount: number
  // The group's currency when it was paid
  currency: string
  status: PaymentStatus
  createdAt: string
  confirmedAt?: string | null
}

export interface ExpenseShare {
  userId: string
  amount: number
}

// The order a trip moves through.
export type Phase = 'destinations' | 'calendar' | 'date_vote' | 'done'

// The whole trip as the server sends it in 'state' (serialize() in socket/helpers.js).
export interface TripState {
  // Which trip this is, so a screen can ignore an update meant for a trip it just closed
  inviteCode: string
  name: string
  phase: Phase
  tripDuration: number | null
  tripWindowStart: string | null
  tripWindowEnd: string | null
  // Chosen when the trip was created: a known destination skips the destination poll,
  // known dates skip availability and the date vote.
  destinationKnown: boolean
  datesKnown: boolean
  // The group's currency for the budget, e.g. "EUR"
  currency: string
  adminUserId: string
  adminUsername: string
  members: Member[]
  destinations: Destination[]
  approvedDest: string | null
  availability: Availability[]
  // User ids of the members who said they are done marking days.
  readyUserIds: string[]
  dateRanges: DateRange[]
  finalDate: string | null
  finalDateLabel: string | null
  activities: Activity[]
  transports: Transport[]
  expenses: Expense[]
  payments: Payment[]
  online: OnlineUser[]
}

// ── Socket events ─────────────────────────────────────
// Used as Socket<ServerToClientEvents, ClientToServerEvents> on the client
// and Server<ClientToServerEvents, ServerToClientEvents> on the server.

export interface ActivityInput {
  text: string
  calDate?: string
  calTime?: string
  endDate?: string
  endTime?: string
  place?: string
  note?: string
}

// The server's answer to activity:add/edit/remove
export type ActivityResult = { ok: true } | { error: string }

export interface ExpenseInput {
  description: string
  amount: number
  currency: string
  // User ids of members of the trip. An empty split means the whole group.
  paidByUserId: string
  splitAmongUserIds: string[]
  // Split by exact amounts instead: they must add up to the amount
  shares?: ExpenseShare[]
  // Set by "Add to budget" on a transport, which then shows that it is in the budget
  transportId?: string
}

// The answer to adding or changing an expense
export type ExpenseResult = { ok: true } | { error: string }
// The answer to marking a payment as paid, confirming it or taking it back
export type PaymentResult = { ok: true } | { error: string }

// What the client sends.
export interface ClientToServerEvents {
  // Opening a trip screen. Only members get in; anyone else gets 'err'.
  join: (data: { code: string }) => void
  // Leaving the trip screen: stops its messages and takes the user off its online list.
  'trip:close': () => void

  // A plain string is a message without a file
  msg: (data: string | ChatMessageInput) => void
  // Sent while the user types; the client sends it at most every few seconds.
  typing: () => void
  // Put a message in the chat's Saved list, or take it out. Any member may do both.
  'msg:save': (data: { id: string; saved: boolean }) => void
  // The messages before the oldest one the chat has, when the user scrolls to the top. more: there are still older ones.
  'msg:older': (beforeId: string, ack: (result: { messages: ChatMessage[]; more: boolean } | { error: string }) => void) => void

  'dest:suggest': (name: string) => void
  'dest:vote': (destId: string) => void
  'dest:approve': (destId: string) => void
  'dest:edit': (data: { id: string; name: string }) => void
  'dest:remove': (destId: string) => void

  // The organiser changes the months ("YYYY-MM") while the group marks days; answered like the activities
  'trip:setWindow': (data: { fromMonth: string; toMonth: string }, ack: (result: WindowResult) => void) => void
  'avail:set': (dates: string[]) => void
  'avail:ready': () => void
  'avail:unready': () => void
  'avail:compute': () => void

  'trip:setDuration': (days: number) => void
  'range:vote': (index: number) => void
  'range:confirm': (data: { idx: number; start?: string }) => void
  'phase:back': () => void

  // Answered with the reason when something is refused, so the form can show it
  'activity:add': (data: ActivityInput, ack: (result: ActivityResult) => void) => void
  'activity:edit': (data: ActivityInput & { id: string }, ack: (result: ActivityResult) => void) => void
  'activity:remove': (activityId: string, ack: (result: ActivityResult) => void) => void

  // Transport on the Stays tab, answered like the activities
  'transport:add': (data: TransportInput, ack: (result: TransportResult) => void) => void
  'transport:edit': (data: TransportInput & { id: string }, ack: (result: TransportResult) => void) => void
  'transport:remove': (transportId: string, ack: (result: TransportResult) => void) => void

  'expense:add': (data: ExpenseInput, ack: (result: ExpenseResult) => void) => void
  'expense:edit': (data: ExpenseInput & { id: string }, ack: (result: ExpenseResult) => void) => void
  'expense:remove': (expenseId: string, ack: (result: ExpenseResult) => void) => void

  // Settle up: the payer marks what they paid, the person who got it confirms it or says it did not arrive.
  // The payer can take back a payment that is not confirmed yet.
  'payment:add': (data: { toUserId: string; amount: number }, ack: (result: PaymentResult) => void) => void
  'payment:confirm': (paymentId: string, ack: (result: PaymentResult) => void) => void
  'payment:remove': (paymentId: string, ack: (result: PaymentResult) => void) => void

  // Stays tab. The server answers stay:add when the stay is saved, or with the reason it was not.
  'stay:add': (data: { url: string; areaId: string | null }, done: (result: { ok: true } | { error: string }) => void) => void
  'stay:like': (stayId: string) => void
  'stay:move': (data: { id: string; areaId: string | null }) => void
  'stay:remove': (stayId: string) => void
  // Choose the nights of a stay, or clear them with nights null. Answered like stay:add.
  'stay:nights': (data: { id: string; nights: StayNights | null }, done: (result: { ok: true } | { error: string }) => void) => void
  // Mark a stay as booked or not booked. Clearing its nights also makes it not booked.
  'stay:booked': (data: { id: string; booked: boolean }, done: (result: { ok: true } | { error: string }) => void) => void
  // Fill in or correct the details of a stay by hand, when the link gave none or wrong ones
  'stay:edit': (data: StayDetailsInput & { id: string }, done: (result: { ok: true } | { error: string }) => void) => void
  'area:add': (name: string, done: (result: { ok: true; id: string } | { error: string }) => void) => void
  'area:rename': (data: { id: string; name: string }) => void

  'group:leave': () => void
  'group:delete': () => void
}

// What the server sends.
export interface ServerToClientEvents {
  // Answer to 'join': the whole trip, the last 60 messages and the saved ones (newest saved first).
  joined: (data: TripState & { messages: ChatMessage[]; saved: ChatMessage[] }) => void
  // The whole trip again, after most changes.
  state: (data: TripState) => void
  err: (message: string) => void

  // Everyone with the trip open, once per person even with several tabs.
  online: (users: OnlineUser[]) => void
  msg: (message: ChatMessage) => void
  // The link preview of a message that was just sent, once the server has read the page
  'msg:preview': (data: { id: string; preview: LinkPreview }) => void
  // A message was saved or taken out of Saved; message.saved tells which. The whole message comes along,
  // because a saved message can be older than the ones the chat has loaded.
  'msg:saved': (message: ChatMessage) => void
  // Someone else is typing; the client hides it again after a few seconds without a new one.
  typing: (username: string) => void

  // Smaller updates sent instead of the whole state.
  'dest:new': (destination: Destination) => void
  'avail:update': (data: Pick<Availability, 'userId' | 'username' | 'color' | 'unavailableDates'>) => void
  'range:votes': (ranges: DateRange[]) => void
  'activity:new': (activity: Activity) => void
  'expense:new': (expense: Expense) => void
  'expense:removed': (expenseId: string) => void

  // All stays and areas of the trip, after joining and after every change to them
  stays: (data: StaysState) => void

  'group:left': () => void
  'group:deleted': () => void
}

// ── REST ──────────────────────────────────────────────

// One trip in GET /api/groups (the dashboard and the sidebar).
export interface TripSummary {
  _id: string
  name: string
  inviteCode: string
  phase: Phase
  members: Member[]
  createdAt: string
  tripDuration: number | null
  // The organiser: may change the trip in Trip settings and delete it
  adminUserId: string
  adminUsername: string
  tripWindowStart: string | null
  tripWindowEnd: string | null
  // Set when the trip dates are confirmed: "YYYY-MM-DD" and a label like "3 – 12 April (10 days)"
  finalDate: string | null
  finalDateLabel: string | null
  currency: string
  approvedDest: string | null
  // The dates were entered when the trip was created, so the organiser can change them in Trip settings
  datesKnown: boolean
  // A photo of the destination from Unsplash for the trip card; only in the list (GET /api/groups).
  // null while the trip has no destination, or when no photo was found.
  cover?: TripCover | null
}

// GET /api/groups/:code/photos: a photo from Unsplash for each tile on the Plan tab once the trip is ready
// (a stay, something to see, food). null when there is no destination, no photo or no Unsplash key.
export interface TripPhotos {
  stays: TripCover | null
  days: TripCover | null
  costs: TripCover | null
}

// A photo from Unsplash: its address and the photographer, whom the card must name with a link
export interface TripCover {
  url: string
  author: string
  authorUrl: string
}

// PATCH /api/groups/:code, Trip settings (organiser only). Only the fields that are sent change.
export interface TripChangesInput {
  name?: string
  currency?: string
  // Only for trips whose dates were known when they were created
  dates?: { start: string; end: string }
}

// POST /api/groups, the "New trip" screen. Answer: { inviteCode }.
export interface NewTripInput {
  name: string
  // Empty: the group suggests places and votes
  destination?: string
  dates:
    | { mode: 'known'; start: string; end: string }          // "YYYY-MM-DD", first and last day
    | { mode: 'find'; fromMonth: string; toMonth: string }   // "YYYY-MM", the months the trip could happen in
  currency: string
}

// GET /api/groups/:code, public, also used for the invite preview.
export interface TripPreview {
  name: string
  inviteCode: string
  phase: Phase
  memberCount: number
  // Who organises the trip and when it is, shown before someone joins with the code
  adminUsername: string
  finalDateLabel: string | null
}

// Where a saved stay link comes from, read from its address
export type StayPlatform = 'booking' | 'airbnb' | 'vrbo' | 'hostelworld' | 'expedia' | 'agoda' | 'other'

// Answer of POST /api/preview: what the server could read from a stay link.
// Booking and Airbnb often show servers a bot check instead of the page, so any field can be missing;
// complete is false then and the client offers the form to fill in the details by hand.
export interface LinkPreview {
  url: string                 // the link after redirects
  platform: StayPlatform
  title?: string
  image?: string              // the main photo: an absolute https address, the same as images[0]
  images?: string[]           // every photo found, at most 6, for the photo browser on the stay card
  price?: { amount: number; currency: string }
  location?: string           // e.g. "Lisbon, Portugal"
  // The city alone, e.g. "Lisbon". A new stay goes into the area of that name (made when there is none).
  // cityCredit 'osm': the page gave no city, so it was found on OpenStreetMap, which must then be credited.
  city?: string
  cityCredit?: 'osm'
  // When the photos come from Google Maps instead of the page: they are then our own /api/places/… addresses,
  // placeId is the Google place, and imageCredits[i] must be shown with images[i]
  placeId?: string
  imageCredits?: string[]
  complete: boolean           // title, photo, price and location were all found
}

// ── Stays ─────────────────────────────────────────────

// A part of the destination the group may stay in, e.g. Ubud or Uluwatu in Bali
export interface Area {
  _id: string
  name: string
}

// One saved stay link. The details come from the link preview (LinkPreview), so any of them can be missing.
export interface Stay {
  _id: string
  areaId: string | null       // null: not in an area yet
  url: string
  platform: StayPlatform
  title?: string
  image?: string
  images?: string[]           // see LinkPreview
  price?: { amount: number; currency: string }
  location?: string
  city?: string               // see LinkPreview
  cityCredit?: 'osm'
  placeId?: string            // the photos are from Google Maps (see LinkPreview)
  imageCredits?: string[]
  complete: boolean           // the preview found title, photo, price and location
  // The nights the group would stay, "YYYY-MM-DD": the first night and the morning they leave.
  // The price is per night, so the stay costs price × nights.
  nights?: StayNights
  // The group booked it for these nights. Only a stay with nights can be booked.
  booked: boolean
  addedByUserId: string       // may remove it, as may the organiser
  likeUserIds: string[]       // members who like it
  createdAt: string
}

// ── Files ─────────────────────────────────────────────

// avatar: a profile photo (only photos, at most 2 MB). chat: a photo or a PDF sent in a trip's chat (at most 10 MB).
// stay: a photo of a stay added by hand (only photos, at most 10 MB). chat and stay files belong to a trip.
export type FileKind = 'avatar' | 'chat' | 'stay'

// Answer of POST /api/files?kind=…(&trip=<invite code> for chat): the saved file.
// url is our own /api/files/<id>; in the client it needs API_URL in front (lib/files.ts fileSrc).
// The id is long and random, so only who was given the address can open the file.
export interface UploadedFile {
  id: string
  url: string
  type: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' | 'application/pdf'
  size: number                // bytes
  name: string                // the original file name, only for showing it
}

// The details form of a stay. All four fields are sent and replace what the preview found;
// an empty title or location means none. image: 'keep' the photos it has, null to remove them,
// or the url of a photo just uploaded with kind 'stay' (UploadedFile.url).
export interface StayDetailsInput {
  title: string
  price: { amount: number; currency: string } | null   // per night
  location: string
  image: 'keep' | null | string
}

export interface StayNights {
  checkIn: string
  checkOut: string
  // Optional times from the booking, "HH:MM", e.g. check-in from 15:00 and check-out by 11:00
  checkInTime?: string | null
  checkOutTime?: string | null
}

export interface StaysState {
  areas: Area[]
  stays: Stay[]               // newest first
}

// GET /api/fx-rates: how much of each currency one euro buys, e.g. { EUR: 1, DKK: 7.46, … }
export type FxSource = 'exchangerate-api' | 'frankfurter' | 'fallback'
export interface FxRates {
  base: 'EUR'
  rates: Record<string, number>
  // The day the rates are from, "YYYY-MM-DD" ('' for the built-in fallback)
  date: string
  // Where they came from. ExchangeRate-API asks for a credit link wherever its rates are used.
  source: FxSource
}
