import { Fragment, lazy, type ReactNode, Suspense } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router'
import type { Role } from './api/types'
import mark from './assets/logo/adillocate-mark-reversed.png'
import { useAuth } from './auth'
import { Layout } from './components/Layout'
import { Page } from './components/Page'
import { Button, Empty, Notice } from './components/ui'
import { HOME } from './navigation'
import { More } from './pages/More'
import { Password } from './pages/Password'
import { RequestDetails } from './pages/RequestDetails'
import { MyRequests } from './pages/MyRequests'
import { RequestForm } from './pages/RequestForm'
import { SignIn } from './pages/SignIn'

const Queue = lazy(() => import('./pages/Queue'))
const Review = lazy(() => import('./pages/Review'))
const Priorities = lazy(() => import('./pages/Priorities'))
const NewScenario = lazy(() => import('./pages/NewScenario'))
const Compare = lazy(() => import('./pages/Compare'))
const Confirm = lazy(() => import('./pages/Confirm'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Report = lazy(() => import('./pages/Report'))
const Admin = lazy(() => import('./pages/Admin'))

/** Starts a page afresh for each request or run, so nothing typed for one can show up in another. */
function Fresh({ children }: { children: ReactNode }) {
  return <Fragment key={useParams().id}>{children}</Fragment>
}

function Message({ title, text }: { title: string; text: string }) {
  return <Page title={title}><div className="panel"><Empty title={title}>{text}</Empty></div></Page>
}

export function App() {
  const { user, checking, failed } = useAuth()
  if (checking) return <div className="splash" role="status"><img src={mark} alt="" width={120} height={72} /><span className="sr">Loading Adillocate</span></div>
  if (failed)
    return (
      <div className="splash">
        <img src={mark} alt="" width={120} height={72} />
        <Notice kind="error" action={<div><Button kind="secondary" onClick={() => location.reload()}>Try again</Button></div>}>
          We cannot reach Adillocate. Check your connection and try again.
        </Notice>
      </div>
    )
  // Signing in never changes the address, so a person returns to the page they were on.
  if (!user) return <SignIn />
  if (user.must_change_password) return <Password first />

  const only = (role: Role, page: ReactNode) =>
    user.role === role ? page : <Message title="You do not have access to this page" text="It belongs to a different type of account. The menu shows the pages you can open." />
  return (
    <Layout>
      <Suspense fallback={<p className="sr" role="status">Loading</p>}>
        <Routes>
          <Route path="/" element={<Navigate to={HOME[user.role]} replace />} />
          <Route path="/requests" element={only('representative', <MyRequests />)} />
          <Route path="/requests/:id/edit" element={only('representative', <RequestForm />)} />
          <Route path="/requests/:id" element={user.role === 'administrator' ? only('officer', null) : <Fresh><RequestDetails /></Fresh>} />
          <Route path="/queue" element={only('officer', <Queue />)} />
          <Route path="/requests/:id/review" element={only('officer', <Fresh><Review /></Fresh>)} />
          <Route path="/priorities" element={only('officer', <Priorities />)} />
          <Route path="/scenarios" element={only('officer', <NewScenario />)} />
          <Route path="/scenarios/:id" element={only('officer', <Fresh><Compare /></Fresh>)} />
          <Route path="/scenarios/:id/confirm" element={only('officer', <Fresh><Confirm /></Fresh>)} />
          <Route path="/dashboard" element={only('officer', <Dashboard />)} />
          <Route path="/report" element={only('officer', <Report />)} />
          <Route path="/admin/:tab" element={only('administrator', <Admin />)} />
          <Route path="/more" element={<More />} />
          <Route path="/password" element={<Password />} />
          <Route path="*" element={<Message title="Page not found" text="The address may be wrong. Use the menu to find what you need." />} />
        </Routes>
      </Suspense>
    </Layout>
  )
}

