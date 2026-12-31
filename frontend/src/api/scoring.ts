import { plural } from '../format'
import { ApiError, api } from './client'

interface Result { scored: { fallback: string | null }[]; skipped: { reference: string; reason: string }[] }

/**
 * Scores a few requests at a time, so a slow AI model never holds one long call open. Each part is saved before the
 * next one starts. Returns a sentence about what happened.
 */
export async function scoreRequests(ids: number[], onProgress: (done: number) => void): Promise<string> {
  const all: Result = { scored: [], skipped: [] }
  onProgress(0)
  for (let at = 0; at < ids.length; at += 10) {
    try {
      const r = await api<Result>('/priority-runs', 'POST', { request_ids: ids.slice(at, at + 10) })
      all.scored.push(...r.scored)
      all.skipped.push(...r.skipped)
    } catch (e) {
      if (!at || !(e instanceof ApiError)) throw e
      throw new ApiError(e.status, e.code, `${describe(all)} Then it stopped: ${e.message}`, {}, e.reference)
    }
    onProgress(Math.min(at + 10, ids.length))
  }
  return describe(all)
}

function describe({ scored, skipped }: Result): string {
  const groups = (rows: [string, string][]) => {
    const by = new Map<string, string[]>()
    for (const [reason, name] of rows) by.set(reason, [...(by.get(reason) ?? []), name])
    return [...by]
  }
  const formula = groups(scored.flatMap((s) => (s.fallback ? [[s.fallback, ''] as [string, string]] : [])))
  return [
    `${plural(scored.length, 'request')} scored.`,
    ...formula.map(([reason, n]) => `The formula was used for ${n.length}: ${reason}`),
    ...groups(skipped.map((s) => [s.reason, s.reference])).map(([reason, names]) =>
      `Not scored: ${names.length > 5 ? plural(names.length, 'request') : names.join(', ')}. ${reason}`),
  ].join(' ')
}
