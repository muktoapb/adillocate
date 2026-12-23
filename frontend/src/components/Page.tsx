import { type ReactNode, useEffect } from 'react'

export function Page({ title, intro, action, children }: { title: string; intro?: ReactNode; action?: ReactNode; children: ReactNode }) {
  useEffect(() => { document.title = `${title} - Adillocate` }, [title])
  return (
    <div className="stack stack-6">
      <header className="row between">
        <div className="stack stack-2" style={{ flex: '1 1 320px' }}><h1>{title}</h1>{intro && <div className="muted prose">{intro}</div>}</div>
        {action && <div className="row no-print phone-full">{action}</div>}
      </header>
      {children}
    </div>
  )
}
