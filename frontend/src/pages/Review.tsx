import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import type { RequestDetail } from '../api/types'
import { Page } from '../components/Page'
import { Button, Dialog, Empty, ErrorNotice, Load, MoneyField, Select, Status, TextArea, TextField } from '../components/ui'
import { categoryTone } from '../tone'
import { FEASIBILITY, moneyText, parseMoney, URGENCY } from '../format'
import { Conversation, Files, show } from './RequestDetails'
import { parsePeople } from './useDraft'

export default function Review() {
  const { id } = useParams()
  const navigate = useNavigate()
  const request = useLoad<RequestDetail>(`/requests/${id}`)
  const [v, setV] = useState({ urgency: '', people: '', cost: '', feasibility: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [dialog, setDialog] = useState<'ask' | 'reject' | null>(null)
  const [text, setText] = useState('')
  const { busy, error, run, setError } = useAction()
  const r = request.data
  useEffect(() => {
    if (!r) return
    const from = r.confirmed?.urgency ? r.confirmed : r.submitted
    setV({ urgency: String(from.urgency ?? ''), people: String(from.people ?? ''), cost: moneyText(from.cost_sen), feasibility: String(r.confirmed?.feasibility ?? '') })
  }, [r?.id, r?.version]) // eslint-disable-line react-hooks/exhaustive-deps

  const put = (k: keyof typeof v) => (e: { target: { value: string } }) => { setV((x) => ({ ...x, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: '' })) }
  const validate = () => {
    const people = parsePeople(v.people), cost = parseMoney(v.cost)
    const bad = {
      people: typeof people === 'number' ? '' : 'Enter a whole number, such as 250.',
      cost: typeof cost === 'number' ? '' : 'Enter a cost of RM 0 or more.',
      feasibility: v.feasibility ? '' : 'Rate how feasible this is.',
    }
    setErrors(bad)
    if (Object.values(bad).some(Boolean)) return
    run(async () => {
      await api(`/requests/${id}/status`, 'PATCH', { action: 'validate', version: r!.version, urgency: Number(v.urgency), people, cost_sen: cost, feasibility: Number(v.feasibility) })
      navigate(`/requests/${id}`, { replace: true })
    })
  }
  const close = () => { setDialog(null); setText(''); setError(null) }
  const sendDialog = () => run(async () => {
    if (dialog === 'ask') await api(`/requests/${id}/clarifications`, 'POST', { question: text, version: r!.version })
    else await api(`/requests/${id}/status`, 'PATCH', { action: 'reject', version: r!.version, reason: text })
    close()
    navigate(`/requests/${id}`, { replace: true })
  })
  return (
    <Page title={r ? `Review: ${r.title}` : 'Review'} back={`/requests/${id}`} tone={r?.category ? categoryTone(r.category.name) : undefined} intro={r && <span className="row"><span>{r.reference}</span><Status value={r.status} /></span>}>
      <Load from={request}>
        {(r) => r.status !== 'in_review' ? (
          <div className="panel"><Empty title="This request is not in review" action={<Link className="btn secondary" to={`/requests/${id}`}>Open the request</Link>}>Its status has changed, so there is nothing to review here.</Empty></div>
        ) : (
          <div className="split">
            <section className="panel stack stack-6">
              <div className="stack stack-2"><h2>Confirm the details</h2><p className="muted">Correct anything that is wrong. The representative’s original values are kept.</p></div>
              {!dialog && <ErrorNotice error={error} action={error?.status === 409 ? <div><Button kind="secondary" onClick={() => { setError(null); request.reload() }}>Load the latest version</Button></div> : undefined} />}
              <Select label="Urgency" hint={`Submitted: ${show.urgency(r.submitted.urgency)}`} value={v.urgency} onChange={put('urgency')}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}, {URGENCY[n]}</option>)}
              </Select>
              <div className="cols">
                <TextField label="People affected" hint={`Submitted: ${show.people(r.submitted.people)}`} inputMode="numeric" value={v.people} onChange={put('people')} error={errors.people} />
                <MoneyField label="Cost" hint={`Submitted: ${show.cost(r.submitted.cost_sen)}`} value={v.cost} onChange={put('cost')} error={errors.cost} />
              </div>
              <Select label="Feasibility" hint="How ready the council is to deliver this. Only officers rate this." value={v.feasibility} onChange={put('feasibility')} error={errors.feasibility}>
                <option value="">Choose a rating</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}, {FEASIBILITY[n]}</option>)}
              </Select>
              <div className="row">
                <div className="dock"><Button busy={busy} onClick={validate}>Validate request</Button><Button kind="secondary" onClick={() => setDialog('ask')}>Ask a question</Button></div>
                <Button kind="quiet" onClick={() => setDialog('reject')}>Reject request</Button>
              </div>
            </section>
            <div className="stack stack-6">
              <section className="panel stack">
                <h2>What was sent</h2><p className="prose">{r.description}</p>
                <dl className="facts">
                  <div><dt>Neighbourhood</dt><dd>{r.neighbourhood?.name}</dd></div><div><dt>Need index</dt><dd>{r.need_index} of 100</dd></div>
                  <div><dt>Category</dt><dd>{r.category?.name}</dd></div><div><dt>Sent by</dt><dd>{r.submitter}</dd></div>
                </dl>
              </section>
              <section className="panel stack"><h2>Files</h2><Files r={r} /></section>
              {r.clarifications.length > 0 && <section className="panel stack"><h2>Questions and replies</h2><Conversation r={r} /></section>}
            </div>
          </div>
        )}
      </Load>
      <Dialog open={dialog !== null} title={dialog === 'ask' ? 'Ask the representative' : 'Reject this request?'} onClose={close}>
        <p>{dialog === 'ask' ? 'The review pauses until they reply.' : 'This is final. The representative will see your reason.'}</p>
        <TextArea label={dialog === 'ask' ? 'Question' : 'Reason'} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} error={error?.fields.reason ?? error?.fields.question} />
        {error && !Object.keys(error.fields).length && <ErrorNotice error={error} />}
        <div className="row"><Button kind={dialog === 'reject' ? 'danger' : undefined} busy={busy} onClick={sendDialog}>{dialog === 'ask' ? 'Send question' : 'Reject request'}</Button><Button kind="secondary" onClick={close}>Cancel</Button></div>
      </Dialog>
    </Page>
  )
}
