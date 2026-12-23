import { type FormEvent, useEffect, useState } from 'react'
import logo from '../assets/logo/adillocate-logo.png'
import { api } from '../api/client'
import { useAction } from '../api/hooks'
import type { User } from '../api/types'
import { useAuth } from '../auth'
import { SyntheticNote } from '../components/Layout'
import { Button, ErrorNotice, Notice, TextField } from '../components/ui'

export function SignIn() {
  const { expired, setUser } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [missing, setMissing] = useState<{ email?: string; password?: string }>({})
  const { busy, error, run } = useAction()
  useEffect(() => { document.title = 'Sign in - Adillocate' }, [])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const empty = { email: email ? undefined : 'Enter your email address.', password: password ? undefined : 'Enter your password.' }
    setMissing(empty)
    if (empty.email || empty.password) return
    run(async () => setUser(await api<User>('/auth/login', 'POST', { email, password })))
  }
  return (
    <main className="signin">
      <div className="card stack stack-6">
        <img src={logo} alt="Adillocate" width={200} height={136} />
        <div className="stack stack-2" style={{ textAlign: 'center' }}>
          <h1>Sign in</h1>
          <p className="muted">Every need, considered. Every decision, explained.</p>
        </div>
        {expired && !error && <Notice>Your session has ended. Sign in to return to the same page. Unsaved changes to a request are kept on this device.</Notice>}
        <ErrorNotice error={error} />
        <form className="stack phone-full" onSubmit={submit} noValidate>
          <TextField label="Email" type="email" autoComplete="username" value={email} error={missing.email} onChange={(e) => { setEmail(e.target.value); setMissing((m) => ({ ...m, email: undefined })) }} />
          <TextField label="Password" type="password" autoComplete="current-password" value={password} error={missing.password} onChange={(e) => { setPassword(e.target.value); setMissing((m) => ({ ...m, password: undefined })) }} />
          <Button type="submit" busy={busy}>{busy ? 'Signing in' : 'Sign in'}</Button>
        </form>
        <p className="caption">Accounts are created by an administrator. Ask them if you need access or a new password.</p>
      </div>
      <SyntheticNote />
    </main>
  )
}
