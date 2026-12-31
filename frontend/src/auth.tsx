import { createContext, type ReactNode, useContext, useEffect, useState } from 'react'
import { api, asApiError, signedOut } from './api/client'
import { forgetSeen } from './api/hooks'
import type { User } from './api/types'

interface Auth { user: User | null; checking: boolean; failed: boolean; expired: boolean; setUser: (u: User | null) => void }
const Context = createContext<Auth>(null!)
export const useAuth = () => useContext(Context)
export const useUser = () => useContext(Context).user!

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [checking, setChecking] = useState(true)
  const [failed, setFailed] = useState(false)
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    api<User>('/auth/me')
      .then(setUser)
      .catch((e) => setFailed(asApiError(e).status !== 401))
      .finally(() => setChecking(false))
    const end = () => { forgetSeen(); setExpired(true); setUser(null) }
    signedOut.addEventListener('end', end)
    return () => signedOut.removeEventListener('end', end)
  }, [])
  const change = (u: User | null) => { forgetSeen(); setExpired(false); setFailed(false); setUser(u) }
  return <Context value={{ user, checking, failed, expired, setUser: change }}>{children}</Context>
}
