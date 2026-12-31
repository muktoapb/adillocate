import { type FormEvent, type ReactNode, useState } from 'react'
import { useParams } from 'react-router'
import { type ApiError, api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import type { Role } from '../api/types'
import { useUser } from '../auth'
import { CategoryIcon } from '../components/Category'
import { type Column, DataTable } from '../components/DataTable'
import { initials } from '../components/links'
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
  return <label className="check-row"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />Active</label>
}

function Users() {
  const me = useUser()
  const list = useLoad<Account[]>('/admin/users', { keep: true })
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
    <Page title="Users" intro="There is no public sign-up. Every account is created here." add={{ label: 'Add a user', onClick: () => open({ role: 'representative' }) }}>
      {issued && <Notice kind="success" title={`Temporary password for ${issued.name}`} action={<div><Button kind="secondary" onClick={() => setIssued(null)}>Hide it</Button></div>}><p><code className="lead strong">{issued.password}</code></p><p>Give it to them privately. It is shown only once, and they must change it when they sign in.</p></Notice>}
      <Load from={list}>{(d) => (
        <div className="panel panel-flush scroll"><DataTable label="Users" rows={d} rowKey={(u) => u.id} columns={[
        { head: 'Name', className: 'opens', by: (u) => u.name, cell: (u) => <div className="with-icon"><span className="avatar" aria-hidden>{initials(u.name)}</span><div><button type="button" className="title-link" onClick={() => open(u)}><span className="sr">Edit </span>{u.name}</button><p className="caption">{u.email}</p></div></div> },
        { head: 'Role', by: (u) => ROLES[u.role], cell: (u) => ROLES[u.role] },
        { head: 'Status', by: (u) => (u.active ? 'Active' : 'Deactivated'), cell: (u) => <><State active={u.active} />{u.must_change_password && <p className="caption">Has a temporary password</p>}</> },
      ]} phone={(u) => ({ onClick: () => open(u), lead: <span className="avatar" aria-hidden>{initials(u.name)}</span>, title: u.name, sub: ROLES[u.role], end: !u.active && <State active={false} /> })} /></div>)}</Load>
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
  const list = useLoad<Area[]>('/admin/neighbourhoods', { keep: true })
  const [edit, setEdit] = useState<(Partial<Omit<Area, 'need_index'>> & { need: string }) | null>(null)
  const { busy, error, run, setError } = useAction()
  const open = (a?: Area) => { setError(null); setEdit(a ? { ...a, need: String(a.need_index) } : { need: '' }) }
  const save = () => run(async () => {
    const body = { name: edit!.name ?? '', need_index: edit!.need.trim() || null, data_source: edit!.data_source ?? '' }
    await (edit!.id ? api(`/admin/neighbourhoods/${edit!.id}`, 'PATCH', { ...body, active: edit!.active }) : api('/admin/neighbourhoods', 'POST', body))
    setEdit(null); list.reload()
  })
  return (
    <Page title="Neighbourhoods" intro="The need index runs from 0 to 100 and counts towards each score. Changing it marks existing scores as out of date." add={{ label: 'Add a neighbourhood', onClick: () => open() }}>
      <Load from={list}>{(d) => (
        <div className="panel panel-flush scroll"><DataTable label="Neighbourhoods" rows={d} rowKey={(a) => a.id} columns={[
        { head: 'Neighbourhood', className: 'opens', by: (a) => a.name, cell: (a) => <button type="button" className="title-link" onClick={() => open(a)}><span className="sr">Edit </span>{a.name}</button> },
        { head: 'Need index', right: true, by: (a) => a.need_index, cell: (a) => a.need_index }, { head: 'Data source', by: (a) => a.data_source, cell: (a) => a.data_source },
        { head: 'Status', by: (a) => (a.active ? 'Active' : 'Deactivated'), cell: (a) => <State active={a.active} /> },
      ]} phone={(a) => ({ onClick: () => open(a), title: a.name, sub: a.active ? a.data_source : 'Deactivated', end: <><span className="strong">{a.need_index}</span><span className="caption">need</span></> })} /></div>)}</Load>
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
  const list = useLoad<Category[]>('/admin/categories', { keep: true })
  const [edit, setEdit] = useState<Partial<Category> | null>(null)
  const { busy, error, run, setError } = useAction()
  const open = (c: Partial<Category>) => { setError(null); setEdit(c) }
  const save = () => run(async () => {
    await (edit!.id ? api(`/admin/categories/${edit!.id}`, 'PATCH', { name: edit!.name, active: edit!.active }) : api('/admin/categories', 'POST', { name: edit!.name ?? '' }))
    setEdit(null); list.reload()
  })
  return (
    <Page title="Categories" intro="Deactivated categories cannot be chosen for new requests. Old requests keep them." add={{ label: 'Add a category', onClick: () => open({}) }}>
      <Load from={list}>{(d) => (
        <div className="panel panel-flush scroll"><DataTable label="Categories" rows={d} rowKey={(c) => c.id} columns={[
        { head: 'Category', className: 'opens', by: (c) => c.name, cell: (c) => <div className="with-icon"><CategoryIcon name={c.name} /><button type="button" className="title-link" onClick={() => open(c)}><span className="sr">Edit </span>{c.name}</button></div> },
        { head: 'Status', by: (c) => (c.active ? 'Active' : 'Deactivated'), cell: (c) => <State active={c.active} /> },
      ]} phone={(c) => ({ onClick: () => open(c), lead: <CategoryIcon name={c.name} />, title: c.name, end: !c.active && <State active={false} /> })} /></div>)}</Load>
      <FormDialog title={edit?.id ? 'Edit category' : 'Add a category'} open={!!edit} onClose={() => setEdit(null)} onSave={save} busy={busy} error={error} save={edit?.id ? 'Save changes' : 'Add category'}>
        <TextField label="Name" value={edit?.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} error={error?.fields.name} />
        {edit?.id && <Active value={!!edit.active} onChange={(active) => setEdit({ ...edit, active })} />}
      </FormDialog>
    </Page>
  )
}

const WEIGHTS = [['urgency_weight', 'Urgency'], ['impact_weight', 'Public impact'], ['need_weight', 'Area need'], ['feasibility_weight', 'Feasibility']] as const

function Scoring() {
  const list = useLoad<Version[]>('/admin/scoring-versions', { keep: true })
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
  const use = (v: Version) => (v.active ? <span className="strong">In use</span> : <Button kind="quiet" onClick={() => { setError(null); setActivating(v) }}>Use this version<span className="sr">, {v.name}</span></Button>)
  const activate = () => run(async () => { await api(`/admin/scoring-versions/${activating!.id}/activate`, 'POST'); setActivating(null); list.reload() })
  return (
    <Page title="Scoring" intro="Each set of weights is a separate version. Old scores keep the version they were made with." add={{ label: 'Create a version', onClick: () => start() }}>
      <Load from={list}>{(d) => (
        <div className="panel panel-flush scroll"><DataTable label="Versions" rows={d} rowKey={(v) => v.id} columns={[
        { head: 'Version', cell: (v) => <><span className="strong">{v.name}</span><p className="caption">{dateTime(v.created_at)}</p></> },
        ...WEIGHTS.map(([k, t]): Column<Version> => ({ head: t, right: true, cell: (v) => `${v[k]}%` })), { head: 'Status', cell: use },
      ]} phone={(v) => ({ title: v.name, sub: dateTime(v.created_at), end: use(v), children: <span className="caption">{WEIGHTS.map(([k, t]) => `${t} ${v[k]}%`).join(', ')}</span> })} /></div>)}</Load>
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
  const list = useLoad<Events>(`/admin/events?page=${page}`, { keep: true })
  return (
    <Page title="Administration history" intro="Every change made by an administrator. It cannot be edited.">
      <Load from={list}>{(d) => (
        <div className="panel panel-flush">{d.items.length ? <><div className="scroll"><DataTable label="Changes" rows={d.items} rowKey={(e) => e.id} columns={[
        { head: 'Change', cell: (e) => <><span className="strong">{e.subject}</span><p className="caption">{e.action.replaceAll('_', ' ')}</p></> }, { head: 'Before', cell: (e) => text(e.old) },
        { head: 'After', cell: (e) => text(e.new) }, { head: 'By', className: 'nowrap', cell: (e) => <>{e.administrator}<p className="caption">{dateTime(e.at)}</p></> },
      ]} phone={(e) => ({ title: e.subject, sub: `${e.action.replaceAll('_', ' ')}. ${e.administrator}, ${dateTime(e.at)}`, children: <dl className="pairs">{e.old && <><dt>Before</dt><dd>{text(e.old)}</dd></>}{e.new && <><dt>After</dt><dd>{text(e.new)}</dd></>}</dl> })} /></div>
          <Pager {...d} noun="change" onPage={setPage} /></> : <Empty title="No changes yet">Changes to users, areas, categories and weights will appear here.</Empty>}</div>)}</Load>
    </Page>
  )
}
