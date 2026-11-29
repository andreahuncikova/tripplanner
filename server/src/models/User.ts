import { Schema, model, Model, Types } from 'mongoose';
import bcrypt from 'bcryptjs';
import { PASSWORD_MIN } from '../validation';

export interface IUser {
  email: string;
  password: string;
  username: string;
  color: string;
  tokenVersion: number;
  photo: string | null;
  // The name in the user's PayPal.Me link (paypal.me/<name>), so friends can pay them back (Settle up)
  paypalMe: string | null;
  // The phone number they get MobilePay payments on, "+4512345678" (Settle up shows it to copy)
  mobilePay: string | null;
  // A new e-mail waits here until its owner clicks the link sent to it (routes/auth.ts).
  // Only a hash of the link's token is kept, so a copy of the database cannot be used to confirm it.
  pendingEmail: string | null;
  emailTokenHash: string | null;
  emailTokenExpires: Date | null;
  // "Forgot password?": a hash of the token in the link sent by e-mail, and when the link stops working
  resetTokenHash: string | null;
  resetTokenExpires: Date | null;
}

// The user data that is safe to send to the browser (no password)
export interface SafeUser {
  _id: Types.ObjectId;
  email: string;
  username: string;
  color: string;
  photo: string | null;
  paypalMe: string | null;
  mobilePay: string | null;
  pendingEmail: string | null;
}

interface IUserMethods {
  comparePassword(candidate: string): Promise<boolean>;
  toSafe(): SafeUser;
}

type UserModel = Model<IUser, {}, IUserMethods>;

const UserSchema = new Schema<IUser, UserModel, IUserMethods>({
  email:    { type: String, required: true, unique: true, lowercase: true, trim: true },
  // Hides password from queries
  password: { type: String, required: true, minlength: PASSWORD_MIN, select: false },
  username: { type: String, required: true, trim: true, maxlength: 30 },
  color:    { type: String, default: '#4A90A4' },
  // Every log-in token remembers this number. Changing the password raises it,
  // so all tokens made before the change stop working (see middleware/auth.ts).
  tokenVersion: { type: Number, default: 0 },
  // The profile photo: "/api/files/<id>" in the file storage (files.ts), or null for the coloured letter
  photo: { type: String, default: null },
  paypalMe: { type: String, default: null },
  mobilePay: { type: String, default: null },
  pendingEmail:      { type: String, default: null, lowercase: true, trim: true },
  emailTokenHash:    { type: String, default: null, select: false },
  emailTokenExpires: { type: Date,   default: null, select: false },
  resetTokenHash:    { type: String, default: null, select: false },
  resetTokenExpires: { type: Date,   default: null, select: false },
});

// Hash password before saving
UserSchema.pre('save', async function() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

// Compare login password
UserSchema.methods.comparePassword = function(candidate: string) {
  return bcrypt.compare(candidate, this.password);
};

// Return safe user data
UserSchema.methods.toSafe = function() {
  return { _id: this._id, email: this.email, username: this.username, color: this.color, photo: this.photo ?? null, paypalMe: this.paypalMe ?? null, mobilePay: this.mobilePay ?? null, pendingEmail: this.pendingEmail ?? null };
};

export default model<IUser, UserModel>('User', UserSchema);
