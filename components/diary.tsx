'use client'
import { useEffect, useState } from 'react'
import { BookOpen, Lock, Trash2 } from 'lucide-react'
import { diaryEntry } from '@/lib/private-chat'
import { sound } from '@/lib/sound'

function today() {
  const date = new Date()
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
const moods = ['Calm', 'Happy', 'Excited', 'Tired', 'Low']
export function Diary({ me, active }: { me: string; active: boolean }) {
  const [day, setDay] = useState(today)
  const [text, write] = useState('')
  const [mood, feel] = useState('')
  const [days, dates] = useState<string[]>([])
  const [dirty, change] = useState(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [saved, mark] = useState(false)
  const prefix = 'fuzion-diary:' + me + ':'
  useEffect(() => {
    if (!active || dirty) return
    let closed = false
    wait(true)
    warn('')
    diaryEntry(me, day)
      .then((entry) => {
        if (closed) return
        dates(
          Object.keys(localStorage)
            .filter((k) => k.startsWith(prefix))
            .map((k) => k.slice(prefix.length))
            .sort()
            .reverse(),
        )
        write(entry.text)
        feel(entry.mood)
      })
      .catch(() => {
        if (!closed) warn('Could not open the diary on this device.')
      })
      .finally(() => {
        if (!closed) wait(false)
      })
    return () => {
      closed = true
    }
  }, [me, day, active, dirty, prefix])
  function select(date: string) {
    if (
      !date ||
      date === day ||
      (dirty && !window.confirm('Discard unsaved changes?'))
    )
      return
    change(false)
    setDay(date)
    write('')
    feel('')
    mark(false)
  }
  async function save() {
    wait(true)
    try {
      await diaryEntry(me, day, { text, mood })
      dates(Array.from(new Set([...days, day])).sort().reverse())
      change(false)
      mark(true)
      sound('save')
    } catch {
      window.alert('Could not save this entry. Check browser storage.')
    } finally {
      wait(false)
    }
  }
  function remove() {
    if (!window.confirm('Delete this diary entry from this device?')) return
    try {
      localStorage.removeItem(prefix + day)
      dates(days.filter((d) => d !== day))
      write('')
      feel('')
      change(false)
      mark(false)
    } catch {
      warn('Could not remove this entry.')
    }
  }
  return (
    <form
      className="diary"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <h3>
        <BookOpen /> Personal diary
      </h3>
      <small>
        <Lock size={13} /> Saved only in this browser for your account. Clearing
        site data removes your entries.
      </small>
      <label>
        Entry date
        <input
          type="date"
          required
          max={today()}
          value={day}
          disabled={busy}
          onChange={(e) => select(e.target.value)}
        />
      </label>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <>
          <div className="moods" role="group" aria-label="Mood">
            {moods.map((m) => (
              <button
                key={m}
                type="button"
                disabled={busy}
                aria-pressed={mood === m}
                onClick={() => {
                  feel(mood === m ? '' : m)
                  change(true)
                  mark(false)
                }}
              >
                {m}
              </button>
            ))}
          </div>
          <textarea
            aria-label="Diary entry"
            rows={7}
            maxLength={12000}
            disabled={busy}
            placeholder="What do you want to remember about today?"
            value={text}
            onChange={(e) => {
              write(e.target.value)
              change(true)
              mark(false)
            }}
          />
          <div className="dockRow">
            <button
              className="primary"
              disabled={busy || !text.trim() || !dirty}
            >
              {saved ? 'Saved' : 'Save entry'}
            </button>
            {days.includes(day) && (
              <button
                type="button"
                disabled={busy}
                onClick={remove}
                aria-label="Delete entry"
              >
                <Trash2 />
              </button>
            )}
          </div>
        </>
      )}
      {days.length > 0 && (
        <label>
          Saved entries
          <select
            value={days.includes(day) ? day : ''}
            disabled={busy}
            onChange={(e) => select(e.target.value)}
          >
            <option value="" disabled>
              Choose a date
            </option>
            {days.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
      )}
    </form>
  )
}
