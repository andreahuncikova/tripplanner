// Connection string to MongoDB Atlas
export const MONGO_URI = process.env.MONGO_URI ||
  'mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/tripplanner?retryWrites=true&w=majority';

export const PORT = Number(process.env.PORT) || 3000;

// Where the client runs (the Vercel address on Render), comma-separated; only these may call the server (CORS)
export const CLIENT_URLS = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',').map(url => url.trim().replace(/\/$/, ''));

// Signs the log-in tokens. No default on purpose: the repository is public, so a known secret
// would let anyone make a token. The server does not start without one.
const secret = process.env.JWT_SECRET || '';
if (secret.length < 32) {
  throw new Error('JWT_SECRET is missing or shorter than 32 characters. Generate one with: ' +
    `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`);
}
export const JWT_SECRET  = secret;
export const JWT_EXPIRES = '7d';

// Avatar colours; a new user gets a random one
export const COLORS = ['#E8572A','#4A90A4','#6BAB5E','#9B59B6','#E67E22','#E91E63','#00BCD4','#3498DB','#1ABC9C','#F39C12'];
