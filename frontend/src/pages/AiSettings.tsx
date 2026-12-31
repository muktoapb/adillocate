import { type FormEvent, useState } from 'react'
import { api } from '../api/client'
import { useAction, useLoad } from '../api/hooks'
import { Page } from '../components/Page'
import { Button, ErrorNotice, Load, Notice, Select, TextField } from '../components/ui'

interface Model { id: string; name: string }
interface Saved { has_key: boolean; key_end: string | null; key_unreadable: boolean; model: string; send_text: boolean; suggested: Model[] }
const OTHER = 'other'

export default function AiSettings() {
  const saved = useLoad<Saved>('/admin/ai-settings')
  return (
    <Page title="Settings" intro="Connect an AI model through OpenRouter. It gives officers a second opinion beside the formula’s score. It never changes a score or a decision.">
      <Load from={saved}>{(d) => <Form saved={d} onSaved={saved.set} />}</Load>
    </Page>
  )
}

function Form({ saved, onSaved }: { saved: Saved; onSaved: (d: Saved) => void }) {
  const all = useLoad<Model[]>('/admin/ai-settings/models')
  const [key, setKey] = useState('')
  const [model, setModel] = useState(saved.model)
  const [typing, setTyping] = useState(false)
  const [sendText, setSendText] = useState(saved.send_text)
  const [message, setMessage] = useState('')
  const save = useAction(), check = useAction()
  const others = (all.data ?? []).filter((m) => !saved.suggested.some((s) => s.id === m.id))
  const listed = [...saved.suggested, ...others].some((m) => m.id === model)
  const changed = key.trim() !== '' || model.trim() !== saved.model || sendText !== saved.send_text
  const send = (extra: object, text: string) => save.run(async () => {
    setMessage('')
    check.setError(null)
    onSaved(await api<Saved>('/admin/ai-settings', 'PUT', { model, send_text: sendText, ...extra }))
    setKey('')
    setMessage(text)
  })
  const test = () => check.run(async () => {
    setMessage('')
    const r = await api<{ model: string; score: number; reason: string }>('/admin/ai-settings/test', 'POST')
    setMessage(`The connection works. For an invented drain repair, ${r.model} suggested ${r.score} out of 100: ${r.reason}`)
  })
  const error = save.error
  return (
    <form className="panel stack stack-6" noValidate style={{ maxWidth: 720 }}
      onSubmit={(e: FormEvent) => { e.preventDefault(); send(key.trim() ? { api_key: key } : {}, 'Settings saved.') }}>
      {saved.key_unreadable && <Notice kind="error">The saved key can no longer be read, because the database password has changed. Paste the key again.</Notice>}
      <div className="stack stack-2">
        <TextField label="OpenRouter API key" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} error={error?.fields.api_key}
          hint={saved.has_key ? `A key ending in ${saved.key_end} is saved. Leave this empty to keep it.` : 'Create a key on openrouter.ai under Keys, then paste it here. It is stored encrypted and never shown again.'} />
        {saved.has_key && <div><Button kind="quiet" busy={save.busy} onClick={() => send({ model: saved.model, send_text: saved.send_text, remove_key: true }, 'The key was removed. Officers see only the formula’s score.')}>Remove the key</Button></div>}
      </div>
      <div className="stack">
        <Select label="Model" value={typing || !listed ? OTHER : model} error={typing || !listed ? undefined : error?.fields.model}
          onChange={(e) => { if (e.target.value === OTHER) setTyping(true); else { setTyping(false); setModel(e.target.value) } }}
          hint={all.loading ? 'Loading the full list from OpenRouter.' : all.error ? 'The full list could not be loaded. Choose a suggested model or type a name.' : 'Every model listed can answer in the format the app needs.'}>
          <optgroup label="Suggested">{saved.suggested.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>
          {others.length > 0 && <optgroup label="All models">{others.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>}
          <option value={OTHER}>Type a model name</option>
        </Select>
        {(typing || !listed) && <TextField label="Model name" hint="As OpenRouter shows it, such as deepseek/deepseek-v4.1-flash-1214" autoComplete="off" spellCheck={false} value={model} onChange={(e) => setModel(e.target.value)} error={error?.fields.model} />}
      </div>
      <div className="stack stack-2">
        <label className="row" style={{ minHeight: 44 }}><input type="checkbox" checked={sendText} onChange={(e) => setSendText(e.target.checked)} aria-describedby="sent" />Send the title and description</label>
        <p className="caption" id="sent">The model always gets the category, urgency, people affected, need index and feasibility. It does not get the sender’s name, the neighbourhood’s name, the reference number, the cost or files. A title or description can still mention people or places, so turn this off if they could hold personal details.</p>
      </div>
      {error && !Object.keys(error.fields).length && <ErrorNotice error={error} />}
      <ErrorNotice error={check.error} />
      {message && <Notice kind="success">{message}</Notice>}
      <div className="row">
        <Button type="submit" busy={save.busy}>Save settings</Button>
        {saved.has_key && !changed && <Button kind="secondary" busy={check.busy} onClick={test}>{check.busy ? 'Waiting for the model' : 'Test the connection'}</Button>}
      </div>
    </form>
  )
}
