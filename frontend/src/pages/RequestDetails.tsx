import { FileText } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import type { RequestDetail } from '../api/types'
import { useUser } from '../auth'
import { Page } from '../components/Page'
import { Scene } from '../components/Scene'
import { Timeline } from '../components/Timeline'
import { Button, Dialog, ErrorNotice, Load, Notice, Progress, Status, TextArea } from '../components/ui'
import { categoryTone } from '../tone'
import { dateTime, FEASIBILITY, money, number, score, URGENCY } from '../format'
import { fileSize } from './RequestForm'

export const show = {
  urgency: (n: number | null | undefined) => (n ? `${n}, ${URGENCY[n].split(':')[0]}` : 'Not given'),
  cost: (n: number | null | undefined) => (n == null ? 'Not given' : money(n)),
  people: (n: number | null | undefined) => (n == null ? 'Not given' : number(n)),
  feasibility: (n: number | null | undefined) => (n ? `${n}, ${FEASIBILITY[n]}` : 'Not rated'),
}

export function Files({ r }: { r: RequestDetail }) {
  return r.attachments.length ? (
    <ul className="stack stack-2">{r.attachments.map((a) => (
      <li key={a.id}><a className="row" href={`/api/attachments/${a.id}`} download><FileText size={18} aria-hidden />{a.name} <span className="caption">{fileSize(a.size)}</span></a></li>
    ))}</ul>
  ) : <p className="muted">No files were added.</p>
}

export function Conversation({ r }: { r: RequestDetail }) {
  return (
    <ul className="stack">{r.clarifications.map((c) => (
      <li key={c.id} className="stack stack-2">
        <div><p className="caption">Council officer asked, {dateTime(c.asked_at)}</p><p className="prose">{c.question}</p></div>
        {c.reply && <div><p className="caption">Reply, {dateTime(c.replied_at!)}</p><p className="prose">{c.reply}</p></div>}
      </li>))}</ul>
  )
}

const DECISION = { approved: 'Approved for funding', deferred: 'Deferred to a later round', rejected: 'Rejected' } as Record<string, string>

