'use client'
import { useState } from 'react'
import { Search, SmilePlus } from 'lucide-react'
import { api, ChatMessage, emojis, Reaction, Thread } from '@/lib/social'
import { readable } from '@/lib/private-chat'
import { sound } from '@/lib/sound'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'

export function target(t: Thread | null) {
  return !t ? {} : t.community ? { community: t.id } : { peer: t.id }
}

export function Reactions({
  id,
  thread,
  rows,
  sync,
  notify,
}: {
  id: number
  thread: Thread
  rows: Reaction[]
  sync: () => Promise<void>
  notify: (s: string) => void
}) {
  const [open, toggle] = useState(false)
  const [busy, wait] = useState(false)
  async function react(emoji: string) {
    if (busy) return
    wait(true)
    const remove = !!rows.find((r) => r.emoji === emoji)?.mine
    try {
      await api('react', { ...target(thread), messageId: id, emoji, remove })
      toggle(false)
      sound(remove ? 'off' : 'sticker')
      await sync()
    } catch {
      notify('Could not save your reaction.')
    } finally {
      wait(false)
    }
  }
  return (
    <div
      className="reactions"
      onKeyDown={(e) => {
        if (e.key === 'Escape') toggle(false)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) toggle(false)
      }}
    >
      {rows.map((r) => (
        <button
          key={r.emoji}
          aria-pressed={r.mine}
          disabled={busy}
          onClick={() => react(r.emoji)}
        >
          {r.emoji} {r.count}
        </button>
      ))}
      <button
        className="addReact"
        title="React"
        aria-label="React"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <SmilePlus />
      </button>
      {open && (
        <div className="emojiPanel">
          {emojis.map((emoji) => (
            <button
              key={emoji}
              aria-pressed={!!rows.find((r) => r.emoji === emoji)?.mine}
              disabled={busy}
              onClick={() => react(emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function MessageSearch({
  me,
  thread,
  close,
}: {
  me: string
  thread: Thread
  close: () => void
}) {
  const [cursor, setCursor] = useState<number>()
  const [query, type] = useState('')
  const [rows, show] = useState<ChatMessage[]>([])
  const [more, setMore] = useState(false)
  const [busy, wait] = useState(false)
  const [info, setInfo] = useState('')
  async function search(older = false) {
    if (!query.trim() || busy) return
    wait(true)
    try {
      const matches: ChatMessage[] = []
      let before = older ? cursor : undefined
      let morePages = true
      for (let page = 0; page < 5 && morePages; page++) {
        const batch: ChatMessage[] = await api('history', {
          ...target(thread),
          before,
        })
        before = batch[0]?.id
        morePages = batch.length === 50
        const clear = await Promise.all(
          batch.reverse().map((m) => readable(me, thread, m)),
        )
        matches.push(
          ...clear.filter(
            (m) =>
              !m.locked &&
              m.text.toLowerCase().includes(query.trim().toLowerCase()),
          ),
        )
        if (matches.length >= 25) break
      }
      setCursor(before)
      show(older ? [...rows, ...matches] : matches)
      setMore(morePages)
      setInfo(
        matches.length || older
          ? ''
          : morePages
            ? 'No matches in recent messages.'
            : 'No matching messages.',
      )
    } catch {
      setInfo('Search failed. Please retry.')
    } finally {
      wait(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent className="fz modal switcher">
        <DialogTitle>Search in {thread.name}</DialogTitle>
        <form
          className="jumpInput"
          onSubmit={(e) => {
            e.preventDefault()
            void search()
          }}
        >
          <input
            aria-label="Search this conversation"
            autoFocus
            maxLength={120}
            readOnly={busy}
            placeholder="Search messages and stickers"
            value={query}
            onChange={(e) => {
              type(e.target.value)
              show([])
              setMore(false)
              setInfo('')
            }}
          />
          <button
            disabled={busy || !query.trim()}
            aria-label="Search"
            className="primary"
          >
            <Search />
          </button>
        </form>
        <div className="results">
          {rows.map((m) => (
            <div key={m.id} className="match">
              <small>
                {m.author.name} · {new Date(m.createdAt).toLocaleString()}
              </small>
              <p>
                {m.sticker ? 'Sticker · ' : ''}
                {m.text}
              </p>
            </div>
          ))}
          {info && <p role="status">{info}</p>}
          {more && (
            <button disabled={busy} onClick={() => search(true)}>
              Search older messages
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
