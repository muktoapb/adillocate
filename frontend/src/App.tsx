import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import type { Role } from './api/types'
import { useAuth } from './auth'
import { Layout } from './components/Layout'
import { Page } from './components/Page'
import { Button, Empty, Notice } from './components/ui'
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

const HOME: Record<Role, string> = { representative: '/requests', officer: '/queue', administrator: '/admin/users' }

function Message({ title, text }: { title: string; text: string }) {
  return <Page title={title}><div className="panel"><Empty title={title}>{text}</Empty></div></Page>
}

export function App() {
  const { user, checking, failed } = useAuth()
  if (checking) return <p className="signin" role="status">Loading Adillocate</p>
  if (failed)
    return (
      <div className="signin">
        <Notice kind="error" action={<div><Button kind="secondary" onClick={() => location.reload()}>Try again</Button></div>}>
          We cannot reach Adillocate. Check your connection and try again.
        </Notice>
      </div>
    )
  // Signing in never changes the address, so a person returns to the page they were on.
  if (!user) return <SignIn />
  if (user.must_change_password) return <Password first />

  const only = (role: Role, page: React.ReactNode) =>
    user.role === role ? page : <Message title="You do not have access to this page" text="It belongs to a different type of account. The menu shows the pages you can open." />
  return (
    <Layout>
      <Suspense fallback={<p role="status">Loading</p>}>
        <Routes>
          <Route path="/" element={<Navigate to={HOME[user.role]} replace />} />
          <Route path="/requests" element={only('representative', <MyRequests />)} />
          <Route path="/requests/:id/edit" element={only('representative', <RequestForm />)} />
          <Route path="/requests/:id" element={user.role === 'administrator' ? only('officer', null) : <RequestDetails />} />
          <Route path="/queue" element={only('officer', <Queue />)} />
          <Route path="/requests/:id/review" element={only('officer', <Review />)} />
          <Route path="/priorities" element={only('officer', <Priorities />)} />
          <Route path="/scenarios" element={only('officer', <NewScenario />)} />
          <Route path="/scenarios/:id" element={only('officer', <Compare />)} />
          <Route path="/scenarios/:id/confirm" element={only('officer', <Confirm />)} />
          <Route path="/dashboard" element={only('officer', <Dashboard />)} />
          <Route path="/report" element={only('officer', <Report />)} />
          <Route path="/admin/:tab" element={only('administrator', <Admin />)} />
          <Route path="/password" element={<Password />} />
          <Route path="*" element={<Message title="Page not found" text="The address may be wrong. Use the menu to find what you need." />} />
        </Routes>
      </Suspense>
    </Layout>
  )
}

