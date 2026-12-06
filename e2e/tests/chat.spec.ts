import { expect, test, type Browser, type Page } from '@playwright/test'

const newEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@test.dev`

async function signUp(page: Page, name: string) {
  await page.goto('/login?mode=signup')
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(newEmail())
  await page.getByLabel('Password', { exact: true }).fill('password1')
  await page.getByLabel('Repeat password').fill('password1')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

// The API with the token the app saved after sign-up
async function call(page: Page, method: 'POST', path: string, data?: object) {
  const token = await page.evaluate(() => localStorage.getItem('tp_token'))
  return page.request.fetch(path, { method, data, headers: { Authorization: `Bearer ${token}` } })
}

// The organiser Mia with a trip, and Theo, who joined it, each in their own browser
async function tripWithTwo(browser: Browser) {
  const mia = await (await browser.newContext()).newPage()
  const theo = await (await browser.newContext()).newPage()
  await signUp(mia, 'Mia')
  await signUp(theo, 'Theo')
  const { inviteCode: code } = await (await call(mia, 'POST', '/api/groups', { name: 'Bali with friends' })).json()
  expect((await call(theo, 'POST', `/api/groups/${code}/join`)).ok()).toBe(true)
  return { mia, theo, code: code as string }
}

const messages = (page: Page) => page.getByRole('list', { name: 'Messages' })

test('a message reaches the other member right away and is still there after a reload', async ({ browser }) => {
  const { mia, theo, code } = await tripWithTwo(browser)
  await mia.goto(`/trips/${code}/chat`)
  await theo.goto(`/trips/${code}/chat`)

  // System messages are saved too: the trip was created, then Theo joined, in that order
  await expect(messages(mia).getByText('Theo joined the trip.')).toBeVisible()
  await expect(messages(mia).getByRole('listitem').first()).toContainText('Trip "Bali with friends" created!')

  await mia.getByLabel('Message', { exact: true }).fill('See you in Bali!')
  await mia.getByRole('button', { name: 'Send' }).click()
  await expect(messages(mia).getByText('See you in Bali!')).toBeVisible()
  // Theo did not reload
  await expect(messages(theo).getByText('See you in Bali!')).toBeVisible()

  // After a reload the messages come from the database, oldest first
  await theo.reload()
  await expect(messages(theo).getByRole('listitem').last()).toContainText('See you in Bali!')
  await expect(messages(theo).getByText('Theo joined the trip.')).toBeVisible()
})

test('a long word or link without spaces wraps inside its bubble', async ({ browser }) => {
  const { mia, code } = await tripWithTwo(browser)
  await mia.goto(`/trips/${code}/chat`)
  const long = 'd'.repeat(120)
  await mia.getByLabel('Message', { exact: true }).fill(long)
  await mia.getByRole('button', { name: 'Send' }).click()

  const bubble = messages(mia).getByText(long)
  await expect(bubble).toBeVisible()
  const list = (await messages(mia).boundingBox())!
  const box = (await bubble.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(list.x)
  expect(box.x + box.width).toBeLessThanOrEqual(list.x + list.width)
})

test('a link in a message can be clicked and is readable on your own blue bubble', async ({ browser }) => {
  const { mia, code } = await tripWithTwo(browser)
  await mia.goto(`/trips/${code}/chat`)
  await mia.getByLabel('Message', { exact: true }).fill('Look at this one https://stay.invalid/rooms/1?check_in=2026-11-13')
  await mia.getByRole('button', { name: 'Send' }).click()

  const link = messages(mia).getByRole('link', { name: 'https://stay.invalid/rooms/1?check_in=2026-11-13' })
  await expect(link).toHaveAttribute('href', 'https://stay.invalid/rooms/1?check_in=2026-11-13')
  await expect(link).toHaveAttribute('target', '_blank')
  // The link takes the bubble's white text, not the blue link colour of the page
  const [color, background] = await link.evaluate(a => [getComputedStyle(a).color, getComputedStyle(a.closest('p')!).backgroundColor])
  expect(color).not.toBe(background)
})

test('new messages from others show as a red number on the chat button until the chat is opened', async ({ browser }, info) => {
  const { mia, theo, code } = await tripWithTwo(browser)
  await mia.goto(`/trips/${code}/chat`)
  await theo.goto(`/trips/${code}/plan`)
  // Computer: the round chat button; phone: the Chat tab at the bottom
  const phone = info.project.name === 'mobile'
  const chatButton = phone
    ? theo.getByRole('navigation', { name: 'Trip' }).getByRole('link', { name: /^Chat/ })
    : theo.getByRole('button', { name: /^Open group chat/ })
  await expect(chatButton).toBeVisible()
  // Wait until Theo's trip is open on the socket (the Plan tab shows the steps), so both messages arrive after it
  await expect(theo.getByRole('list', { name: 'Planning steps' })).toBeVisible()
  // The old messages of a trip opened for the first time count as read
  await expect(chatButton).not.toHaveAccessibleName(/unread/)

  for (const text of ['Who books the villa?', 'I can do it tonight']) {
    await mia.getByLabel('Message', { exact: true }).fill(text)
    await mia.getByRole('button', { name: 'Send' }).click()
    await expect(messages(mia).getByText(text)).toBeVisible()
  }
  await expect(chatButton).toHaveAccessibleName(/2 unread/)
  await expect(chatButton).toContainText('2')
  // Still there after a reload, because the last message seen is kept in the browser
  await theo.reload()
  await expect(chatButton).toHaveAccessibleName(/2 unread/)

  await chatButton.click()
  await expect(messages(theo).getByText('I can do it tonight')).toBeVisible()
  if (!phone) await expect(theo.getByRole('button', { name: 'Close group chat' })).not.toContainText('2')
  await theo.goto(`/trips/${code}/plan`)
  const again = phone
    ? theo.getByRole('navigation', { name: 'Trip' }).getByRole('link', { name: /^Chat/ })
    : theo.getByRole('button', { name: /^Open group chat/ })
  await expect(again).toBeVisible()
  await expect(again).not.toHaveAccessibleName(/unread/)
})

test('older messages load when the chat is scrolled to the top', async ({ browser }, info) => {
  const { mia, theo, code } = await tripWithTwo(browser)
  // 70 messages from Mia, sent with a plain socket so the test is quick; with the two system messages that is 72
  await mia.goto('/dashboard')
  const { io } = await import('socket.io-client')
  const token = await mia.evaluate(() => localStorage.getItem('tp_token'))
  const socket = io('http://localhost:3100', { auth: { token }, transports: ['websocket'] })
  await new Promise(resolve => { socket.once('joined', resolve); socket.emit('join', { code }) })
  let got = 0
  const all = new Promise<void>(resolve => socket.on('msg', () => { if (++got === 70) resolve() }))
  for (let i = 1; i <= 70; i++) socket.emit('msg', `Message ${i}`)
  await all
  socket.disconnect()

  // The chat opens with the newest 60: messages 11 to 70
  await theo.goto(`/trips/${code}/chat`)
  const list = messages(theo)
  await expect(list.getByText('Message 70', { exact: true })).toBeVisible()
  await expect(list.getByText('Message 11', { exact: true })).toHaveCount(1)
  await expect(list.getByText('Message 10', { exact: true })).toHaveCount(0)
  await expect(list.getByRole('button', { name: 'Show earlier messages' })).toBeAttached()

  // On a phone only the messages scroll, not the whole page with the message field
  // (on a computer the Chat tab is a card on the page, and the chat usually opens in its window instead)
  if (info.project.name === 'mobile') expect(await theo.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1)).toBe(true)

  // Scrolled to the top, the rest loads by itself, and there is nothing older any more
  await list.hover()
  await theo.mouse.wheel(0, -30000)
  await expect(list.getByText('Message 1', { exact: true })).toHaveCount(1)
  await expect(list.getByText('Trip "Bali with friends" created!')).toHaveCount(1)
  await expect(list.getByRole('button', { name: 'Show earlier messages' })).toHaveCount(0)
  // Every message once, in order
  await expect(list.getByText(/^Message \d+$/)).toHaveCount(70)
  await expect(list.getByText('Message 70', { exact: true })).toHaveCount(1)
})

// A real 1×1 PNG, so the browser can draw it, and the first bytes of a PDF, which is what the server checks
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')

async function sendFile(page: Page, file: { name: string; mimeType: string; buffer: Buffer }, text = '') {
  await page.locator('input[type="file"]').setInputFiles(file)
  await expect(page.getByText(/^(Photo|PDF) · /)).toBeVisible()
  if (text) await page.getByLabel('Message', { exact: true }).fill(text)
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('button', { name: 'Remove the file' })).toHaveCount(0)
}

test('a photo and a PDF sent in the chat reach the other member right away', async ({ browser }) => {
  const { mia, theo, code } = await tripWithTwo(browser)
  await mia.goto(`/trips/${code}/chat`)
  await theo.goto(`/trips/${code}/chat`)
  await expect(messages(theo).getByText('Theo joined the trip.')).toBeVisible()

  // A photo with words, and a PDF on its own, without any text
  await sendFile(mia, { name: 'beach.png', mimeType: 'image/png', buffer: PNG }, 'The beach from last year')
  await sendFile(mia, { name: 'tickets.pdf', mimeType: 'application/pdf', buffer: PDF })

  // Theo did not reload: the photo opens full size, and the PDF is a card with its name that downloads it
  await expect(messages(theo).getByRole('link', { name: /^Open the photo/ })).toBeVisible()
  await expect(messages(theo).getByText('The beach from last year')).toBeVisible()
  const pdf = messages(theo).getByRole('link', { name: /tickets\.pdf/ })
  await expect(pdf).toBeVisible()
  await expect(pdf).toHaveAttribute('download', 'tickets.pdf')

  // Both are saved with the messages, so they are still there after a reload
  await theo.reload()
  await expect(messages(theo).getByRole('link', { name: /^Open the photo/ })).toBeVisible()
  await expect(messages(theo).getByRole('link', { name: /tickets\.pdf/ })).toBeVisible()
})

test('a saved message is in Saved for everyone, and anyone can take it out', async ({ browser }) => {
  const { mia, theo, code } = await tripWithTwo(browser)
  await mia.goto(`/trips/${code}/chat`)
  await theo.goto(`/trips/${code}/chat`)
  await expect(messages(theo).getByText('Theo joined the trip.')).toBeVisible()

  // The .invalid domain never exists, so the link gets no card and only the bookmark next to the name
  await mia.getByLabel('Message', { exact: true }).fill('Download this app for the trams https://tram-app.invalid/get')
  await mia.getByRole('button', { name: 'Send' }).click()
  await expect(messages(theo).getByText(/Download this app for the trams/)).toBeVisible()

  // Theo saves Mia's message; Mia sees it as saved without reloading
  await messages(theo).getByRole('button', { name: 'Save this message' }).last().click()
  await expect(messages(mia).getByRole('button', { name: 'Remove from Saved' })).toBeVisible()

  // In Saved, Mia sees the link with the words around it, who sent it and who saved it
  await mia.getByRole('tab', { name: /^Saved/ }).click()
  const saved = mia.getByRole('list', { name: 'Saved' })
  await expect(saved.getByRole('listitem')).toHaveCount(1)
  await expect(saved).toContainText('tram-app.invalid')
  await expect(saved).toContainText('Download this app for the trams')
  await expect(saved).toContainText('You · saved by Theo')

  // Mia takes it out, and it is gone for Theo too
  await saved.getByRole('button', { name: /from Saved$/ }).click()
  await expect(mia.getByText('Nothing saved yet')).toBeVisible()
  await theo.getByRole('tab', { name: /^Saved/ }).click()
  await expect(theo.getByText('Nothing saved yet')).toBeVisible()
})

test('after a new name and photo, the other member sees them on old messages without reloading', async ({ browser }) => {
  const { mia, theo, code } = await tripWithTwo(browser)
  await mia.goto(`/trips/${code}/chat`)
  await theo.goto(`/trips/${code}/chat`)
  await expect(messages(theo).getByText('Theo joined the trip.')).toBeVisible()

  await mia.getByLabel('Message', { exact: true }).fill('See you at the airport')
  await mia.getByRole('button', { name: 'Send' }).click()
  await expect(messages(theo).getByText(/^Mia · /)).toBeVisible()

  // Mia changes her name and her photo in the profile (through the same API the Profile page uses)
  const token = await mia.evaluate(() => localStorage.getItem('tp_token'))
  const auth = { Authorization: `Bearer ${token}` }
  const upload = await mia.request.fetch('/api/files?kind=avatar', {
    method: 'POST', data: PNG, headers: { ...auth, 'Content-Type': 'application/octet-stream', 'X-File-Name': 'me.png' },
  })
  expect(upload.ok()).toBe(true)
  const { url } = await upload.json()
  expect((await mia.request.fetch('/api/auth/profile', { method: 'PATCH', data: { username: 'Mia Rose', photo: url }, headers: auth })).ok()).toBe(true)

  // Theo did not reload: the message she wrote before shows her new name and her photo
  await expect(messages(theo).getByText(/^Mia Rose · /)).toBeVisible()
  await expect(messages(theo).getByText(/^Mia · /)).toHaveCount(0)
  await expect(messages(theo).getByRole('img', { name: 'Mia Rose' })).toBeVisible()
})
