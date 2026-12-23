import { ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useLoad } from '../api/hooks'
import type { RequestList, RequestSummary, StatusName } from '../api/types'
import { Page } from '../components/Page'
import { Button, Empty, Load, Pager, Select, Status, STATUSES, statusText, TextField } from '../components/ui'
import { date, plural } from '../format'
import { useDebounced } from './useDebounced'

export const requestPath = (r: { id: number; status: StatusName }) => (r.status === 'draft' ? `/requests/${r.id}/edit` : `/requests/${r.id}`)

function Row({ r }: { r: RequestSummary }) {
  return (
    <li>
      <Link className="request-link" to={requestPath(r)}>
        <span className="row between" style={{ flexWrap: 'nowrap' }}><span className="strong">{r.title || 'Untitled draft'}</span><ChevronRight size={18} aria-hidden /></span>
        <span className="row between">
          <span className="caption">{r.reference ? `${r.reference}, sent ${date(r.submitted_at!)}` : `Not sent yet, saved ${date(r.updated_at)}`}</span>
          <Status value={r.status} />
        </span>
      </Link>
    </li>
  )
}

export function MyRequests() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const search = useDebounced(q)
  const query = new URLSearchParams({ page: String(page), size: '20', q: search })
  if (status) query.set('status', status)
  const list = useLoad<RequestList>(`/requests?${query}`)
  const waiting = useLoad<RequestList>('/requests?status=clarification&size=20')
  const filtered = Boolean(search || status)
  const create = <Link className="btn" to="/requests/new/edit"><Plus size={18} aria-hidden />New request</Link>
  return (
    <Page title="My requests" intro="Tell the council what your community needs, and follow each request here." action={create}>
      {!!waiting.data?.items.length && (
        <section className="panel panel-flush">
          <div className="panel-head"><h2>{plural(waiting.data.total, 'question')} waiting for your reply</h2></div>
          <ul className="divide">{waiting.data.items.map((r) => <Row key={r.id} r={r} />)}</ul>
        </section>
      )}
      <div className="filters">
        <TextField label="Search" hint="Title or reference" type="search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        <Select label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{statusText(s)}</option>)}
        </Select>
      </div>
      <Load from={list}>
        {(d) => (
          <section className="panel panel-flush" aria-label="Requests">
            {d.items.length ? (
              <><ul className="divide">{d.items.map((r) => <Row key={r.id} r={r} />)}</ul><Pager {...d} onPage={setPage} noun="request" /></>
            ) : filtered ? (
              <Empty title="No results for these filters" action={<Button kind="secondary" onClick={() => { setQ(''); setStatus('') }}>Clear filters</Button>}>Try a shorter search or another status.</Empty>
            ) : (
              <Empty people title="No requests yet" action={create}>When your community needs something repaired, built or started, send it from here.</Empty>
            )}
          </section>
        )}
      </Load>
    </Page>
  )
}
