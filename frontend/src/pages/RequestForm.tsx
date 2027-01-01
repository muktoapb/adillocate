import { FileText, Trash2, Upload } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { type ApiError, api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import type { FileInfo, Reference, RequestDetail } from '../api/types'
import { Page } from '../components/Page'
import { Scene } from '../components/Scene'
import { Button, Choices, Dialog, ErrorNotice, FieldError, Load, MoneyField, Notice, Select, TextArea, TextField } from '../components/ui'
import { useWide } from '../navigation'
import { categoryTone } from '../tone'
import { money, number, parseMoney, time, URGENCY } from '../format'
import { parsePeople, useDraft } from './useDraft'

const STEPS = ['The need', 'Size and cost', 'Files', 'Check and send']
export const fileSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)

export function RequestForm() {
  const { id = 'new' } = useParams()
  const navigate = useNavigate()
  const reference = useLoad<Reference>('/reference-data')
  const draft = useDraft(id)
  const { fields: f, change, server } = draft
  const [step, setStep] = useState(0)
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [deleting, setDeleting] = useState(false)
  const submitKey = useRef(crypto.randomUUID())
  const file = useRef<HTMLInputElement>(null)
  const top = useRef<HTMLHeadingElement>(null)
  const wide = useWide()
  const sending = useAction()
  const upload = useAction()
  const removing = useAction()

  const cost = parseMoney(f.cost), people = parsePeople(f.people)
  const problems: Record<string, string> = {}
  if (!f.title.trim()) problems.title = 'Enter a short title.'
  if (!f.description.trim()) problems.description = 'Describe the problem.'
  if (!f.neighbourhood_id) problems.neighbourhood_id = 'Choose a neighbourhood.'
  if (!f.category_id) problems.category_id = 'Choose a category.'
  if (!f.urgency) problems.urgency = 'Choose how urgent this is.'
  if (people === null) problems.people = 'Enter the number of people affected.'
  if (people === 'invalid') problems.people = 'Enter a whole number, such as 250.'
  if (cost === null) problems.cost_sen = 'Enter a cost of RM 0 or more.'
  if (cost === 'invalid') problems.cost_sen = 'Enter a cost of RM 0 or more, such as 12,500.'
  const inStep = [['title', 'description', 'neighbourhood_id', 'category_id'], ['urgency', 'people', 'cost_sen'], [], []]
  const show = (name: string) => (checked[name] ? (problems[name] ?? sending.error?.fields[name]) : undefined)
  const leave = (name: string) => () => setChecked((c) => ({ ...c, [name]: true }))
  const go = (n: number) => { setStep(n); requestAnimationFrame(() => top.current?.focus()) }
  const next = () => {
    const names = inStep[step]
    setChecked((c) => ({ ...c, ...Object.fromEntries(names.map((n) => [n, true])) }))
    if (names.some((n) => problems[n])) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"], fieldset[aria-describedby*="error"] input')?.focus())
      return
    }
    go(step + 1)
  }
  const send = () => {
    const bad = inStep.findIndex((names) => names.some((n) => problems[n]))
    if (bad >= 0) { setChecked(Object.fromEntries(inStep.flat().map((n) => [n, true]))); go(bad); return }
    sending.run(async () => {
      const saved = await draft.save()
      if (!saved) return
      const done = await api<RequestDetail>(`/requests/${saved.id}/submit`, 'POST', { version: saved.version, submit_key: submitKey.current })
      draft.forget()
      navigate(`/requests/${done.id}`, { replace: true, state: { sent: true } })
    })
  }
  const addFile = (chosen: File | undefined) => {
    if (!chosen) return
    upload.run(async () => {
      const saved = server ?? (await draft.save())
      if (!saved) return
      const form = new FormData()
      form.append('file', chosen)
      try {
        const a = await api<FileInfo>(`/requests/${saved.id}/attachments`, 'POST', form)
        draft.setLatest({ ...saved, attachments: [...saved.attachments, a] })
      } finally { if (file.current) file.current.value = '' }
    })
  }
  const removeFile = (a: FileInfo) => upload.run(async () => {
    await api(`/attachments/${a.id}`, 'DELETE')
    draft.setLatest({ ...server!, attachments: server!.attachments.filter((x) => x.id !== a.id) })
  })
  const deleteDraft = () => removing.run(async () => {
    if (server) await api(`/requests/${server.id}`, 'DELETE')
    draft.forget()
    navigate('/requests', { replace: true })
  })

  const files = server?.attachments ?? []
  const name = (list: { id: number; name: string }[] | undefined, x: number | null) => list?.find((i) => i.id === x)?.name ?? 'Not given'
  const uploadError = upload.error && (upload.error.fields.file ?? upload.error.message)
  const savedText = draft.saveError ? null : draft.savedAt ? `Draft saved at ${time(draft.savedAt)}` : server ? 'Draft saved' : 'Your draft saves by itself as you type.'

  const review: [string, ReactNode, number][] = [
    ['Title', f.title || 'Not given', 0], ['Description', f.description || 'Not given', 0],
    ['Neighbourhood', name(reference.data?.neighbourhoods, f.neighbourhood_id), 0], ['Category', name(reference.data?.categories, f.category_id), 0],
    ['Urgency', f.urgency ? URGENCY[f.urgency] : 'Not given', 1], ['People affected', typeof people === 'number' ? number(people) : 'Not given', 1],
    ['Estimated cost', typeof cost === 'number' ? money(cost) : 'Not given', 1],
    ['Files', files.length ? files.map((a) => a.name).join(', ') : 'None', 2],
  ]
  if (draft.loadError) return <Page title="New request"><Load from={{ data: null, error: draft.loadError, loading: false, reload: draft.reload, set: () => {} }}>{() => null}</Load></Page>
  return (
    <Page title={server?.title || 'New request'} back="/requests" tone={f.category_id && reference.data ? categoryTone(name(reference.data.categories, f.category_id)) : undefined}>
      <ol className="steps" aria-label="Steps">
        {STEPS.map((s, n) => <li key={s} className={n < step ? 'done' : ''} aria-current={n === step ? 'step' : undefined}>{s}</li>)}
      </ol>
      {draft.restored && !draft.saveError && <Notice>We restored changes that were kept on this device.</Notice>}
      {draft.saveError && <SaveProblem error={draft.saveError} retry={draft.save} latest={draft.discardLocal} />}
      <Load from={{ ...reference, data: draft.ready ? reference.data : null }}>
        {(lists) => (
          <div className="with-preview">
          <form className="panel stack stack-6 narrow-form" noValidate onSubmit={(e) => { e.preventDefault(); step === 3 ? send() : next() }}>
            <h2 ref={top} tabIndex={-1} style={{ outline: 'none' }}>{STEPS[step]}</h2>
            {step === 0 && <>
              <TextField label="Title" hint="Say what is needed and where, such as “Repair the drain on Jalan Melur”." maxLength={120} value={f.title} onChange={(e) => change({ title: e.target.value })} onBlur={leave('title')} error={show('title')} />
              <TextArea label="Description" hint="What is wrong, whom it affects and how long it has been happening. Leave out names, phone numbers and medical details." maxLength={4000} value={f.description} onChange={(e) => change({ description: e.target.value })} onBlur={leave('description')} error={show('description')} />
              <div className="cols">
                <Select label="Neighbourhood" value={f.neighbourhood_id ?? ''} onChange={(e) => change({ neighbourhood_id: Number(e.target.value) || null })} onBlur={leave('neighbourhood_id')} error={show('neighbourhood_id')}>
                  <option value="">Choose one</option>{lists.neighbourhoods.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                </Select>
                <Select label="Category" value={f.category_id ?? ''} onChange={(e) => change({ category_id: Number(e.target.value) || null })} onBlur={leave('category_id')} error={show('category_id')}>
                  <option value="">Choose one</option>{lists.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </div>
            </>}
            {step === 1 && <>
              <Choices legend="How urgent is it?" hint="A council officer will check this with you if needed." value={f.urgency} onChange={(urgency) => change({ urgency })} error={show('urgency')}
                options={[5, 4, 3, 2, 1].map((n) => { const [label, about] = URGENCY[n].split(': '); return { value: n, label, about: about[0].toUpperCase() + about.slice(1) } })} />
              <div className="cols">
                <TextField label="People affected" hint="Your best estimate" inputMode="numeric" autoComplete="off" value={f.people} onChange={(e) => change({ people: e.target.value })} onBlur={leave('people')} error={show('people')} />
                <MoneyField label="Estimated cost" hint="Your best estimate" value={f.cost} onChange={(e) => change({ cost: e.target.value })} onBlur={leave('cost_sen')} error={show('cost_sen')} />
              </div>
            </>}
            {step === 2 && <>
              <p>Photos and quotes help officers understand the need. This step is optional.</p>
              {files.length > 0 && <ul className="divide">{files.map((a) => (
                <li key={a.id} className="row between" style={{ padding: 'var(--space-2) 0' }}>
                  <a className="row" href={`/api/attachments/${a.id}`} download><FileText size={18} aria-hidden />{a.name} <span className="caption">{fileSize(a.size)}</span></a>
                  <Button kind="quiet" busy={upload.busy} onClick={() => removeFile(a)}>Remove<span className="sr"> {a.name}</span></Button>
                </li>))}</ul>}
              <div className="field">
                <input ref={file} id="file" type="file" className="sr" tabIndex={-1} aria-hidden accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => addFile(e.target.files?.[0])} />
                <p className="caption" id="file-hint">PDF, JPG or PNG. Up to 3 files of 5 MB each.</p>
                {files.length < 3 && <div><Button kind="secondary" icon={Upload} busy={upload.busy} aria-describedby="file-hint file-error" onClick={() => file.current?.click()}>{upload.busy ? 'Adding file' : 'Add a file'}</Button></div>}
                <div role="alert" id="file-error"><FieldError error={uploadError || undefined} /></div>
              </div>
            </>}
            {step === 3 && <>
              <p>Check your answers. After you send the request, its details can no longer be changed.</p>
              <dl className="divide">{review.map(([label, value, at]) => (
                <div key={label} className="row between" style={{ padding: 'var(--space-3) 0', alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                  <div><dt className="caption">{label}</dt><dd className="prose">{value}</dd></div>
                  <Button kind="quiet" onClick={() => go(at)}>Change<span className="sr"> {label.toLowerCase()}</span></Button>
                </div>))}</dl>
              {sending.error && <ErrorNotice error={sending.error} />}
            </>}
            <div className="row between">
              <div className="dock">
                {step > 0 && <Button kind="secondary" onClick={() => go(step - 1)}>Previous step</Button>}
                <Button type="submit" busy={sending.busy}>{step === 3 ? (sending.busy ? 'Sending request' : 'Send request') : 'Continue'}</Button>
              </div>
              <span className="caption" role="status">{savedText}</span>
              <Button kind="quiet" icon={Trash2} onClick={() => setDeleting(true)}>Delete draft</Button>
            </div>
          </form>
          {/* The card officers will see, filled in while the person types. It repeats the form, so screen readers skip it. */}
          {wide && (
            <div className="preview" aria-hidden>
              <h2>How officers will see it</h2>
              <div className="card">
                <div className="row"><span className="card-tag" style={{ background: 'var(--page)' }}>{f.category_id ? name(lists.categories, f.category_id) : 'Category'}</span></div>
                <h2 className={f.title.length > 60 ? 'long' : ''}>{f.title.trim() || 'Your title'}</h2>
                <Scene category={f.category_id ? name(lists.categories, f.category_id) : undefined} />
                <dl className="card-facts">
                  <div><dt>Cost</dt><dd>{typeof cost === 'number' ? money(cost) : 'RM'}</dd></div><div><dt>People affected</dt><dd>{typeof people === 'number' ? number(people) : '0'}</dd></div>
                  <div><dt>Neighbourhood</dt><dd>{f.neighbourhood_id ? name(lists.neighbourhoods, f.neighbourhood_id) : 'Where'}</dd></div>
                </dl>
              </div>
            </div>)}
          </div>
        )}
      </Load>
      <Dialog open={deleting} title="Delete this draft?" onClose={() => setDeleting(false)}>
        <p>The draft and its files will be removed. This cannot be undone.</p>
        <ErrorNotice error={removing.error} />
        <div className="row"><Button kind="danger" busy={removing.busy} onClick={deleteDraft}>Delete draft</Button><Button kind="secondary" onClick={() => setDeleting(false)}>Keep draft</Button></div>
      </Dialog>
    </Page>
  )
}

function SaveProblem({ error, retry, latest }: { error: ApiError; retry: () => void; latest: () => void }) {
  if (error.code === 'changed')
    return <Notice kind="error" title="This draft was changed somewhere else" action={<div><Button kind="secondary" onClick={latest}>Load the latest version</Button></div>}>Your changes here have not been sent. Copy anything you need before you load the latest version.</Notice>
  return <Notice kind="error" title="Your draft is not saved to the server yet" action={<div><Button kind="secondary" onClick={retry}>Try again</Button></div>}>{error.message} Your changes are kept on this device.</Notice>
}
