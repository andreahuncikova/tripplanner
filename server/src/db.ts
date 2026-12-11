import './dns';
import mongoose from 'mongoose';
import { MONGO_URI } from './config';

// Mongoose only reconnects by itself after the first connection worked, so the first one is retried here
// (on 24 Oct 2026 a paused Atlas cluster made every log-in fail)
const FIRST_DELAY = 5_000;   // wait 5 s after the first failed attempt
const MAX_DELAY   = 60_000;  // then double the wait each time, but never more than 1 minute

export async function connectWithRetry() {
  let delay = FIRST_DELAY;
  for (let attempt = 1; ; attempt++) {
    try {
      // Gives up an attempt after 10 s, so it can be logged and tried again
      await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10_000 });
      console.log('✅ MongoDB connected');
      logLaterDisconnects();
      return;
    } catch (e) {
      console.error(`❌ MongoDB (attempt ${attempt}):`, (e as Error).message, `— trying again in ${delay / 1000} s`);
      await new Promise(resolve => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, MAX_DELAY);
    }
  }
}

// Later drops are only logged, so they show in the Render logs
function logLaterDisconnects() {
  mongoose.connection.on('disconnected', () => console.error('❌ MongoDB disconnected — Mongoose is reconnecting'));
  mongoose.connection.on('reconnected',  () => console.log('✅ MongoDB reconnected'));
}

// 1 means "connected" in Mongoose
export const isDbReady = () => mongoose.connection.readyState === 1;
