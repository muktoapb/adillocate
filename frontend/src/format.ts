const zone = 'Asia/Kuala_Lumpur'
const whole = new Intl.NumberFormat('en-GB')
const cents = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const day = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' })
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' })

export const number = (n: number) => whole.format(n)
export const amount = (sen: number) => (sen % 100 ? cents : whole).format(sen / 100)
export const money = (sen: number) => `RM ${amount(sen)}`
export const score = (n: number) => n.toFixed(2)
export const percent = (n: number) => `${n.toFixed(1).replace(/\.0$/, '')}%`
// "Sept" is what en-GB gives for September; the design uses three letters.
export const date = (iso: string) => day.format(new Date(iso)).replace('Sept', 'Sep')
export const time = (iso: string | Date) => clock.format(new Date(iso))
export const dateTime = (iso: string) => `${date(iso)}, ${time(iso)}`
export const plural = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`

/** Reads an amount in ringgit as whole sen, without going through a decimal fraction. */
export function parseMoney(text: string): number | null | 'invalid' {
  const clean = text.replace(/[\s,]/g, '')
  if (!clean) return null
  const match = /^(\d{1,11})(?:\.(\d{1,2}))?$/.exec(clean)
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : 'invalid'
}
export const moneyText = (sen: number | null) =>
  sen === null ? '' : sen % 100 ? `${Math.floor(sen / 100)}.${String(sen % 100).padStart(2, '0')}` : String(sen / 100)

export const URGENCY: Record<number, string> = {
  1: 'Low: can wait a year', 2: 'Moderate: within months', 3: 'Significant: within weeks',
  4: 'High: getting worse now', 5: 'Critical: people are at risk now',
}
export const FEASIBILITY: Record<number, string> = {
  1: 'Very hard to deliver', 2: 'Hard: major obstacles', 3: 'Possible with some obstacles',
  4: 'Straightforward', 5: 'Ready to start',
}
export const POLICY = {
  urgent_first: { name: 'Urgent-first', about: 'Funds the most urgent requests first and skips any that no longer fit.' },
  balanced: { name: 'Balanced', about: 'Finds the highest total priority without giving one area more than its limit.' },
}
