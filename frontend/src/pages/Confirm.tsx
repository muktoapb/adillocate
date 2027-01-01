import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import type { Option, Run, RunRequest } from '../api/types'
import { Page } from '../components/Page'
import { Button, Empty, ErrorNotice, Load, TextArea } from '../components/ui'
import { amount, money, plural } from '../format'
import { optionName } from './Compare'

export default function Confirm() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const run = useLoad<Run>(`/scenarios/${id}`)
  return (
    <Page title="Confirm the decision" back={`/scenarios/${id}`} intro="Check what will change. Approved and rejected requests cannot be changed afterwards.">
      <Load from={run}>
        {(r) => {
          const option = r.options.find((o) => o.id === Number(params.get('option')))
          return !option || r.options.some((o) => o.status === 'approved') || !option.funded_count
            ? <div className="panel"><Empty title="There is nothing to confirm here" action={<Link className="btn secondary" to={`/scenarios/${id}`}>Back to the comparison</Link>}>This run has already been decided, or the option is not available.</Empty></div>
            : <Decision run={r} option={option} />
        }}
      </Load>
    </Page>
  )
}

function Decision({ run, option }: { run: Run; option: Option }) {
  const navigate = useNavigate()
  const [declined, setDeclined] = useState<Record<number, string>>({})
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { busy, error, run: act } = useAction()
  const funded = run.requests.filter((r) => option.selected_ids.includes(r.id))
  const rest = run.requests.filter((r) => !option.selected_ids.includes(r.id))
  const rejected = rest.filter((r) => r.id in declined)
  const approve = () => {
    const bad: Record<string, string> = {}
    if (!reason.trim()) bad.reason = 'Enter a reason for the decision.'
    for (const r of rejected) if (!declined[r.id].trim()) bad[r.id] = `Enter a reason for rejecting ${r.reference}.`
    setErrors(bad)
    if (Object.keys(bad).length) { requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()); return }
    act(async () => {
      await api(`/scenarios/${option.id}/approve`, 'POST', { reason, rejected: rejected.map((r) => ({ request_id: r.id, reason: declined[r.id] })) })
      navigate(`/scenarios/${run.id}`, { replace: true, state: { approved: true } })
    })
  }
  const Row = ({ r }: { r: RunRequest }) => <><span><span className="strong">{r.title}</span><span className="caption" style={{ display: 'block' }}>{r.reference}, {r.neighbourhood}</span></span><span className="num nowrap">RM {amount(r.cost_sen)}</span></>
  return (
    <div className="split">
      <div className="stack">
        <section className="panel stack"><h2>{plural(funded.length, 'request')} will be approved</h2>
          <ul className="divide">{funded.map((r) => <li key={r.id} className="row between" style={{ padding: 'var(--space-3) 0', flexWrap: 'nowrap' }}><Row r={r} /></li>)}</ul></section>
        {rest.length > 0 && <section className="panel stack"><h2>{plural(rest.length - rejected.length, 'request')} will be deferred{rejected.length > 0 && ` and ${rejected.length} rejected`}</h2>
          <p className="muted">Deferred requests can return to a later round. Reject one only if it should not be considered again.</p>
          <ul className="divide">{rest.map((r) => (
            <li key={r.id} className="stack stack-2" style={{ padding: 'var(--space-3) 0' }}>
              <div className="row between" style={{ flexWrap: 'nowrap' }}><Row r={r} /></div>
              <label className="check-row"><input type="checkbox" checked={r.id in declined} onChange={(e) => setDeclined((d) => { const n = { ...d }; if (e.target.checked) n[r.id] = ''; else delete n[r.id]; return n })} />Reject instead<span className="sr"> {r.reference}</span></label>
              {r.id in declined && <TextArea label={`Reason for rejecting ${r.reference}`} hint="The representative will see this." value={declined[r.id]} onChange={(e) => setDeclined((d) => ({ ...d, [r.id]: e.target.value }))} error={errors[r.id]} />}
            </li>))}</ul></section>}
      </div>
      <section className="panel stack sticky">
        <h2>{optionName(option)}</h2>
        <dl className="facts"><div><dt>Budget</dt><dd>{money(run.budget_sen)}</dd></div><div><dt>To approve</dt><dd>{money(option.total_cost_sen)}</dd></div><div><dt>Left unspent</dt><dd>{money(option.unspent_sen)}</dd></div></dl>
        <TextArea label="Reason for this decision" hint="It is kept in the history, and representatives will see it." maxLength={2000} value={reason} onChange={(e) => { setReason(e.target.value); setErrors((x) => ({ ...x, reason: '' })) }} error={errors.reason} />
        <ErrorNotice error={error} action={error?.code === 'changed' ? <div><Link className="btn secondary" to="/scenarios">Run the scenario again</Link></div> : undefined} />
        <div className="row phone-full"><Button busy={busy} onClick={approve}>{busy ? 'Recording decision' : 'Approve scenario'}</Button><Link className="btn secondary" to={`/scenarios/${run.id}`}>Back</Link></div>
      </section>
    </div>
  )
}