export function RequestDetails() {
  const { id } = useParams()
  const user = useUser()
  const state = useLocation().state as { sent?: boolean } | null
  const navigate = useNavigate()
  const request = useLoad<RequestDetail>(`/requests/${id}`)
  const [reply, setReply] = useState('')
  const [replyError, setReplyError] = useState('')
  const [answered, setAnswered] = useState(false)
  const [reopening, setReopening] = useState(false)
  const [reason, setReason] = useState('')
  const { busy, error, run } = useAction()
  const officer = user.role === 'officer'
  const r = request.data

  const act = (action: string, extra = {}) => run(async () => {
    const done = await api<RequestDetail>(`/requests/${id}/status`, 'PATCH', { action, version: r!.version, ...extra })
    request.set(done)
    setReopening(false)
    if (action === 'start_review' || action === 'reopen') navigate(`/requests/${id}/review`)
  })
  const open = r?.clarifications.find((c) => !c.reply)
  const answer = () => {
    if (!reply.trim()) { setReplyError('Write a reply.'); return }
    run(async () => {
      request.set(await api<RequestDetail>(`/clarifications/${open!.id}/reply`, 'POST', { reply }))
      setReply(''); setAnswered(true)
    })
  }
  const action = officer && r && (
    r.status === 'submitted' ? <Button busy={busy} onClick={() => act('start_review')}>Start review</Button>
    : r.status === 'in_review' ? <Link className="btn" to={`/requests/${id}/review`}>Continue review</Link>
    : r.status === 'validated' ? <Link className="btn" to="/priorities">Go to priorities</Link>
    : r.status === 'decision_pending' ? <Button kind="secondary" onClick={() => setReopening(true)}>Reopen review</Button>
    : r.status === 'deferred' ? <Button busy={busy} onClick={() => act('return_to_round')}>Return to a round</Button> : null)
  return (
    <Page title={r?.title ?? 'Request'} action={action || undefined} back={officer ? '/queue' : '/requests'} tone={r?.category ? categoryTone(r.category.name) : undefined}
      intro={r && <span className="row"><span>{r.reference ?? 'Draft'}</span><Status value={r.status} /></span>}>
      <Load from={request}>
        {(r) => (
          <>
            {state?.sent && r.status === 'submitted' && <Notice kind="success" title="Your request has been sent">Your reference number is <strong>{r.reference}</strong>. An officer will review it, and you can follow its progress on this page.</Notice>}
            {answered && <Notice kind="success">Your reply has been sent. An officer will continue the review.</Notice>}
            {!reopening && <ErrorNotice error={error} action={error?.code === 'changed' || error?.code === 'not_allowed_now' ? <div><Button kind="secondary" onClick={() => { request.reload() }}>Load the latest version</Button></div> : undefined} />}
            <div className="hero"><Scene category={r.category?.name} /><section className="panel"><Progress status={r.status} /></section></div>
            {!officer && open && (
              <section className="panel stack">
                <h2>An officer has a question</h2>
                <p className="prose">{open.question}</p>
                <TextArea label="Your reply" value={reply} maxLength={2000} error={replyError} onChange={(e) => { setReply(e.target.value); setReplyError('') }} />
                <div className="phone-full"><Button busy={busy} onClick={answer}>Send reply</Button></div>
              </section>
            )}
            {r.decision && (
              <section className="decided">
                <p className="strong">{DECISION[r.decision.outcome]}</p>
                <p className="prose">{r.decision.reason}</p>
                <p className="caption">{r.decision.officer}, {dateTime(r.decision.at)}</p>
                {r.status === 'deferred' && !officer && <p>It can be considered in a later round. You do not need to send it again.</p>}
              </section>
            )}
            <div className="split">
              <div className="stack stack-6">
                <section className="panel stack">
                  <h2>Details</h2>
                  <p className="prose">{r.description}</p>
                  <dl className="facts">
                    <div><dt>Neighbourhood</dt><dd>{r.neighbourhood?.name}</dd></div>
                    <div><dt>Category</dt><dd>{r.category?.name}</dd></div>
                    <div><dt>Urgency</dt><dd>{show.urgency(r.submitted.urgency)}</dd></div>
                    <div><dt>People affected</dt><dd>{show.people(r.submitted.people)}</dd></div>
                    <div><dt>Estimated cost</dt><dd>{show.cost(r.submitted.cost_sen)}</dd></div>
                    {r.submitter && <div><dt>Sent by</dt><dd>{r.submitter}</dd></div>}
                  </dl>
                </section>
                {r.confirmed?.urgency && (
                  <section className="panel stack">
                    <h2>Confirmed by an officer</h2>
                    <dl className="facts">
                      <div><dt>Urgency</dt><dd>{show.urgency(r.confirmed.urgency)}</dd></div>
                      <div><dt>People affected</dt><dd>{show.people(r.confirmed.people)}</dd></div>
                      <div><dt>Cost</dt><dd>{show.cost(r.confirmed.cost_sen)}</dd></div>
                      <div><dt>Feasibility</dt><dd>{show.feasibility(r.confirmed.feasibility)}</dd></div>
                      {r.priority != null && <div><dt>Priority</dt><dd>{score(r.priority)}</dd></div>}
                    </dl>
                  </section>
                )}
                <section className="panel stack"><h2>Files</h2><Files r={r} /></section>
                {r.clarifications.some((c) => c.reply || officer) && <section className="panel stack"><h2>Questions and replies</h2><Conversation r={r} /></section>}
              </div>
              <section className="panel stack"><h2>History</h2><Timeline events={r.events} /></section>
            </div>
          </>
        )}
      </Load>
      <Dialog open={reopening} title="Reopen this review?" onClose={() => setReopening(false)}>
        <p>The current score will no longer count. The request must be validated and scored again before a decision.</p>
        <TextArea label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} error={error?.fields.reason} />
        {error && !error.fields.reason && <ErrorNotice error={error} />}
        <div className="row"><Button busy={busy} onClick={() => act('reopen', { reason })}>Reopen review</Button><Button kind="secondary" onClick={() => setReopening(false)}>Cancel</Button></div>
      </Dialog>
    </Page>
  )
}
