import { type FormEvent, type ReactNode, useState } from 'react'
import { useParams } from 'react-router'
import { type ApiError, api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import type { Role } from '../api/types'
import { useUser } from '../auth'
import { Page } from '../components/Page'
import { Button, Dialog, Empty, ErrorNotice, Load, Notice, Pager, Select, TextField } from '../components/ui'
import { dateTime } from '../format'
import AiSettings from './AiSettings'

interface Account { id: number; name: string; email: string; role: Role; active: boolean; must_change_password: boolean; temporary_password?: string }
interface Area { id: number; name: string; need_index: number; data_source: string; active: boolean }
interface Category { id: number; name: string; active: boolean }
interface Version { id: number; name: string; urgency_weight: number; impact_weight: number; need_weight: number; feasibility_weight: number; active: boolean; created_at: string }
const ROLES: Record<Role, string> = { representative: 'Community representative', officer: 'Council officer', administrator: 'Administrator' }
const State = ({ active }: { active: boolean }) => <span className={active ? '' : 'muted'}>{active ? 'Active' : 'Deactivated'}</span>

export default function Admin() {
  const { tab } = useParams()
  switch (tab) {
    case 'users': return <Users />
    case 'neighbourhoods': return <Areas />
    case 'categories': return <Categories />
    case 'scoring': return <Scoring />
    case 'settings': return <AiSettings />
    case 'history': return <History />
    default: return <Page title="Page not found"><div className="panel"><Empty title="Page not found">Use the menu to find what you need.</Empty></div></Page>
  }
}

function FormDialog({ title, open, onClose, onSave, busy, error, children, save = 'Save changes' }: {
  title: string; open: boolean; onClose: () => void; onSave: () => void; busy: boolean; error: ApiError | null; children: ReactNode; save?: string
}) {
  return (
    <Dialog open={open} title={title} onClose={onClose}>
      <form className="stack" noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); onSave() }}>
        {children}
        {error && !Object.keys(error.fields).length && <ErrorNotice error={error} />}
        <div className="row"><Button type="submit" busy={busy}>{save}</Button><Button kind="secondary" onClick={onClose}>Cancel</Button></div>
      </form>
    </Dialog>
  )
}

