// The server for the tests, with an empty database in memory, so the real one on Atlas is never touched
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { MongoMemoryServer } from 'mongodb-memory-server'

const mongo = await MongoMemoryServer.create()

// Not "npx tsx", because on Windows npx cannot be started without a shell
const server = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
  cwd: fileURLToPath(new URL('../server', import.meta.url)),
  stdio: 'inherit',
  env: {
    ...process.env,
    // These win over server/.env
    MONGO_URI: mongo.getUri('tripplanner-e2e'),
    PORT: '3100',
    JWT_SECRET: 'e2e-tests-only-secret-not-used-anywhere-else',
    CLIENT_URL: 'http://localhost:5180',
    // No Google, Unsplash or real e-mails in the tests
    GOOGLE_PLACES_KEY: '',
    UNSPLASH_ACCESS_KEY: '',
    BREVO_API_KEY: '',
    // The tests cannot read e-mails, so the link comes in the answer
    EMAIL_DEV_LINKS: '1',
    // The tests try wrong passwords on purpose; on Render the limit stays 10
    AUTH_RATE_LIMIT: '1000',
    // One test sends 70 chat messages at once; on Render a person may send 10 in 10 seconds
    SOCKET_RATE_LIMIT: '20',
  },
})

async function stop() {
  server.kill()
  await mongo.stop()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
server.on('exit', async code => {
  await mongo.stop()
  process.exit(code ?? 0)
})
