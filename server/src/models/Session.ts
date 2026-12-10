import { Schema, Types, model } from 'mongoose';

// One logged-in device. The log-in cookie holds the session's id (sid); logging out deletes the session,
// so the cookie stops working at once, not only when it expires. MongoDB deletes expired sessions by itself.
export interface ISession {
  sid: string;
  userId: Types.ObjectId;
  expiresAt: Date;
}

const SessionSchema = new Schema<ISession>({
  sid:       { type: String, required: true, unique: true },
  userId:    { type: Schema.Types.ObjectId, required: true, index: true },
  expiresAt: { type: Date, required: true },
});
// TTL index: a session is removed by MongoDB when expiresAt has passed
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default model<ISession>('Session', SessionSchema);