function Active({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return <label className="row" style={{ minHeight: 44 }}><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />Active</label>
}

function Users() {
  const me = useUser()
  const list = useLoad<Account[]>('/admin/users')
  const [edit, setEdit] = useState<Partial<Account> | null>(null)
  const [issued, setIssued] = useState<{ name: string; password: string } | null>(null)
  const { busy, error, run, setError } = useAction()
  const open = (u: Partial<Account>) => { setError(null); setEdit(u) }
  const finish = (u: Account) => { if (u.temporary_password) setIssued({ name: u.name, password: u.temporary_password }); setEdit(null); list.reload() }
  const save = () => run(async () => finish(edit!.id
    ? await api(`/admin/users/${edit!.id}`, 'PATCH', { name: edit!.name, role: edit!.role, active: edit!.active })
    : await api('/admin/users', 'POST', { name: edit!.name ?? '', email: edit!.email ?? '', role: edit!.role })))
  const reset = () => run(async () => finish(await api(`/admin/users/${edit!.id}`, 'PATCH', { reset_password: true })))
  return (
    <Page title="Users" intro="There is no public sign-up. Every account is created here." action={<Button onClick={() => open({ role: 'representative' })}>Add a user</Button>}>
      {issued && <Notice kind="success" title={`Temporary password for ${issued.name}`} action={<div><Button kind="secondary" onClick={() => setIssued(null)}>Hide it</Button></div>}><p><code className="lead strong">{issued.password}</code></p><p>Give it to them privately. It is shown only once, and they must change it when they sign in.</p></Notice>}
      <Load from={list}>{(d) => (
        <div className="panel panel-flush scroll"><table className="cards"><thead><tr><th>Name</th><th>Role</th><th>Status</th><th><span className="sr">Actions</span></th></tr></thead>
          <tbody>{d.map((u) => <tr key={u.id}><td><div><span className="strong">{u.name}</span><p className="caption">{u.email}</p></div></td><td data-label="Role">{ROLES[u.role]}</td><td data-label="Status"><div><State active={u.active} />{u.must_change_password && <p className="caption">Has a temporary password</p>}</div></td><td className="right"><Button kind="quiet" onClick={() => open(u)}>Edit<span className="sr"> {u.name}</span></Button></td></tr>)}</tbody></table></div>)}</Load>
      <FormDialog title={edit?.id ? 'Edit user' : 'Add a user'} open={!!edit} onClose={() => setEdit(null)} onSave={save} busy={busy} error={error} save={edit?.id ? 'Save changes' : 'Add user'}>
        <TextField label="Name" value={edit?.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={error?.fields.name} />
        {!edit?.id && <TextField label="Email" type="email" value={edit?.email ?? ''} onChange={(e) => setEdit({ ...edit, email: e.target.value })} error={error?.fields.email} />}
        <Select label="Role" value={edit?.role ?? 'representative'} disabled={edit?.id === me.id} onChange={(e) => setEdit({ ...edit, role: e.target.value as Role })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        {edit?.id && edit.id !== me.id && <><Active value={!!edit.active} onChange={(active) => setEdit({ ...edit, active })} /><div><Button kind="quiet" busy={busy} onClick={reset}>Issue a new temporary password</Button></div></>}
      </FormDialog>
    </Page>
  )
}

function Areas() {
  const list = useLoad<Area[]>('/admin/neighbourhoods')
  const [edit, setEdit] = useState<(Partial<Omit<Area, 'need_index'>> & { need: string }) | null>(null)
  const { busy, error, run, setError } = useAction()
  const open = (a?: Area) => { setError(null); setEdit(a ? { ...a, need: String(a.need_index) } : { need: '' }) }
  const save = () => run(async () => {
    const body = { name: edit!.name ?? '', need_index: edit!.need.trim() || null, data_source: edit!.data_source ?? '' }
    await (edit!.id ? api(`/admin/neighbourhoods/${edit!.id}`, 'PATCH', { ...body, active: edit!.active }) : api('/admin/neighbourhoods', 'POST', body))
    setEdit(null); list.reload()
  })
  return (
    <Page title="Neighbourhoods" intro="The need index runs from 0 to 100 and counts towards each score. Changing it marks existing scores as out of date." action={<Button onClick={() => open()}>Add a neighbourhood</Button>}>
      <Load from={list}>{(d) => (
        <div className="panel panel-flush scroll"><table className="cards"><thead><tr><th>Neighbourhood</th><th className="right">Need index</th><th>Data source</th><th>Status</th><th><span className="sr">Actions</span></th></tr></thead>
          <tbody>{d.map((a) => <tr key={a.id}><td className="strong">{a.name}</td><td className="right" data-label="Need index">{a.need_index}</td><td data-label="Source">{a.data_source}</td><td data-label="Status"><State active={a.active} /></td><td className="right"><Button kind="quiet" onClick={() => open(a)}>Edit<span className="sr"> {a.name}</span></Button></td></tr>)}</tbody></table></div>)}</Load>
      <FormDialog title={edit?.id ? 'Edit neighbourhood' : 'Add a neighbourhood'} open={!!edit} onClose={() => setEdit(null)} onSave={save} busy={busy} error={error} save={edit?.id ? 'Save changes' : 'Add neighbourhood'}>
        <TextField label="Name" value={edit?.name ?? ''} onChange={(e) => setEdit({ ...edit!, name: e.target.value })} error={error?.fields.name} />
        <TextField label="Need index" hint="A whole number from 0 to 100" inputMode="numeric" value={edit?.need ?? ''} onChange={(e) => setEdit({ ...edit!, need: e.target.value })} error={error?.fields.need_index} />
        <TextField label="Data source" hint="Where the index comes from" value={edit?.data_source ?? ''} onChange={(e) => setEdit({ ...edit!, data_source: e.target.value })} error={error?.fields.data_source} />
        {edit?.id && <Active value={!!edit.active} onChange={(active) => setEdit({ ...edit, active })} />}
      </FormDialog>
    </Page>
  )
}

function Categories() {
  const list = useLoad<Category[]>('/admin/categories')
  const [edit, setEdit] = useState<Partial<Category> | null>(null)
  const { busy, error, run, setError } = useAction()
  const open = (c: Partial<Category>) => { setError(null); setEdit(c) }
  const save = () => run(async () => {
    await (edit!.id ? api(`/admin/categories/${edit!.id}`, 'PATCH', { name: edit!.name, active: edit!.active }) : api('/admin/categories', 'POST', { name: edit!.name ?? '' }))
    setEdit(null); list.reload()
  })
  return (
    <Page title="Categories" intro="Deactivated categories cannot be chosen for new requests. Old requests keep them." action={<Button onClick={() => open({})}>Add a category</Button>}>
      <Load from={list}>{(d) => (
        <div className="panel panel-flush scroll"><table className="cards"><thead><tr><th>Category</th><th>Status</th><th><span className="sr">Actions</span></th></tr></thead>
          <tbody>{d.map((c) => <tr key={c.id}><td className="strong">{c.name}</td><td data-label="Status"><State active={c.active} /></td><td className="right"><Button kind="quiet" onClick={() => open(c)}>Edit<span className="sr"> {c.name}</span></Button></td></tr>)}</tbody></table></div>)}</Load>
      <FormDialog title={edit?.id ? 'Edit category' : 'Add a category'} open={!!edit} onClose={() => setEdit(null)} onSave={save} busy={busy} error={error} save={edit?.id ? 'Save changes' : 'Add category'}>
        <TextField label="Name" value={edit?.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={error?.fields.name} />
        {edit?.id && <Active value={!!edit.active} onChange={(active) => setEdit({ ...edit, active })} />}
      </FormDialog>
    </Page>
  )
}

const WEIGHTS = [['urgency_weight', 'Urgency'], ['impact_weight', 'Public impact'], ['need_weight', 'Area need'], ['feasibility_weight', 'Feasibility']] as const

function Scoring() {
  const list = useLoad<Version[]>('/admin/scoring-versions')
  const [form, setForm] = useState<Record<string, string> | null>(null)
  const [activating, setActivating] = useState<Version | null>(null)
  const { busy, error, run, setError } = useAction()
  const total = form ? WEIGHTS.reduce((s, [k]) => s + (Number(form[k]) || 0), 0) : 0
  const start = () => {
    const now = list.data?.find((v) => v.active)
    setError(null)
    setForm({ name: `Formula v${(list.data?.length ?? 0) + 1}`, ...Object.fromEntries(WEIGHTS.map(([k]) => [k, String(now?.[k] ?? 25)])) })
  }
  const save = () => run(async () => {
    await api('/admin/scoring-versions', 'POST', { name: form!.name, ...Object.fromEntries(WEIGHTS.map(([k]) => [k, form![k].trim() || null])) })
    setForm(null); list.reload()
  })
  const activate = () => run(async () => { await api(`/admin/scoring-versions/${activating!.id}/activate`, 'POST'); setActivating(null); list.reload() })
  return (
    <Page title="Scoring" intro="Each set of weights is a separate version. Old scores keep the version they were made with." action={<Button onClick={start}>Create a version</Button>}>
      <Load from={list}>{(d) => (
        <div className="panel panel-flush scroll"><table className="cards"><thead><tr><th>Version</th>{WEIGHTS.map(([k, t]) => <th key={k} className="right">{t}</th>)}<th>Status</th></tr></thead>
          <tbody>{d.map((v) => <tr key={v.id}><td><div><span className="strong">{v.name}</span><p className="caption">{dateTime(v.created_at)}</p></div></td>{WEIGHTS.map(([k, t]) => <td key={k} className="right" data-label={t}>{v[k]}%</td>)}
            <td data-label="Status">{v.active ? <span className="strong">In use</span> : <Button kind="quiet" onClick={() => { setError(null); setActivating(v) }}>Use this version<span className="sr">, {v.name}</span></Button>}</td></tr>)}</tbody></table></div>)}</Load>
      <Notice>These weights belong to the formula. Settings decides whether the formula or the AI model sets the priority scores. With the AI model, the formula is still calculated for comparison, and it steps in when the model cannot answer.</Notice>
      <FormDialog title="Create a version" open={!!form} onClose={() => setForm(null)} onSave={save} busy={busy} error={error} save="Create version">
        <TextField label="Name" value={form?.name ?? ''} onChange={(e) => setForm({ ...form!, name: e.target.value })} error={error?.fields.name} />
        <div className="cols">{WEIGHTS.map(([k, t]) => <TextField key={k} label={`${t} (%)`} inputMode="numeric" value={form?.[k] ?? ''} onChange={(e) => setForm({ ...form!, [k]: e.target.value })} error={error?.fields[k]} />)}</div>
        <p role="status" className="strong">Total: {total}%{total !== 100 && '. The weights must total 100%.'}</p>
        {error?.fields.weights && <Notice kind="error">{error.fields.weights}</Notice>}
      </FormDialog>
      <Dialog open={!!activating} title={`Use ${activating?.name}?`} onClose={() => setActivating(null)}>
        <p>New scores will use these weights. Existing scores stay as they are and are marked out of date until officers score them again.</p>
        <ErrorNotice error={error} />
        <div className="row"><Button busy={busy} onClick={activate}>Use this version</Button><Button kind="secondary" onClick={() => setActivating(null)}>Cancel</Button></div>
      </Dialog>
    </Page>
  )
}

const text = (v: Record<string, unknown> | null) => v ? Object.entries(v).map(([k, x]) => `${k.replaceAll('_', ' ')}: ${x === true ? 'yes' : x === false ? 'no' : x || 'none'}`).join(', ') : ''
interface Events { total: number; page: number; size: number; items: { id: number; action: string; subject: string; old: Record<string, unknown> | null; new: Record<string, unknown> | null; administrator: string; at: string }[] }

function History() {
  const [page, setPage] = useState(1)
  const list = useLoad<Events>(`/admin/events?page=${page}`)
  return (
    <Page title="Administration history" intro="Every change made by an administrator. It cannot be edited.">
      <Load from={list}>{(d) => (
        <div className="panel panel-flush">{d.items.length ? <><div className="scroll"><table className="cards"><thead><tr><th>Change</th><th>Before</th><th>After</th><th>By</th></tr></thead>
          <tbody>{d.items.map((e) => <tr key={e.id}><td><div><span className="strong">{e.subject}</span><p className="caption">{e.action.replaceAll('_', ' ')}</p></div></td><td data-label={e.old ? 'Before' : undefined}>{text(e.old)}</td><td data-label={e.new ? 'After' : undefined}>{text(e.new)}</td><td data-label="By"><div>{e.administrator}<p className="caption">{dateTime(e.at)}</p></div></td></tr>)}</tbody></table></div>
          <Pager {...d} noun="change" onPage={setPage} /></> : <Empty title="No changes yet">Changes to users, areas, categories and weights will appear here.</Empty>}</div>)}</Load>
    </Page>
  )
}
