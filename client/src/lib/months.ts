// The months a trip could happen in ("YYYY-MM"): on the New trip screen and when the organiser changes them on the Plan tab

// Same limit as the server (server/src/validation.ts)
export const MAX_WINDOW_MONTHS = 12

const pad = (n: number) => String(n).padStart(2, '0')

// This month and the next ones, as options like { value: "2027-03", label: "March 2027" }
export function nextMonths(count: number) {
  const now = new Date()
  const label = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
    return { value: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, label: label.format(d) }
  })
}

// How many months from `from` to `to`, both counted: "2027-03" to "2027-05" is 3
export const monthsBetween = (from: string, to: string) =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5)) - Number(from.slice(5)) + 1
