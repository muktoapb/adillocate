import { type FormEvent, useState } from 'react'
import { api } from '../api/client'
import { useAction } from '../api/hooks'
import type { User } from '../api/types'
import { useAuth } from '../auth'
import { Page } from '../components/Page'
import { Button, ErrorNotice, Notice, TextField } from '../components/ui'

export function Password({ first }: { first?: boolean }) {
  const { setUser } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [mismatch, setMismatch] = useState('')
  const [done, setDone] = useState(false)
  const { busy, error, run } = useAction()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setDone(false)
    if (next !== again) { setMismatch('The two new passwords are different.'); return }
    setMismatch('')
    run(async () => {
      const user = await api<User>('/auth/password', 'POST', { current_password: current, new_password: next })
      setCurrent(''); setNext(''); setAgain(''); setDone(true); setUser(user)
    })
  }
  const page = (
    <Page title={first ? 'Choose your password' : 'Change password'} intro={first ? 'You signed in with a temporary password. Choose your own to continue.' : 'You will be signed out on your other devices.'}>
      <form className="panel stack" style={{ maxWidth: 520 }} onSubmit={submit} noValidate>
        {done && <Notice kind="success">Your password has been changed.</Notice>}
        {error && !Object.keys(error.fields).length && <ErrorNotice error={error} />}
        <TextField label={first ? 'Temporary password' : 'Current password'} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={error?.fields.current_password} />
        <TextField label="New password" hint="Use at least 12 characters. A few unrelated words work well." type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} error={error?.fields.new_password} />
        <TextField label="New password again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} error={mismatch} />
        <div><Button type="submit" busy={busy}>Change password</Button></div>
      </form>
    </Page>
  )
  return first ? <main style={{ maxWidth: 584 }}>{page}</main> : page
}
