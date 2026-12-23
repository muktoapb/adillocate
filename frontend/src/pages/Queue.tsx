import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import type { Reference, RequestList } from '../api/types'
import { Page } from '../components/Page'
import { Button, Empty, ErrorNotice, Load, Notice, Pager, Select, Spark, Status, STATUSES, statusText, TextField } from '../components/ui'
import { amount, date, plural } from '../format'
import { useDebounced } from './useDebounced'

export default function Queue() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState(params.get('q') ?? '')
  const search = useDebounced(q)
  const [picked, setPicked] = useState<number[]>([])
  const [result, setResult] = useState<{ scored: unknown[]; skipped: { reference: string; reason: string }[] } | null>(null)
  const { busy, error, run } = useAction()
  const reference = useLoad<Reference>('/reference-data')
  const page = Number(params.get('page')) || 1
  const query = new URLSearchParams({ page: String(page), size: '20', q: search, sort: params.get('sort') ?? 'newest' })
  for (const k of ['status', 'neighbourhood_id', 'category_id']) if (params.get(k)) query.set(k, params.get(k)!)
  const list = useLoad<RequestList>(`/requests?${query}`)
  const set = (k: string, v: string) => {
    setPicked([])
    setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); return n }, { replace: k !== 'page' })
  }
  const clear = () => { setQ(''); setPicked([]); setParams({}, { replace: true }) }
  const scoreable = list.data?.items.filter((r) => r.status === 'validated').map((r) => r.id) ?? []
  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const scorePicked = () => run(async () => {
    setResult(await api('/priority-runs', 'POST', { request_ids: picked }))
    setPicked([]); list.reload()
  })
  return (
    <Page title="Request queue" intro="Check new requests, then score the validated ones.">
      <div className="filters">
        <TextField label="Search title or reference" type="search" value={q} onChange={(e) => { setQ(e.target.value); if (page > 1) set('page', '') }} />
        <Select label="Status" value={params.get('status') ?? ''} onChange={(e) => set('status', e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.filter((s) => s !== 'draft').map((s) => <option key={s} value={s}>{statusText(s)}{list.data ? ` (${list.data.status_counts[s] ?? 0})` : ''}</option>)}
        </Select>
        <Select label="Neighbourhood" value={params.get('neighbourhood_id') ?? ''} onChange={(e) => set('neighbourhood_id', e.target.value)}>
          <option value="">All neighbourhoods</option>{reference.data?.neighbourhoods.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
        </Select>
        <Select label="Category" value={params.get('category_id') ?? ''} onChange={(e) => set('category_id', e.target.value)}>
          <option value="">All categories</option>{reference.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select label="Sort by" value={params.get('sort') ?? 'newest'} onChange={(e) => set('sort', e.target.value)}>
          <option value="newest">Latest change</option><option value="oldest">Longest waiting</option>
          <option value="cost">Highest cost</option><option value="urgency">Most urgent</option>
        </Select>
      </div>
      <ErrorNotice error={error} />
      {result && <Notice kind="success" title={`${plural(result.scored.length, 'request')} scored`} action={<div><Link to="/priorities">See the priorities</Link></div>}>
        {result.skipped.map((s) => <p key={s.reference}>{s.reference}: {s.reason}</p>)}</Notice>}
      <Load from={list}>
        {(d) => (
          <section className="panel panel-flush" aria-label="Requests">
            {scoreable.length > 0 && (
              <div className="panel-head" style={{ borderBottom: '1px solid var(--line)' }}>
                <p className="caption">{picked.length ? `${plural(picked.length, 'validated request')} selected` : 'Select validated requests to score them together.'}</p>
                <div className="row">
                  <Button kind="quiet" onClick={() => setPicked(picked.length === scoreable.length ? [] : scoreable)}>{picked.length === scoreable.length ? 'Clear selection' : `Select all ${scoreable.length} on this page`}</Button>
                  {picked.length > 0 && <Button busy={busy} onClick={scorePicked}><Spark />Score {plural(picked.length, 'request')}</Button>}
                </div>
              </div>
            )}
            {d.items.length ? (
              <>
                <div className="scroll">
                  <table className="cards">
                    <thead><tr>{scoreable.length > 0 && <th><span className="sr">Select</span></th>}<th>Request</th><th>Neighbourhood</th><th>Status</th><th className="right">Urgency</th><th className="right">Cost (RM)</th><th className="right">Sent</th></tr></thead>
                    <tbody>{d.items.map((r) => (
                      <tr key={r.id} className={picked.includes(r.id) ? 'selected' : ''}>
                        {scoreable.length > 0 && <td>{r.status === 'validated' && <label className="check-target"><input type="checkbox" checked={picked.includes(r.id)} onChange={() => toggle(r.id)} /><span className="sr">Select {r.reference}</span></label>}</td>}
                        <td><div><Link className="title-link" to={`/requests/${r.id}`}>{r.title}</Link><p className="caption">{r.reference}, {r.category?.name}</p></div></td>
                        <td data-label="Neighbourhood">{r.neighbourhood?.name}</td>
                        <td data-label="Status"><Status value={r.status} /></td>
                        <td className="right" data-label="Urgency">{r.urgency}</td>
                        <td className="right" data-label="Cost (RM)">{amount(r.cost_sen!)}</td>
                        <td className="right nowrap" data-label="Sent">{date(r.submitted_at!)}</td>
                      </tr>))}</tbody>
                  </table>
                </div>
                <Pager {...d} noun="request" onPage={(p) => set('page', String(p))} />
              </>
            ) : <Empty title={params.size || search ? 'No results for these filters' : 'No requests yet'} action={params.size || search ? <Button kind="secondary" onClick={clear}>Clear filters</Button> : undefined}>
              {params.size || search ? 'Try a shorter search or fewer filters.' : 'Requests appear here as soon as representatives send them.'}</Empty>}
          </section>
        )}
      </Load>
    </Page>
  )
}
