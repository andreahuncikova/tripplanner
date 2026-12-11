import { Schema, model } from 'mongoose';

// One chat message. They used to be an array in the trip, which was loaded whole on every change.
const MessageSchema = new Schema({
  groupId:  { type: Schema.Types.ObjectId, required: true },  // the trip (Group) it belongs to
  userId:   Schema.Types.ObjectId,                            // who wrote it; empty for system messages
  username: String, color: String,                            // for display, as they were when it was sent
  text:     { type: String, default: '' },                    // empty when only a file was sent
  time:     String,                                           // "HH:MM" shown next to the message
  system:   { type: Boolean, default: false },                // from the server, e.g. "Bali was chosen"
  preview:  { type: Schema.Types.Mixed, default: undefined },   // LinkPreview of the first link, added after sending
  // ChatFile: a photo or PDF sent with the message, saved in file storage (files.ts) with kind 'chat'
  file:     { type: new Schema({ url: String, type: { type: String }, name: String, size: Number }, { _id: false }), default: undefined },
  // SavedBy: who put it in the chat's Saved list, and when; empty when it is not saved
  saved:    { type: new Schema({ userId: Schema.Types.ObjectId, username: String, at: Date }, { _id: false }), default: undefined },
  createdAt: { type: Date, default: Date.now },
});

// Opening a trip loads its newest messages, so they are indexed by trip and time
MessageSchema.index({ groupId: 1, createdAt: -1 });
// and the Saved list by trip, newest saved first
MessageSchema.index({ groupId: 1, 'saved.at': -1 }, { partialFilterExpression: { saved: { $exists: true } } });

export default model('Message', MessageSchema);
