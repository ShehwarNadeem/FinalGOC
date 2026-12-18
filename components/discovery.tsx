'use client'
import { useState, useEffect } from 'react'
import { api, Thread, topics } from '@/lib/social'
import { Code2, Orbit } from 'lucide-react'
type Room = {
  id: string
  name: string
  topic: string
  _count: { members: number }
}
export function Discovery({
  rooms,
  dev,
  busy,
  enter,
  join,
}: {
  rooms: Thread[]
  dev: boolean
  busy: boolean
  enter: (t: Thread) => void
  join: (id: string) => void
}) {
  const [text, type] = useState(''),
    [topic, select] = useState(''),
    [items, list] = useState<Room[]>([]),
    [status, set] = useState('Loading…')
  useEffect(() => {
    let active = true
    set('Searching…')
    const timer = setTimeout(
      () =>
        api<Room[]>('discover', { text, topic: topic || undefined })
          .then((data) => {
            if (active) {
              list(data)
              set(data.length ? '' : 'No matching communities.')
            }
          })
          .catch(() => {
            if (active) set('Discovery unavailable. Try again later.')
          }),
      220,
    )
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [text, topic])
  return (
    <div className="discovery">
      <input
        aria-label="Search public communities"
        placeholder="Find a community"
        value={text}
        onChange={(e) => type(e.target.value)}
      />
      <select
        aria-label="Topic"
        className="field"
        value={topic}
        onChange={(e) => select(e.target.value)}
      >
        <option value="">All topics</option>
        {topics.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      {status ? (
        <p role="status">{status}</p>
      ) : (
        items
          .slice()
          .sort((a, b) =>
            dev
              ? topics.indexOf(a.topic as (typeof topics)[number]) -
                topics.indexOf(b.topic as (typeof topics)[number])
              : 0,
          )
          .map((r) => {
            const mine = rooms.find((t) => t.id === r.id)
            return (
              <button
                key={r.id}
                disabled={busy}
                onClick={() => (mine ? enter(mine) : join(r.id))}
              >
                {r.topic === 'Gaming' || r.topic === 'Social' ? (
                  <Orbit />
                ) : (
                  <Code2 />
                )}
                <span>
                  <strong>{r.name}</strong>
                  <small>
                    {r.topic} · {r._count.members} joined
                  </small>
                </span>
                <b>{mine ? 'Open' : 'Join'}</b>
              </button>
            )
          })
      )}
    </div>
  )
}
