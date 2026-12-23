import type { RequestEvent } from '../api/types'
import { dateTime } from '../format'

const TEXT: Record<string, string> = {
  submitted: 'sent the request', review_started: 'started the review', clarification_requested: 'asked a question',
  clarification_answered: 'answered the question', validated: 'validated the request', rejected: 'rejected the request',
  scored: 'The system calculated a priority', rescored: 'The system calculated a new priority',
  recommendation_rejected: 'rejected the recommended priority', priority_retained: 'kept the recommended priority',
  priority_adjusted: 'adjusted the priority', reopened: 'reopened the review', approved: 'approved funding',
  deferred: 'deferred the request to a later round', declined: 'rejected the request when deciding the round',
  returned_to_round: 'returned the request to a round',
}

export function Timeline({ events }: { events: RequestEvent[] }) {
  if (!events.length) return <p className="muted">Nothing has happened yet. The history starts when the request is sent.</p>
  return (
    <ol className="timeline">
      {events.map((e) => {
        const system = e.event === 'scored' || e.event === 'rescored'
        return (
          <li key={e.id} className={system ? 'system' : ''}>
            <p>{system ? <>{TEXT[e.event]}, <span className="muted">requested by {e.actor}</span></> : <><span className="strong">{e.actor}</span> {TEXT[e.event] ?? e.event}</>}</p>
            <p className="caption"><time dateTime={e.at}>{dateTime(e.at)}</time></p>
            {e.note && <p className="prose">{e.note}</p>}
          </li>
        )
      })}
    </ol>
  )
}
