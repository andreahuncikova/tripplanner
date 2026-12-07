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

const auth = async (page: Page) => ({ Authorization: `Bearer ${await page.evaluate(() => localStorage.getItem('tp_token'))}` })

// Mia's trip to Bali, 12 – 15 March 2027, which Theo joined; the dates are known, so the Stays tab is open
async function tripWithDates(browser: Browser) {
  const mia = await (await browser.newContext()).newPage()
  const theo = await (await browser.newContext()).newPage()
  await signUp(mia, 'Mia')
  await signUp(theo, 'Theo')
  const { inviteCode: code } = await (await mia.request.post('/api/groups', {
    data: { name: 'Bali', destination: 'Bali, Indonesia', currency: 'EUR', dates: { mode: 'known', start: '2027-03-12', end: '2027-03-15' } },
    headers: await auth(mia),
  })).json()
  expect((await theo.request.post(`/api/groups/${code}/join`, { headers: await auth(theo) })).ok()).toBe(true)
  return { mia, theo, code: code as string }
}

test('transport added on the Transport tab shows on its day in the itinerary, and its price goes into the budget once', async ({ browser }) => {
  const { mia, theo, code } = await tripWithDates(browser)
  await mia.goto(`/trips/${code}/transport`)
  await theo.goto(`/trips/${code}/itinerary`)
  const transport = mia.getByRole('region', { name: 'Transport', exact: true })
  await expect(transport).toContainText('No transport yet')

  await transport.getByRole('button', { name: 'Add transport' }).click()
  const dialog = mia.getByRole('dialog', { name: 'Add transport' })
  await dialog.getByRole('radio', { name: 'Train' }).click()
  await dialog.getByLabel('From').fill('Ubud')
  await dialog.getByLabel('To').fill('Uluwatu')
  await dialog.getByLabel('Day').selectOption('2027-03-13')
  await dialog.getByLabel('Departure').fill('09:15')
  await dialog.getByLabel('Arrival').fill('11:40')
  // A link that is no web address is refused with the reason
  await dialog.getByLabel('Booking link').fill('javascript:alert(1)')
  await dialog.getByLabel('Price').fill('48')
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Please paste the whole booking link')
  await dialog.getByLabel('Booking link').fill('https://tickets.invalid/ABC123')
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(transport).toContainText('Ubud → UluwatuTrain · 13 Mar · 09:15 – 11:40 · €48')
  await expect(transport.getByRole('link', { name: 'Open booking' })).toHaveAttribute('href', 'https://tickets.invalid/ABC123')

  // Theo sees it at once on the second day of the itinerary, above the activities, but cannot change it
  await theo.getByRole('group', { name: 'Days of the trip' }).getByRole('button', { name: /^Saturday 13 March/ }).click()
  const rides = theo.getByRole('list', { name: 'Transport on Saturday 13 March' })
  await expect(rides).toContainText('09:15Ubud → UluwatuTrain · arrives 11:40 · open booking')
  await theo.goto(`/trips/${code}/transport`)
  await expect(theo.getByRole('region', { name: 'Transport', exact: true }).getByRole('button', { name: 'Change Ubud → Uluwatu' })).toHaveCount(0)

  // Mia adds the price to the budget; the form is filled in, and afterwards the ride says so
  await transport.getByRole('button', { name: 'Add to budget' }).click()
  const expense = mia.getByRole('dialog', { name: 'Add expense' })
  await expect(expense.getByLabel('What was it?')).toHaveValue('Train Ubud → Uluwatu')
  await expect(expense.getByLabel('Amount', { exact: true })).toHaveValue('48')
  await expense.getByRole('button', { name: 'Add expense' }).click()
  await expect(expense).toBeHidden()
  await expect(transport).toContainText('In the budget ✓')
  await expect(transport.getByRole('button', { name: 'Add to budget' })).toHaveCount(0)
  await mia.goto(`/trips/${code}/budget`)
  await expect(mia.getByRole('region', { name: 'Settle up' })).toContainText('Theo owes youNot paid€24')

  // Moved to another day it leaves the second day; removed, it is gone for Theo too
  await mia.goto(`/trips/${code}/transport`)
  await transport.getByRole('button', { name: 'Change Ubud → Uluwatu' }).click()
  const change = mia.getByRole('dialog', { name: 'Change transport' })
  await change.getByLabel('Day').selectOption('2027-03-14')
  // A night train: arriving earlier than it leaves means the next day
  await change.getByLabel('Departure').fill('22:10')
  await change.getByLabel('Arrival').fill('07:05')
  await expect(change).toContainText('The next day.')
  await change.getByRole('button', { name: 'Save' }).click()
  await expect(change).toBeHidden()
  await expect(transport).toContainText('14 Mar · 22:10 – 07:05 (next day)')
  await transport.getByRole('button', { name: 'Change Ubud → Uluwatu' }).click()
  await change.getByRole('button', { name: 'Remove' }).click()
  await expect(transport).toContainText('No transport yet')
  await expect(theo.getByRole('region', { name: 'Transport', exact: true })).toContainText('No transport yet')
})

test('a flight the day before the trip shows as a travel day in the itinerary, without activities', async ({ browser }) => {
  const { mia, code } = await tripWithDates(browser)
  await mia.goto(`/trips/${code}/transport`)
  const transport = mia.getByRole('region', { name: 'Transport', exact: true })
  await transport.getByRole('button', { name: 'Add transport' }).click()
  const dialog = mia.getByRole('dialog', { name: 'Add transport' })
  await dialog.getByLabel('From').fill('Copenhagen')
  await dialog.getByLabel('To').fill('Denpasar')
  // The trip is 12 – 15 March; the day field also offers two travel days before and after it
  const day = dialog.getByLabel('Day')
  await expect(day.locator('option').first()).toHaveText('2 days before · Wed 10 Mar')
  await expect(day.locator('option').last()).toHaveText('2 days after · Wed 17 Mar')
  await day.selectOption('2027-03-11')
  await dialog.getByLabel('Departure').fill('21:40')
  await dialog.getByLabel('Arrival').fill('18:05')
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(transport).toContainText('Flight · 11 Mar · Day before the trip · 21:40 – 18:05 (next day)')

  // In the itinerary the Thursday before the trip is a travel day with only the flight
  await mia.goto(`/trips/${code}/itinerary`)
  await mia.getByRole('group', { name: 'Days of the trip' }).getByRole('button', { name: 'Thursday 11 March, day before the trip' }).click()
  const card = mia.getByRole('region', { name: 'Thursday 11 March' })
  await expect(card).toContainText('Day before the trip')
  await expect(mia.getByRole('list', { name: 'Transport on Thursday 11 March' })).toContainText('Copenhagen → Denpasar')
  await expect(card.getByRole('button', { name: 'Add to this day' })).toHaveCount(0)
})
