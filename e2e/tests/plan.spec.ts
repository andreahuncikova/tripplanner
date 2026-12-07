import { expect, test, type Browser, type Page } from '@playwright/test'

const newEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@test.dev`
const pad = (n: number) => String(n).padStart(2, '0')
// "YYYY-MM" some months from now, so the tests work on any day
const monthFromNow = (n: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}` }

async function signUp(page: Page, name: string) {
  await page.goto('/login?mode=signup')
  await page.getByLabel('Your name').fill(name)
  await page.getByLabel('Email').fill(newEmail())
  await page.getByLabel('Password', { exact: true }).fill('password1')
  await page.getByLabel('Repeat password').fill('password1')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

async function call(page: Page, method: 'GET' | 'POST', path: string, data?: object) {
  const token = await page.evaluate(() => localStorage.getItem('tp_token'))
  return page.request.fetch(path, { method, data, headers: { Authorization: `Bearer ${token}` } })
}

// The organiser Mia and Theo, each in their own browser, both with the trip's Plan tab open
async function planWithTwo(browser: Browser, trip: object) {
  const mia = await (await browser.newContext()).newPage()
  const theo = await (await browser.newContext()).newPage()
  await signUp(mia, 'Mia')
  await signUp(theo, 'Theo')
  const { inviteCode: code } = await (await call(mia, 'POST', '/api/groups', trip)).json()
  expect((await call(theo, 'POST', `/api/groups/${code}/join`)).ok()).toBe(true)
  await mia.goto(`/trips/${code}/plan`)
  await theo.goto(`/trips/${code}/plan`)
  return { mia, theo, code: code as string }
}

const summary = async (page: Page, code: string) => (await call(page, 'GET', `/api/groups/${code}/summary`)).json()
const datesHeading = (page: Page) => page.getByRole('heading', { name: "Mark the days you can't travel" })
// The step that the group is in now, in the planning steps at the top of the card on the Plan tab
// A section in the switch (the bottom tabs on a phone), which is locked until the dates are confirmed
const sectionLink = (page: Page, name: string) => page.getByRole('link', { name: new RegExp(`^${name}`) }).first()
const currentStep = (page: Page) => page.getByRole('list', { name: 'Planning steps' }).locator('[aria-current="step"]')

test('the places are listed by votes, and a tie goes to the place the organiser voted for', async ({ browser }) => {
  const month = monthFromNow(2)
  const { mia, theo } = await planWithTwo(browser, { name: 'Summer', dates: { mode: 'find', fromMonth: month, toMonth: month } })
  for (const place of ['Paris', 'Barcelona', 'Lisbon']) {
    await mia.getByLabel('Suggest a place').fill(place)
    await mia.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(mia.getByRole('button', { name: new RegExp(`^${place}`) })).toBeVisible()
  }
  const places = (page: Page) => page.getByRole('group', { name: 'Destinations' }).locator('button[aria-pressed]')
  // Without votes they stay in the order they were suggested
  await expect(places(theo)).toHaveText([/Paris/, /Barcelona/, /Lisbon/])

  // Theo's vote moves Lisbon to the top for both
  await theo.getByRole('button', { name: /^Lisbon/ }).click()
  await expect(places(mia)).toHaveText([/Lisbon/, /Paris/, /Barcelona/])
  await expect(places(theo)).toHaveText([/Lisbon/, /Paris/, /Barcelona/])

  // 1 vote each: the organiser's place comes first, the one the Confirm button names
  await mia.getByRole('button', { name: /^Barcelona/ }).click()
  await expect(places(theo)).toHaveText([/Barcelona/, /Lisbon/, /Paris/])
  await expect(mia.getByRole('button', { name: 'Confirm Barcelona as destination' })).toBeVisible()
})

test('the group suggests places and votes, and the organiser confirms the winner', async ({ browser }) => {
  const month = monthFromNow(2)
  const { mia, theo, code } = await planWithTwo(browser, { name: 'Summer', dates: { mode: 'find', fromMonth: month, toMonth: month } })
  await expect(mia.getByRole('heading', { name: 'Step 1: Where should we go?' })).toBeVisible()
  await expect(currentStep(mia)).toHaveText(/Destination/)
  // The header is the same in every phase; while the group plans, Stays, Transport, Itinerary and Budget are locked
  await expect(sectionLink(mia, 'Plan')).not.toHaveAttribute('aria-disabled')
  for (const name of ['Stays', 'Transport', 'Itinerary', 'Budget']) await expect(sectionLink(mia, name)).toHaveAttribute('aria-disabled', 'true')

  await mia.getByLabel('Suggest a place').fill('Bali')
  await mia.getByRole('button', { name: 'Add' }).click()
  await theo.getByLabel('Suggest a place').fill('Lisbon')
  await theo.getByRole('button', { name: 'Add' }).click()
  // Each sees the other's suggestion without reloading
  await expect(mia.getByRole('button', { name: /^Lisbon/ })).toBeVisible()
  await expect(theo.getByRole('button', { name: /^Bali/ })).toBeVisible()

  // The same place twice would split the votes
  await theo.getByLabel('Suggest a place').fill('bali')
  await theo.getByRole('button', { name: 'Add' }).click()
  await expect(theo.getByRole('alert')).toContainText('already on the list')

  await theo.getByRole('button', { name: /^Bali/ }).click()
  await expect(theo.getByRole('button', { name: /^Bali/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(mia.getByText('1 of 2 voted · waiting for Mia')).toBeVisible()
  await mia.getByRole('button', { name: /^Bali/ }).click()
  // Under the list (on a computer the card at the top says it too)
  await expect(mia.getByText('2 of 2 voted').last()).toBeVisible()

  // Only the organiser confirms
  await expect(theo.getByRole('button', { name: /^Confirm/ })).toHaveCount(0)
  await mia.getByRole('button', { name: 'Confirm Bali as destination' }).click()
  await expect(datesHeading(mia)).toBeVisible()
  await expect(datesHeading(theo)).toBeVisible()
  await expect(currentStep(theo)).toHaveText(/Availability/)
  await expect(theo.getByRole('list', { name: 'Planning steps' })).toContainText('Destination, done')
  expect(await summary(mia, code)).toMatchObject({ phase: 'calendar', approvedDest: 'Bali' })
})

test('the place field offers places, chosen with the keyboard, and not the ones already on the list', async ({ browser }) => {
  const month = monthFromNow(2)
  const { mia, theo } = await planWithTwo(browser, { name: 'Summer', dates: { mode: 'find', fromMonth: month, toMonth: month } })
  // Both have the step open, so Theo gets Mia's place live
  for (const page of [mia, theo]) await expect(page.getByRole('heading', { name: 'Step 1: Where should we go?' })).toBeVisible()
  const field = mia.getByRole('combobox', { name: 'Suggest a place' })
  await field.fill('barc')
  await expect(mia.getByRole('option', { name: 'Barcelona, Spain' })).toBeVisible()
  // The arrow key highlights the first place and Enter picks it instead of adding what was typed
  await field.press('ArrowDown')
  await expect(mia.getByRole('option', { name: 'Barcelona, Spain' })).toHaveAttribute('aria-selected', 'true')
  await field.press('Enter')
  await expect(field).toHaveValue('Barcelona')
  await field.press('Enter')
  await expect(field).toHaveValue('')
  await expect(mia.getByRole('button', { name: /^Barcelona/ })).toBeVisible()
  await expect(theo.getByRole('button', { name: /^Barcelona/ })).toBeVisible()

  // Barcelona is on the list now, so Theo is not offered it again
  await theo.getByLabel('Suggest a place').fill('ba')
  await expect(theo.getByRole('option', { name: 'Bali, Indonesia' })).toBeVisible()
  await expect(theo.getByRole('option', { name: /^Barcelona/ })).toHaveCount(0)
})

test('everyone marks busy days, the organiser finds free windows and confirms the dates the group voted for', async ({ browser }) => {
  const month = monthFromNow(2)
  const { mia, theo, code } = await planWithTwo(browser, { name: 'Lisbon weekend', destination: 'Lisbon', dates: { mode: 'find', fromMonth: month, toMonth: month } })
  await expect(datesHeading(theo)).toBeVisible()

  // Theo cannot travel on the 10th; Mia's calendar shows it at once
  await theo.locator(`[data-day="${month}-10"]`).click()
  await expect(theo.locator(`[data-day="${month}-10"]`)).toHaveAttribute('aria-pressed', 'true')
  await expect(mia.locator(`[data-day="${month}-10"]`)).toHaveAttribute('aria-label', /Theo can't travel$/)

  await theo.getByRole('button', { name: "I'm done" }).click()
  await expect(mia.getByText('1 of 2 done')).toBeVisible()
  await expect(mia.getByText('Waiting for: Mia')).toBeVisible()

  // Only the organiser chooses the length and looks for the free windows
  await expect(theo.getByLabel('Trip length')).toHaveCount(0)
  await expect(theo.getByRole('button', { name: 'Find free dates' })).toHaveCount(0)
  // The length starts on 1 day, so four taps on + make 5 days
  await expect(mia.getByRole('group', { name: 'Trip length' })).toContainText('1 day')
  await expect(theo.getByText('1 day', { exact: true })).toBeVisible()
  await expect(mia.getByRole('button', { name: 'Shorter trip' })).toBeDisabled()
  for (let i = 0; i < 4; i++) await mia.getByRole('button', { name: 'Longer trip' }).click()
  await expect(mia.getByRole('group', { name: 'Trip length' })).toContainText('5 days')
  await expect(theo.getByText('5 days', { exact: true })).toBeVisible()
  // Mia has not pressed "I'm done", so she is asked first: until she marks her days, she counts as free
  await mia.getByRole('button', { name: 'Find free dates' }).click()
  const ask = mia.getByRole('dialog', { name: 'Find free dates now?' })
  await expect(ask).toContainText("Mia hasn't pressed I'm done yet")
  await ask.getByRole('button', { name: 'Cancel' }).click()
  await mia.getByRole('button', { name: "I'm done" }).click()
  await expect(theo.getByText('2 of 2 done')).toBeVisible()
  // Everyone is done: no question
  await mia.getByRole('button', { name: 'Find free dates' }).click()
  await expect(ask).toBeHidden()

  // Two windows: before and after the 10th. The card now asks for a vote
  await expect(theo.getByRole('button', { name: /^Vote for 1 – 9 / })).toBeVisible()
  await expect(theo.getByRole('heading', { name: 'Step 3: Vote for your dates' })).toBeVisible()
  await theo.getByRole('button', { name: /^Vote for 11 – / }).click()
  await expect(theo.getByRole('button', { name: /^Your vote 11 – / })).toBeVisible()
  // Each window shows who voted for it (avatars, and the names for screen readers), not only how many; Mia sees it at once
  const windows = mia.getByRole('group', { name: 'Free windows' })
  await expect(windows).toContainText('1 vote: Theo')
  await expect(windows).toContainText('0 votes')

  await mia.getByRole('button', { name: /^Confirm 11 – / }).click()
  const dialog = mia.getByRole('dialog', { name: 'Confirm the trip dates?' })
  await dialog.getByLabel('Trip dates').selectOption(`${month}-12`)
  await dialog.getByRole('button', { name: 'Confirm dates' }).click()
  await expect(theo.getByRole('heading', { name: "You're ready to go" })).toBeVisible()
  expect(await summary(mia, code)).toMatchObject({ phase: 'done', finalDate: `${month}-12`, tripDuration: 5 })

  // With the dates confirmed both planning steps are done, and the other sections open
  await expect(theo.getByRole('list', { name: 'Planning steps' })).toContainText('Dates, done')
  await expect(currentStep(theo)).toHaveCount(0)
  for (const name of ['Stays', 'Transport', 'Itinerary', 'Budget']) await expect(sectionLink(theo, name)).not.toHaveAttribute('aria-disabled')

  // The organiser can go back a step after a question; the group then votes again
  await expect(theo.getByRole('button', { name: 'Go back a step' })).toHaveCount(0)
  await mia.getByRole('button', { name: 'Go back a step' }).click()
  // The question says first what stays, so it does not sound like starting over
  const back = mia.getByRole('dialog', { name: 'Go back to voting on dates?' })
  await expect(back).toContainText('The free dates and the votes stay')
  await back.getByRole('button', { name: 'Go back' }).click()
  await expect(theo.getByRole('button', { name: /^Vote for 1 – 9 / })).toBeVisible()
  expect(await summary(mia, code)).toMatchObject({ phase: 'date_vote', finalDate: null })
})

test('the organiser can change the months while the group marks days, but not after the free windows are found', async ({ browser }) => {
  const month = monthFromNow(2), next = monthFromNow(3)
  const { mia, theo } = await planWithTwo(browser, { name: 'Lisbon weekend', destination: 'Lisbon', dates: { mode: 'find', fromMonth: month, toMonth: month } })
  await expect(datesHeading(theo)).toBeVisible()
  await theo.getByRole('button', { name: "I'm done" }).click()
  await expect(mia.getByText('1 of 2 done')).toBeVisible()
  // Only the organiser has the button
  await expect(theo.getByRole('button', { name: 'Change months' })).toHaveCount(0)

  await mia.getByRole('button', { name: 'Change months' }).click()
  const dialog = mia.getByRole('dialog', { name: 'Change the months' })
  await dialog.getByLabel('To', { exact: true }).selectOption(next)
  await dialog.getByRole('button', { name: 'Save months' }).click()
  await expect(dialog).toBeHidden()
  // Theo can go to the new month at once, and checks the new days: he is no longer done
  await theo.getByRole('button', { name: 'Next month' }).click()
  await expect(theo.locator(`[data-day="${next}-10"]`)).toBeVisible()
  await expect(mia.getByText('0 of 2 done')).toBeVisible()

  // Once the free windows are found, the months stay
  await mia.getByRole('button', { name: 'Find free dates' }).click()
  await mia.getByRole('dialog', { name: 'Find free dates now?' }).getByRole('button', { name: 'Find free dates' }).click()
  await expect(mia.getByRole('heading', { name: /Vote for your dates/ })).toBeVisible()
  await expect(mia.getByRole('button', { name: 'Change months' })).toHaveCount(0)
})

test('a day in the past cannot be marked', async ({ browser }) => {
  const month = monthFromNow(0)
  const { mia } = await planWithTwo(browser, { name: 'This month', destination: 'Prague', dates: { mode: 'find', fromMonth: month, toMonth: month } })
  await expect(datesHeading(mia)).toBeVisible()
  const today = new Date().getDate()
  test.skip(today === 1, 'no past day this month')
  await expect(mia.locator(`[data-day="${month}-01"]`)).toBeDisabled()
})
