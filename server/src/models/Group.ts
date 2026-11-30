import { Schema, model, InferSchemaType, HydratedDocument } from 'mongoose';

// Chat messages are not stored here but in their own collection (models/Message.ts).
// _id: false means Mongoose won't add an _id to these sub-documents.

// People are stored by user id, not by username: two members can have the same name,
// and a name can change. The name fields (by, addedBy, username) are only for display.
const DestSchema = new Schema({
  name:     { type: String, required: true },
  by:       String,                                            // name of who suggested it, for display
  byUserId: Schema.Types.ObjectId,                             // who suggested it (may edit or remove it)
  voterIds: { type: [Schema.Types.ObjectId], default: [] },    // members who voted for this destination
});

const AvailSchema = new Schema({
  userId: Schema.Types.ObjectId, username: String, color: String,
  unavailableDates: { type: [String], default: [] }, // dates stored as "YYYY-MM-DD" strings
}, { _id: false });

const RangeSchema = new Schema({
  label: String, start: String, end: String,
  voterIds: { type: [Schema.Types.ObjectId], default: [] },    // members who voted for this window
  selected: { type: Boolean,   default: false }, // true once admin confirms this window
}, { _id: false });

const ActivitySchema = new Schema({
  text: String, addedBy: String, userId: Schema.Types.ObjectId,
  calDate: String, calTime: String, // optional placement on the trip calendar
  endDate: String, endTime: String, // optional end, also on a later day, e.g. a night cruise until 07:00 the next morning
  place: String, note: String,      // where, e.g. "Tegallalang rice terraces", and anything to remember
  createdAt: { type: Date, default: Date.now },
});

// How the group travels on a day of the trip (the Transport list on the Stays tab, shown in the Itinerary)
const TransportSchema = new Schema({
  kind: { type: String, enum: ['flight', 'train', 'bus', 'car'] as const, required: true },
  from: String, to: String,
  date: String,                       // "YYYY-MM-DD"
  time: { type: String, default: null },
  link: { type: String, default: null },
  price: { type: { amount: Number, currency: String }, default: null, _id: false },
  expenseId: { type: Schema.Types.ObjectId, default: null },  // made with "Add to budget"
  userId: Schema.Types.ObjectId,
  createdAt: { type: Date, default: Date.now },
});

// Names and colours of the payer and the others come from the members list on the client
// One person's part of an expense split by exact amounts
const ShareSchema = new Schema({ userId: Schema.Types.ObjectId, amount: Number }, { _id: false });

const ExpenseSchema = new Schema({
  description: String, amount: Number,
  currency:    { type: String, default: 'EUR' },
  paidByUserId:      Schema.Types.ObjectId,                    // who paid
  splitAmongUserIds: { type: [Schema.Types.ObjectId], default: [] }, // who shares the cost
  // Split by exact amounts: what each person pays, in the expense's currency. Missing = split equally
  shares: { type: [ShareSchema], default: undefined },
  addedByUserId:     Schema.Types.ObjectId,                    // who added it (may edit or remove it)
  createdAt: { type: Date, default: Date.now },
});

// A payment that settles the trip (Settle up in the Budget tab). It is saved when the payer marks it as paid;
// the person who got the money confirms it. Amounts are in the group's currency at that time.
const PaymentSchema = new Schema({
  fromUserId: Schema.Types.ObjectId,
  toUserId:   Schema.Types.ObjectId,
  amount:     Number,
  currency:   String,
  status:     { type: String, enum: ['paid', 'confirmed'] as const, default: 'paid' },
  createdAt:  { type: Date, default: Date.now },
  confirmedAt: { type: Date, default: null },
});

// The photo of the destination on the trip card (covers.ts). `query` is the destination it was searched for, so a new
// destination gets a new photo; a search that found nothing is kept too (no url), so it is not repeated every time.
const CoverSchema = new Schema({ query: String, url: String, author: String, authorUrl: String }, { _id: false });

// The photos of the three tiles on the Plan tab (GET /api/groups/:code/photos), searched once per destination like `cover`
const TilePhotosSchema = new Schema({ query: String, stays: CoverSchema, days: CoverSchema, costs: CoverSchema }, { _id: false });

const AreaSchema = new Schema({
  name: { type: String, required: true },
});

// username, photo, paypalMe and mobilePay are copies from the user, updated when they change their profile (routes/auth.ts)
const MemberSchema = new Schema({
  userId: Schema.Types.ObjectId, username: String, color: String, photo: { type: String, default: null },
  paypalMe: { type: String, default: null }, mobilePay: { type: String, default: null },
  joinedAt: { type: Date, default: Date.now },
}, { _id: false });

// The main document that holds everything for one trip group.
// The trip moves through 4 phases in order: destinations → calendar → date_vote → done
const GroupSchema = new Schema({
  inviteCode:    { type: String, unique: true, required: true },
  name:          { type: String, required: true },
  adminUserId:   Schema.Types.ObjectId,
  adminUsername: String,
  tripDuration:  { type: Number, default: null },
  tripWindowStart: { type: String, default: null }, // "YYYY-MM-DD" — first day of the allowed travel period
  tripWindowEnd:   { type: String, default: null }, // "YYYY-MM-DD" — last day of the allowed travel period
  // Set when the trip is created. The group skips the steps it does not need:
  // a known destination skips the destination poll, known dates skip availability and the date vote.
  destinationKnown: { type: Boolean, default: false },
  datesKnown:       { type: Boolean, default: false },
  currency:         { type: String,  default: 'EUR' },  // the group's currency for the budget
  phase: {
    type: String, default: 'destinations',
    enum: ['destinations', 'calendar', 'date_vote', 'done'] as const,
  },
  members:           { type: [MemberSchema],   default: [] },
  destinations:      { type: [DestSchema],     default: [] },
  approvedDest:      { type: String,           default: null },
  availability:      { type: [AvailSchema],    default: [] },
  readyUserIds:      { type: [Schema.Types.ObjectId], default: [] }, // members who confirmed they're done marking days
  dateRanges:        { type: [RangeSchema],    default: [] }, // computed free windows, filled by avail:compute
  finalDate:         { type: String,           default: null },
  finalDateLabel:    { type: String,           default: null },
  activities:        { type: [ActivitySchema], default: [] },
  transports:        { type: [TransportSchema], default: [] },
  expenses:          { type: [ExpenseSchema],  default: [] },
  payments:          { type: [PaymentSchema],  default: [] },
  // Parts of the destination for the Stays tab, e.g. Ubud and Uluwatu. The stays themselves are in models/Stay.ts.
  areas:             { type: [AreaSchema],     default: [] },
  cover:             { type: CoverSchema,      default: null },
  tilePhotos:        { type: TilePhotosSchema, default: null },
  createdAt:         { type: Date,             default: Date.now },
});

// TypeScript reads the field types straight from the schema above, so we don't write them twice
export type IGroup = InferSchemaType<typeof GroupSchema>;
// A trip loaded from the database, with save() and deleteOne()
export type GroupDoc = HydratedDocument<IGroup>;

export default model('Group', GroupSchema);
