'use client'

import { createPortal } from 'react-dom'
import { useState, useEffect } from 'react'
import {
  AlarmClock,
  Bell,
  Timer,
  Coffee,
  Droplets,
  StickyNote,
  StretchHorizontal,
  Check,
  Trash2,
  Edit3,
  Gamepad2,
  BookOpen,
} from 'lucide-react'
import { Diary } from './diary'
import { sound } from '@/lib/sound'
import { z } from 'zod'

const kinds = [
  'Alarm',
  'Reminder',
  'Timer',
  'Coffee',
  'Water',
  'Stretch',
  'Notes',
  'Gaming',
] as const
const icons = {
  Alarm: AlarmClock,
  Reminder: Bell,
  Timer,
  Coffee,
  Water: Droplets,
  Stretch: StretchHorizontal,
  Notes: StickyNote,
  Gaming: Gamepad2,
}
const schema = z.object({
  id: z.string(),
  kind: z.enum(kinds),
  name: z.string(),
  due: z.number(),
  repeat: z.number(),
})
type Task = z.infer<typeof schema>
export function Planner({
  storage,
  visible,
  dev,
  me,
}: {
  me: string
  dev: boolean
  storage: string
  visible: boolean
}) {
  const [items, list] = useState<Task[]>([]),
    [now, clock] = useState(Date.now)
  const [kind, choose] = useState<Task['kind']>('Reminder')
  const [diary, openDiary] = useState(false)
  useEffect(() => {
    if (!dev) {
      choose('Gaming')
      edit(null)
      openDiary(false)
    }
  }, [dev])
  const [error, warn] = useState(''),
    [note, edit] = useState<Task | null>(null)
  const [sounded, mark] = useState('')
  useEffect(() => {
    try {
      list(
        schema.array().parse(JSON.parse(localStorage.getItem(storage) || '[]')),
      )
    } catch {
      warn('Unable to load saved tools.')
    }
  }, [storage])
  const active = items.some((i) => i.due > 0)
  useEffect(() => {
    if (!active) return
    const tick = () => clock(Date.now())
    const id = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [active])
  const alarm = items.find((i) => i.due && i.due <= now)
  useEffect(() => {
    if (alarm && alarm.id !== sounded) {
      sound(alarm.kind === 'Water' ? 'hydrate' : 'reminder')
      mark(alarm.id)
    } else if (!alarm && sounded) mark('')
  }, [alarm, sounded])
  function save(rows: Task[]) {
    list(rows)
    warn('')
    clock(Date.now())
    try {
      localStorage.setItem(storage, JSON.stringify(rows))
    } catch {
      warn('Storage unavailable. Keep this tab open.')
    }
  }
  function remove(i: Task) {
    save(items.filter((v) => v.id !== i.id))
  }
  function reschedule(i: Task, delay: number) {
    if (!delay) return remove(i)
    save(
      items.map((t) => (t.id === i.id ? { ...i, due: Date.now() + delay } : t)),
    )
  }
  const Icon = icons[kind],
    Alert = alarm ? icons[alarm.kind] : Bell
  const recurring = ['Water', 'Coffee', 'Stretch'].includes(kind)
  return (
    <>
      {alarm &&
        createPortal(
          <div className="fz alertCard" role="alert">
            <Alert />
            <span>
              <strong>{alarm.kind}</strong>
              {alarm.name}
            </span>
            <button onClick={() => reschedule(alarm, 300000)}>+5 min</button>
            <button
              aria-label="Dismiss reminder"
              onClick={() => reschedule(alarm, alarm.repeat)}
            >
              <Check />
            </button>
          </div>,
          document.body,
        )}
      <div hidden={!visible} className="planner">
        <div className="productGrid">
          {kinds.map((k) => {
            const Symbol = icons[k]
            return (
              <button
                key={k}
                onClick={() => {
                  openDiary(false)
                  choose(k)
                  edit(null)
                  warn('')
                  sound('switch')
                }}
                aria-pressed={!diary && kind === k}
              >
                <Symbol />
                {k}
              </button>
            )
          })}
          <button
            aria-pressed={diary}
            onClick={() => {
              openDiary(true)
              sound('switch')
            }}
          >
            <BookOpen />
            Diary
          </button>
        </div>
        <div hidden={!diary}>
          <Diary me={me} active={diary && visible} />
        </div>
        {!diary && (
          <>
            <form
              className="productForm"
              key={kind + (note?.id || '')}
              onSubmit={(e) => {
                e.preventDefault()
                const form = new FormData(e.currentTarget)
                const name = String(form.get('text') || '').trim()
                const minutes = Number(form.get('minutes')) * 60000
                let due = kind === 'Notes' ? 0 : Date.now() + minutes
                if (kind === 'Alarm') {
                  const date = new Date()
                  const [h, m] = String(form.get('time')).split(':').map(Number)
                  date.setHours(h, m, 0, 0)
                  if (date.getTime() <= Date.now())
                    date.setDate(date.getDate() + 1)
                  due = date.getTime()
                }
                if (kind === 'Reminder' || kind === 'Gaming')
                  due = new Date(String(form.get('date'))).getTime()
                if (kind !== 'Notes' && !(due > Date.now())) {
                  warn('Choose a future time.')
                  return
                }
                if (!name && ['Reminder', 'Notes'].includes(kind)) {
                  warn('Enter some text first.')
                  return
                }
                const task = {
                  id: note?.id || crypto.randomUUID(),
                  kind,
                  name:
                    name ||
                    {
                      Coffee: 'Time for coffee',
                      Water: 'Drink some water',
                      Stretch: 'Stand up and stretch',
                      Alarm: 'Alarm',
                      Timer: 'Time is up',
                      Notes: '',
                      Reminder: '',
                      Gaming: 'Time to play',
                    }[kind],
                  due,
                  repeat: recurring ? minutes : 0,
                }
                save([task, ...items.filter((i) => i.id !== task.id)])
                edit(null)
                e.currentTarget.reset()
                sound('save')
              }}
            >
              <h3>
                <Icon />
                {kind === 'Gaming' ? 'Gaming reminder' : kind}
              </h3>
              {kind === 'Notes' ? (
                <textarea
                  name="text"
                  required
                  placeholder="Write a note"
                  rows={4}
                  defaultValue={note?.name}
                />
              ) : (
                <input
                  name="text"
                  placeholder={
                    kind === 'Gaming'
                      ? 'Game or session name'
                      : kind === 'Reminder'
                        ? 'Remind me to…'
                        : 'Label (optional)'
                  }
                  maxLength={120}
                />
              )}
              {kind === 'Alarm' ? (
                <label>
                  Next occurrence
                  <input name="time" type="time" required />
                </label>
              ) : kind === 'Reminder' || kind === 'Gaming' ? (
                <label>
                  Date and time
                  <input type="datetime-local" name="date" required />
                </label>
              ) : (
                kind !== 'Notes' && (
                  <label>
                    {recurring ? 'Repeat every (minutes)' : 'Minutes'}
                    <input
                      name="minutes"
                      type="number"
                      min={1}
                      max={1440}
                      required
                      defaultValue={
                        kind === 'Timer' ? 25 : kind === 'Coffee' ? 120 : 45
                      }
                    />
                  </label>
                )
              )}
              <button className="primary">
                {kind === 'Notes'
                  ? 'Save note'
                  : kind === 'Timer'
                    ? 'Start timer'
                    : kind === 'Gaming'
                      ? 'Schedule gaming reminder'
                      : 'Schedule'}
              </button>
              {error && <p role="alert">{error}</p>}
            </form>
            <small>
              Stored on this browser. Keep FuZion open for alerts. Sleeping
              devices can delay reminders.
            </small>
            {items.map((i) => {
              const Item = icons[i.kind]
              const seconds = Math.max(0, Math.ceil((i.due - now) / 1000))
              return (
                <div key={i.id} className="taskRow">
                  <Item />
                  <span>
                    {i.name}
                    <small>
                      {i.kind === 'Timer'
                        ? Math.floor(seconds / 60) +
                          ':' +
                          String(seconds % 60).padStart(2, '0')
                        : i.due
                          ? new Date(i.due).toLocaleString() +
                            (i.repeat
                              ? ' · Every ' + i.repeat / 60000 + ' min'
                              : '')
                          : 'Note'}
                    </small>
                  </span>
                  {i.kind === 'Notes' && (
                    <button
                      aria-label="Edit note"
                      onClick={() => {
                        choose('Notes')
                        edit(i)
                      }}
                    >
                      <Edit3 />
                    </button>
                  )}
                  <button
                    aria-label={'Delete ' + i.kind}
                    onClick={() => remove(i)}
                  >
                    <Trash2 />
                  </button>
                </div>
              )
            })}
          </>
        )}
      </div>
    </>
  )
}
