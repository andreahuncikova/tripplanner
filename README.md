# TripPlanner

One place for a group of friends to plan a trip together: choose the destination and the dates, collect and vote on stays from different booking sites, plan the days, share the costs and settle up, with a group chat next to it all. Everything updates live for everyone in the trip.

Bachelor project, Web Development (PBA), Syddansk Erhvervsakademi, by Andrea Huncikova and Michaela Janceova.

## Try it

| | |
| --- | --- |
| Web app | https://tripplanner-virid.vercel.app |
| Server (API) | https://tripplanner-d1by.onrender.com, status at [/api/health](https://tripplanner-d1by.onrender.com/api/health) |
| Test log-in | `test.user@gmail.com` / `testuser` |

The test account has two demo trips with made-up data: *Easter trip* is fully planned, *Summer 2027* is still choosing its destination. The server runs on Render's free plan and sleeps when nobody uses it, so the first request after a while can take about a minute.

## Features

- Sign up, log in, profile with name, photo, e-mail and password, "Forgot password?"
- Create a trip, invite friends with a link or a code
- Planning steps: suggest and vote on destinations, mark the days you cannot travel, vote on the free date windows; groups that already know the destination or the dates skip those steps
- Stays: paste a link from Booking, Airbnb and other sites and get a card with photo, title, price and location; like, sort into areas, choose the nights, mark as booked, see nights without a stay
- Transport: flights, trains, buses and cars, shown on their day
- Itinerary: the trip as a calendar with activities and where the group sleeps each night
- Budget: expenses in any currency, split equally or by amounts, who pays whom, payment status
- Chat: messages, photos and PDFs, link previews, a Saved list, who is online and typing
- Works on phones and can be installed as an app (PWA)

## Tech

| Part | Technology | Hosted on |
| --- | --- | --- |
| Client | React 19, TypeScript, Vite, React Router, Tailwind CSS 4, Socket.IO client | Vercel |
| Server | Node.js, Express, Socket.IO, TypeScript, JWT, bcrypt | Render |
| Database | MongoDB Atlas with Mongoose; files in GridFS | MongoDB Atlas |
| Tests | Vitest and Supertest (unit and API), Playwright (end to end), GitHub Actions | GitHub |

Live data (votes, chat, stays, expenses) goes over Socket.IO; log-in, files and link previews use the REST API.

## Project structure

```
client/          React + TypeScript frontend, deployed on Vercel
server/          Express + Socket.IO backend (source in server/src), deployed on Render
shared/          types and logic shared by the client and the server
e2e/             end-to-end tests (Playwright)
```

The app as it was before the bachelor project is kept under the git tag `baseline-pre-bachelor`. Everything after it is new work:

```
git log baseline-pre-bachelor..main
```

## Running locally

Needs Node.js 24 and a MongoDB connection string (a free MongoDB Atlas cluster works).

Server:

```
cd server
cp .env.example .env   # then fill in MONGO_URI and JWT_SECRET
npm install
npm run dev
```

The server (API only) runs on http://localhost:3000. `.env.example` explains every setting; the optional keys (Google Places, Brevo e-mail, Unsplash) can stay empty, and the app works without them.

Client (in a second terminal):

```
cd client
npm install
npm run dev
```

Open http://localhost:5173. Requests to /api and /socket.io are forwarded to the server on port 3000.

## Tests

Unit and API tests (run in `server/`):

```
npm test            # Vitest, also run by GitHub Actions on every push
npm run typecheck   # check types without building
npm run build       # compile TypeScript to dist/
npm start           # run the compiled server (used on Render)
```

End-to-end tests (run in `e2e/`):

```
npm install
npx playwright install chromium   # once, downloads the test browser
npm test                          # starts its own server, client and empty database, then runs the tests
npm run test:ui                   # the same with Playwright's window, to watch the tests step by step
```

The tests never use the real database: each run starts an empty MongoDB in memory. GitHub Actions runs them on every push, on a desktop and a phone screen.

## Deployment

Every push to `main` is deployed automatically.

- **Vercel** builds `client/` (`npm run build`, output `dist`). Environment variable: `VITE_API_URL` = the Render address. `client/vercel.json` sends every path to `index.html` and sets the security headers.
- **Render** runs `server/`: `npm run build` compiles the TypeScript into `dist/`, and `npm start` runs it. Environment variables: `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` = the Vercel address, and the optional keys from `.env.example`.
