'use client'

import { useEffect, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Copy,
  Gamepad2,
  Hash,
  Headphones,
  MessageCircle,
  Orbit,
  Search,
  Star,
  UserPlus,
  Users,
  Zap,
  Plus,
  Timer,
} from 'lucide-react'
import Image from 'next/image'
import { api, Person, Thread, Snapshot } from '@/lib/social'
import { sound } from '@/lib/sound'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from './ui/dialog'

export function Avatar({ p }: { p: Person }) {
  return (
    <span className="portrait">
      {p.imageUrl ? (
        <Image src={p.imageUrl} unoptimized width={44} height={44} alt="" />
      ) : (
        p.name.slice(0, 2).toUpperCase()
      )}
    </span>
  )
}
export function summary(t: Thread) {
  return t.community
    ? t.members === 1
      ? '1 member'
      : (t.members || 0) + ' members'
    : t.activity || 'Direct message'
}
export function ThreadLabel({ item }: { item: Thread }) {
  return (
    <>
      <Avatar p={item} />
      <span className="playerLabel">
        <strong>{item.name}</strong>
        <small>
          {item.activity && <Gamepad2 size={14} />}
          {item.activity || item.preview || summary(item)}
        </small>
      </span>
    </>
  )
}

type LobbyProps = {
  data: Snapshot
  me: Person
  groups: boolean
  pick: (t: Thread) => void
  add: () => void
  join: () => void
  edit: () => void
  requests: () => void
  copy: () => void
  pinIds: string[]
}
export function Lobby({
  data,
  me,
  groups,
  pick,
  add,
  join,
  edit,
  requests,
  copy,
  pinIds,
}: LobbyProps) {
  const active = data.friends.filter((t) => t.activity)
  const recent = [...data.friends, ...data.communities]
    .filter((t) => t.latest)
    .sort((a, b) => b.latest! - a.latest!)
  const pinned = [...data.friends, ...data.communities].filter((t) =>
    pinIds.includes(t.id),
  )
  const rooms = groups ? data.communities : active.length ? active : recent
  const title = groups
    ? 'Your communities'
    : active.length
      ? 'Squad activity'
      : 'Recent conversations'
  return (
    <div className="lobby">
      <div className="horizon">
        <div className="heroCopy">
          <div className="eyebrow">
            <span className="pulse" />
            {groups ? 'Community hub' : 'Player lobby'}
          </div>
          <h1>
            {groups ? (
              'Squad up.'
            ) : (
              <>
                Hey, <span>{me.name.split(' ')[0]}</span>
              </>
            )}
          </h1>
          <p>
            {groups
              ? 'Create a home for your squad or join with an invite code.'
              : data.activity || 'Tell your friends what you’re playing.'}
          </p>
          <button className="primary" onClick={groups ? add : edit}>
            {groups ? <Plus /> : <Gamepad2 />}
            {groups
              ? 'Create community'
              : data.activity
                ? 'Edit activity'
                : 'Set activity'}
          </button>
        </div>
      </div>
      <div className="quickActions">
        <button onClick={groups ? join : add}>
          <i>
            <UserPlus />
          </i>
          <span>{groups ? 'Join with code' : 'Add friend'}</span>
          <ArrowUpRight />
        </button>
        <button onClick={groups ? add : requests}>
          <i>{groups ? <Orbit /> : <Users />}</i>
          <span>
            {groups ? 'New community' : 'Requests'}
            {!groups && !!data.incoming.length && ' · ' + data.incoming.length}
          </span>
          <ArrowUpRight />
        </button>
        <button onClick={copy}>
          <i>
            <Copy />
          </i>
          <span>{me.username ? 'Copy username' : 'Copy my ID'}</span>
          <ArrowUpRight />
        </button>
      </div>
      {!groups && pinned.length > 0 && (
        <section className="pinnedList">
          <h3>
            <Star />
            Pinned
          </h3>
          <div>
            {pinned.map((t) => (
              <button key={t.id} onClick={() => pick(t)}>
                <Avatar p={t} />
                <strong>{t.name}</strong>
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="activityList">
        <h3>
          {groups ? <Orbit /> : active.length ? <Zap /> : <MessageCircle />}
          {title}
        </h3>
        {rooms.length ? (
          <div className="lobbyGrid">
            {rooms.map((t) => (
              <button key={t.id} onClick={() => pick(t)}>
                <ThreadLabel item={t} />
                {t.community ? <Hash /> : <ChevronRight />}
              </button>
            ))}
          </div>
        ) : (
          <div className="zeroState">
            <Headphones />
            <div>
              <strong>
                {groups ? 'No communities yet' : 'Ready for your first chat?'}
              </strong>
              <p>
                {groups
                  ? 'Join a group with a code from a friend.'
                  : 'Add friends by username, like @nova.'}
              </p>
            </div>
            <button onClick={groups ? join : add}>
              {groups ? 'Join community' : 'Add friend'}
              <ChevronRight />
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

const modes = [
  'Playing',
  'Looking for squad',
  'Available for voice',
  'Taking a break',
]
export function ActivityEditor({
  data,
  close,
  sync,
}: {
  data: Snapshot
  close: () => void
  sync: () => Promise<void>
}) {
  const [prev, ...parts] = data.activity?.split(' · ') || []
  const game = parts.join(' · ')
  const [mode, choose] = useState(prev || modes[0])
  const [title, type] = useState(game)
  const [hours, setHours] = useState(4)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  async function save(clear = false) {
    wait(true)
    try {
      await api('activity', {
        text: clear ? '' : [mode, title.trim()].filter(Boolean).join(' · '),
        duration: hours,
      })
      await sync()
      sound('on')
      close()
    } catch {
      warn('Could not save your activity. Please retry.')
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
      <DialogContent className="fz modal activityEditor">
        <DialogTitle>Game activity</DialogTitle>
        <DialogDescription>
          Only your friends can see this. Clear it anytime.
        </DialogDescription>
        <div className="modes">
          {modes.map((m, i) => (
            <button key={m} aria-pressed={mode === m} onClick={() => choose(m)}>
              {
                [
                  <Gamepad2 key="g" />,
                  <Users key="u" />,
                  <Headphones key="h" />,
                  <Timer key="t" />,
                ][i]
              }
              {m}
              {mode === m && <Check />}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <label>
            Game or note (optional)
            <input
              maxLength={32}
              value={title}
              placeholder="What are you playing?"
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <fieldset>
            <legend>Clear after</legend>
            <div className="duration">
              {[1, 4, 12].map((n) => (
                <button
                  type="button"
                  aria-pressed={n === hours}
                  key={n}
                  onClick={() => setHours(n)}
                >
                  {n}h
                </button>
              ))}
            </div>
          </fieldset>
          {data.activityUntil && (
            <small>
              Current activity expires at{' '}
              {new Date(data.activityUntil).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </small>
          )}
          {error && <p role="alert">{error}</p>}
          <button disabled={busy} className="primary">
            Save activity
          </button>
          {data.activity && (
            <button type="button" disabled={busy} onClick={() => save(true)}>
              Clear activity
            </button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function Switcher({
  items,
  pick,
  close,
}: {
  items: Thread[]
  pick: (t: Thread) => void
  close: () => void
}) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const matches = items.filter((t) =>
    [t.name, t.activity]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  const current = Math.min(index, matches.length - 1)
  useEffect(() => {
    document
      .getElementById('result-' + current)
      ?.scrollIntoView?.({ block: 'nearest' })
  }, [current])
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      <DialogContent className="fz modal switcher">
        <DialogTitle>Jump to a chat</DialogTitle>
        <label className="jumpInput">
          <Search size={18} />
          <input
            autoFocus
            aria-label="Find a chat"
            aria-controls="results"
            aria-activedescendant={
              current >= 0 ? 'result-' + current : undefined
            }
            placeholder="Friend, community or game"
            value={query}
            onChange={(e) => {
              setIndex(0)
              setQuery(e.target.value)
            }}
            onKeyDown={(e) => {
              if (!matches.length) return
              if (e.key === 'Enter') pick(matches[current])
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                setIndex(
                  (current +
                    (e.key === 'ArrowDown' ? 1 : -1) +
                    matches.length) %
                    matches.length,
                )
              }
            }}
          />
        </label>
        <div id="results">
          {matches.map((t, i) => (
            <button
              id={'result-' + i}
              key={t.id}
              className="row"
              aria-current={i === current}
              onClick={() => pick(t)}
            >
              <ThreadLabel item={t} />
              <ChevronRight />
            </button>
          ))}
          {!matches.length && (
            <p>
              {items.length
                ? 'No matching conversations.'
                : 'Add a friend or join a community to get started.'}
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
