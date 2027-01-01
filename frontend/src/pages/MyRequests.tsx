import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import { useLoad } from '../api/hooks'
import type { RequestList, RequestSummary, StatusName } from '../api/types'
import { CategoryIcon } from '../components/Category'
import { Cell, type CellProps } from '../components/DataTable'
import { InstallCard } from '../components/Install'
import { Chips, ListBar } from '../components/ListBar'
import { Page } from '../components/Page'
import { Button, Empty, Load, Pager, Status, STATUSES, statusText } from '../components/ui'
import { date, plural } from '../format'
import { useWide } from '../navigation'
import { MY_SORTS } from '../sorting'
import { useListParams } from './useListParams'

export const requestPath = (r: { id: number; status: StatusName }) => (r.status === 'draft' ? `/requests/${r.id}/edit` : `/requests/${r.id}`)

export function MyRequests() {
  const wide = useWide()
  const p = useListParams()
  const status = p.get('status'), sort = p.get('sort') || 'newest'
  const query = new URLSearchParams({ page: String(p.page), size: '20', sort })
  for (const k of ['q', 'status']) if (p.get(k)) query.set(k, p.get(k))
  const list = useLoad<RequestList>(`/requests?${query}`, { keep: true })
  const waiting = useLoad<RequestList>('/requests?status=clarification&size=20', { keep: true })
  const counts = list.data?.status_counts
  const filtered = Boolean(p.q || status)
  const cell = (r: RequestSummary): CellProps => {
    const about = r.reference ? `${r.reference}, sent ${date(r.submitted_at!)}` : `Not sent yet, saved ${date(r.updated_at)}`
    const base = { to: requestPath(r), lead: <CategoryIcon name={r.category?.name} />, title: r.title || 'Untitled draft', sub: about }
    return wide ? { ...base, end: <Status value={r.status} /> } : { ...base, children: <span className="cell-line"><Status value={r.status} /></span> }
  }
  const rows = (items: RequestSummary[], label: string) => <ul className="cells" aria-label={label}>{items.map((r) => <li key={r.id}><Cell {...cell(r)} /></li>)}</ul>
  return (
    <Page title="My requests" intro="Tell the council what your community needs, and follow each request here." add={wide ? { label: 'New request', to: '/requests/new/edit' } : undefined}>
      {!wide && <InstallCard />}
      {!!waiting.data?.items.length && !filtered && (
        <section className="panel panel-flush">
          <div className="panel-head"><h2>{plural(waiting.data.total, 'question')} waiting for your reply</h2></div>
          {rows(waiting.data.items, 'Waiting for your reply')}
        </section>
      )}
      <ListBar search={{ label: 'Search title or reference', value: p.q, onChange: p.setQ }} sort={{ value: sort, onChange: p.set('sort'), options: MY_SORTS }}
        chips={<Chips label="Status" value={status} onChange={p.set('status')} options={[
          { value: '', text: 'All', count: counts && Object.values(counts).reduce((a, b) => a + b, 0) },
          // Statuses without requests would only be dead ends here.
          ...STATUSES.filter((s) => counts?.[s] || s === status).map((s) => ({ value: s as string, text: statusText(s), count: counts?.[s] ?? 0 }))]} />} />
      <Load from={list}>
        {(d) => (
          <section className="panel panel-flush" aria-label="Requests">
            {d.items.length ? (
              <>{rows(d.items, 'Requests')}<Pager {...d} onPage={(n) => p.change({ page: String(n) })} noun="request" /></>
            ) : filtered ? (
              <Empty title="No results for these filters" action={<Button kind="secondary" onClick={p.clear}>Clear filters</Button>}>Try a shorter search or another status.</Empty>
            ) : (
              <Empty people title="No requests yet" action={<Link className="btn" to="/requests/new/edit"><Plus size={18} aria-hidden />New request</Link>}>When your community needs something repaired, built or started, send it from here.</Empty>
            )}
          </section>
        )}
      </Load>
    </Page>
  )
}
