'use client'
import { UserButton } from '@clerk/nextjs'
import Image from 'next/image'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  Hash,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Send,
  Smile,
  UserPlus,
  Users,
  Video,
  X,
  Orbit,
  Inbox,
} from 'lucide-react'
import {
  api,
  stickers,
  Person,
  Thread,
  Snapshot,
  ChatMessage,
} from '@/lib/social'
import { Spark } from './spark'
import { SettingsButton } from './appearance'
import { sound, stopSound } from '@/lib/sound'
import { Call, Session } from './call'
import { Dialog, DialogContent, DialogTitle } from './ui/dialog'

type Panel = 'request' | 'create' | 'join' | 'requests' | 'invite'
const titles = {
  request: 'Add friend',
  create: 'Create community',
  join: 'Join community',
  requests: 'Friend requests',
  invite: 'Invite members',
}
function Avatar({ p }: { p: Person }) {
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
function target(t: Thread | null) {
  return !t ? {} : t.community ? { community: t.id } : { peer: t.id }
}
const empty: Snapshot = {
  friends: [],
  communities: [],
  incoming: [],
  outgoing: [],
  messages: [],
  ring: null,
}
export function Hub({ me }: { me: Person }) {
  const [data, setData] = useState(empty),
    [thread, select] = useState<Thread | null>(null),
    [groups, tab] = useState(false),
    [panel, open] = useState<Panel | null>(null)
  const [search, filter] = useState(''),
    [note, notify] = useState(''),
    [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [session, setSession] = useState<Session | null>(null)
  const [offline, disconnect] = useState(false),
    [loaded, ready] = useState(false)
  const seq = useRef(0),
    first = useRef(true)
  const active = useRef(thread),
    cursor = useRef<number>(),
    seen = useRef(new Map<string, number>())
  const previous = useRef<Snapshot>()
  const sync = useCallback(async () => {
    if (active.current !== thread) return
    const n = ++seq.current
    try {
      const result = await api<Snapshot>('sync', {
        ...target(thread),
        after: cursor.current,
      })
      if (seq.current !== n) return
      if (thread && result.messages.length)
        cursor.current = result.messages.at(-1)?.id
      const prior = previous.current
      previous.current = result
      if (prior && !result.ring) {
        const last = new Map(
          [...prior.friends, ...prior.communities].map((t) => [
            t.id,
            t.latest || 0,
          ]),
        )
        if (
          result.incoming.some(
            (p) => !prior.incoming.some((old) => old.id === p.id),
          )
        )
          sound('friend')
        else if (
          [...result.friends, ...result.communities].some(
            (t) =>
              last.has(t.id) &&
              !t.latestMine &&
              (t.latest || 0) > last.get(t.id)!,
          )
        )
          sound('message')
      }
      for (const item of [...result.friends, ...result.communities]) {
        if (item.id === thread?.id || !seen.current.has(item.id))
          seen.current.set(item.id, item.latest || 0)
      }
      setData(result)
      disconnect(false)
      ready(true)
      if (first.current) {
        first.current = false
        const url = new URL(location.href)
        const room = result.communities.find(
          (r) => r.id === url.searchParams.get('community'),
        )
        if (room && !thread) {
          tab(true)
          active.current = room
          select(room)
        }
        if (url.searchParams.has('community'))
          history.replaceState(null, '', '/')
      }
    } catch {
      if (n === seq.current) disconnect(true)
    }
  }, [thread])
  useEffect(() => {
    let live = true,
      timer: ReturnType<typeof setTimeout>
    async function tick() {
      await sync()
      if (live)
        timer = setTimeout(tick, document.hidden ? 10000 : thread ? 1900 : 3500)
    }
    function refresh() {
      if (!document.hidden) void sync()
    }
    void tick()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      live = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [sync, thread])
  useEffect(() => {
    if (note) {
      const timer = setTimeout(() => notify(''), 3600)
      return () => clearTimeout(timer)
    }
  }, [note])
  function show(p: Panel | null) {
    if (p) sound('open')
    warn('')
    open(p)
  }
  function pick(t: Thread | null) {
    sound(t ? 'open' : 'close')
    cursor.current = undefined
    seq.current++
    active.current = t
    select(t)
    setData((d) => ({ ...d, messages: [] }))
    filter('')
    if (t) tab(!!t.community)
  }
  function switchTab(g: boolean) {
    tab(g)
    pick(null)
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      notify('Copied to clipboard')
    } catch {
      window.prompt('Copy this code', value)
    }
  }
  async function submit(op: Panel, form: FormData) {
    const file = form.get('icon')
    let icon
    if (file instanceof File && file.size) {
      if (file.size > 5000000) return warn('Choose an image smaller than 5 MB.')
      try {
        const bitmap = await createImageBitmap(file)
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 112
        const size = Math.min(bitmap.width, bitmap.height)
        canvas
          .getContext('2d')!
          .drawImage(
            bitmap,
            (bitmap.width - size) / 2,
            (bitmap.height - size) / 2,
            size,
            size,
            0,
            0,
            112,
            112,
          )
        bitmap.close()
        icon = canvas.toDataURL('image/jpeg', 0.8)
      } catch {
        return warn('Choose a valid photo.')
      }
    }
    await act(op, { text: form.get('text'), icon })
  }
  async function act(op: string, params: object) {
    wait(true)
    warn('')
    try {
      const response = await api<{ id?: string }>(op, params)
      if (op === 'accept' || op === 'request') sound('send')
      if (op === 'request') {
        notify('Friend request sent')
        show(null)
      }
      if (op === 'accept') {
        notify('Friend added')
        show(null)
      }
      if (response.id) {
        const result = await api<Snapshot>('sync')
        setData(result)
        pick(result.communities.find((c) => c.id === response.id) || null)
        show(null)
      } else await sync()
    } catch (e) {
      warn((e as Error).message)
    } finally {
      wait(false)
    }
  }
  const finish = useCallback((message?: string) => {
    sound('ended')
    setSession(null)
    if (message) notify(message)
  }, [])
  const list = (groups ? data.communities : data.friends)
    .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (b.latest || 0) - (a.latest || 0))
  const caller = data.friends.find((f) => f.id === data.ring?.caller)
  const ringing = !session && caller ? data.ring?.id : undefined
  useEffect(() => {
    if (!ringing) return
    sound('ring')
    const repeat = setInterval(() => sound('ring'), 3500)
    const limit = setTimeout(() => clearInterval(repeat), 45000)
    return () => {
      clearInterval(repeat)
      clearTimeout(limit)
      stopSound('ring')
    }
  }, [ringing])
  const count = data.incoming.length
  const add = () => show(groups ? 'create' : 'request')
  return (
    <main className={'fz' + (thread ? ' selected' : '')}>
      <header className="top glass">
        <button className="brand" onClick={() => switchTab(false)}>
          <Image src="/fuzion.svg" width={42} height={42} alt="" />
          FuZion
        </button>
        <nav>
          {[false, true].map((g) => (
            <button
              key={String(g)}
              aria-pressed={groups === g}
              onClick={() => switchTab(g)}
            >
              {g ? <Orbit /> : <Users />}
              {g ? 'Communities' : 'Friends'}
            </button>
          ))}
        </nav>
        <div className="tools">
          <SettingsButton />
          <button
            className="inbox"
            aria-label="Friend requests"
            title="Friend requests"
            onClick={() => show('requests')}
          >
            <Inbox />
            {count > 0 && <b>{count}</b>}
          </button>
          <UserButton afterSignOutUrl="/" />
        </div>
      </header>
      <div className="work">
        <aside className="glass">
          <div className="line">
            <h2>{groups ? 'Communities' : 'Messages'}</h2>
            <button
              className="sq"
              title={groups ? 'Create community' : 'Add friend'}
              aria-label={groups ? 'Create community' : 'Add friend'}
              onClick={add}
            >
              <Plus />
            </button>
          </div>
          <label className="finder">
            <Search />
            <input
              value={search}
              onChange={(e) => filter(e.target.value)}
              placeholder={groups ? 'Find a community' : 'Find a friend'}
            />
          </label>
          {!groups && (
            <button className="requests" onClick={() => show('requests')}>
              <UserPlus />
              Friend requests <span>{count || ''}</span>
              <ChevronRight />
            </button>
          )}
          <small>
            {groups ? 'Your communities' : 'Direct messages'} · {list.length}
          </small>
          <div className="rows">
            {list.map((t) => (
              <button
                key={t.id}
                aria-current={thread?.id === t.id}
                className="row"
                onClick={() => {
                  if (thread?.id !== t.id) pick(t)
                }}
              >
                <Avatar p={t} />
                <strong>{t.name}</strong>
                {(t.latest || 0) > (seen.current.get(t.id) || 0) && (
                  <span aria-label="New message" className="unread" />
                )}
                {t.community ? <Hash /> : <MessageCircle />}
              </button>
            ))}
            {!list.length && loaded && (
              <p>
                {search
                  ? 'No matches'
                  : groups
                    ? 'Join with a code or start your own.'
                    : 'Your friends will appear here.'}
              </p>
            )}
          </div>
          <div className="actions">
            <button className="primary" onClick={add}>
              {groups ? <Plus /> : <UserPlus />}
              {groups ? 'Create community' : 'Add friend'}
            </button>
            <button onClick={() => (groups ? show('join') : copy(me.id))}>
              {groups ? <Orbit /> : <Copy />}
              {groups ? 'Join community' : 'Copy my FuZion ID'}
            </button>
          </div>
        </aside>
        <section className="glass stage">
          {thread ? (
            <Chat
              key={thread.id}
              thread={thread}
              me={me}
              messages={data.messages}
              sync={sync}
              back={() => pick(null)}
              invite={() => show('invite')}
              call={(video) => setSession({ video, peer: thread })}
              notify={notify}
            />
          ) : (
            <div className="welcome">
              <div className="orbit">
                <Spark mood={groups ? 'GG' : 'Hello'} />
                <i>
                  <MessageCircle />
                </i>
                <i>
                  <Users />
                </i>
              </div>
              <h1>
                {groups ? (
                  'Your people, your space'
                ) : (
                  <>
                    Hey, <em>{me.name.split(' ')[0]}</em>
                  </>
                )}
              </h1>
              <p>
                {groups
                  ? 'Bring friends together in a shared community chat.'
                  : count
                    ? 'You have new friend requests waiting.'
                    : data.friends.length
                      ? 'Pick a friend to send a message or start a call.'
                      : 'Add a friend to start chatting, calling and sharing your screen.'}
              </p>
              <div className="tools">
                <button
                  className="primary"
                  onClick={!groups && count ? () => show('requests') : add}
                >
                  {groups ? <Plus /> : <UserPlus />}
                  {groups
                    ? 'Create community'
                    : count
                      ? 'View requests'
                      : 'Add friend'}
                </button>
                <button
                  className="sq"
                  onClick={() => (groups ? show('join') : copy(me.id))}
                >
                  {groups ? 'Join with code' : 'Copy my ID'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
      {offline && (
        <button className="notice" onClick={sync}>
          Connection interrupted · Retry
        </button>
      )}
      {note && (
        <div className="notice" role="status">
          {note}
        </div>
      )}
      <Dialog
        open={!!panel}
        onOpenChange={(value) => {
          if (!value) show(null)
        }}
      >
        <DialogContent className="fz modal">
          {panel && (
            <>
              <DialogTitle>{titles[panel]}</DialogTitle>
              {panel === 'requests' ? (
                <div className="rows">
                  {!count && !data.outgoing.length && (
                    <p>No pending requests.</p>
                  )}
                  {[...data.incoming, ...data.outgoing].map((p, i) => (
                    <div className="row" key={p.id}>
                      <Avatar p={p} />
                      <strong>{p.name}</strong>
                      {i < count ? (
                        <button
                          disabled={busy}
                          aria-label="Accept"
                          onClick={() => act('accept', { peer: p.id })}
                        >
                          <Check />
                        </button>
                      ) : (
                        'Sent'
                      )}
                      <button
                        disabled={busy}
                        aria-label="Dismiss"
                        onClick={() => act('dismiss', { peer: p.id })}
                      >
                        <X />
                      </button>
                    </div>
                  ))}
                </div>
              ) : panel === 'invite' ? (
                <>
                  <p>
                    Share this code with people you want in {thread?.name}. They
                    can enter it under Join community.
                  </p>
                  <code>{thread?.inviteCode}</code>
                  <button
                    className="primary"
                    onClick={() => copy(thread?.inviteCode || '')}
                  >
                    <Copy /> Copy invite code
                  </button>
                </>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void submit(panel, new FormData(e.currentTarget))
                  }}
                >
                  <label>
                    {panel === 'request'
                      ? 'Friend’s email or FuZion ID'
                      : panel === 'join'
                        ? 'Invite code'
                        : 'Community name'}
                    <input
                      autoFocus
                      required
                      name="text"
                      maxLength={panel === 'create' ? 48 : 254}
                    />
                  </label>
                  {panel === 'create' && (
                    <label>
                      Community icon (optional)
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        name="icon"
                      />
                    </label>
                  )}
                  <button className="primary" disabled={busy}>
                    {busy
                      ? 'Working…'
                      : panel === 'request'
                        ? 'Send request'
                        : titles[panel]}
                  </button>
                </form>
              )}
              {error && <p role="alert">{error}</p>}
            </>
          )}
        </DialogContent>
      </Dialog>
      {session ? (
        <Call session={session} finish={finish} />
      ) : (
        data.ring &&
        caller && (
          <div className="ring glass" role="alert">
            {caller.name} · Incoming {data.ring.video ? 'video' : 'audio'} call
            <button
              className="primary"
              onClick={() => {
                show(null)
                setSession({
                  peer: caller,
                  incoming: data.ring!.id,
                  video: data.ring!.video,
                })
                setData({ ...data, ring: null })
              }}
            >
              Answer
            </button>
            <button
              onClick={() => {
                setData((d) => ({ ...d, ring: null }))
                api('end', { call: data.ring?.id })
                  .then(sync)
                  .catch(() => notify('Could not decline'))
              }}
            >
              Decline
            </button>
          </div>
        )
      )}
    </main>
  )
}

function Chat({
  thread,
  me,
  messages,
  sync,
  back,
  invite,
  call,
  notify,
}: {
  thread: Thread
  me: Person
  messages: ChatMessage[]
  sync: () => Promise<void>
  back: () => void
  invite: () => void
  call: (video: boolean) => void
  notify: (s: string) => void
}) {
  const [draft, type] = useState(''),
    [picker, toggle] = useState(false),
    [busy, wait] = useState(false)
  const [log, setLog] = useState<ChatMessage[]>([]),
    [more, setMore] = useState(true)
  const area = useRef<HTMLDivElement>(null)
  const pinned = useRef(true)
  useEffect(() => {
    if (messages.length)
      setLog((old) => [
        ...old.filter((m) => m.id < messages[0].id),
        ...messages,
      ])
  }, [messages])
  const last = log.at(-1)?.id
  useEffect(() => {
    if (pinned.current && area.current)
      area.current.scrollTop = area.current.scrollHeight
  }, [last])
  async function older() {
    try {
      const rows = await api<ChatMessage[]>('history', {
        ...target(thread),
        before: log[0].id,
      })
      setMore(rows.length === 50)
      setLog((old) => [
        ...rows,
        ...old.filter((m) => m.id > (rows.at(-1)?.id || 0)),
      ])
    } catch {
      notify('History unavailable.')
    }
  }
  async function send(text: string, sticker = false) {
    if (!text.trim() || busy) return
    wait(true)
    try {
      await api('send', { ...target(thread), text, sticker })
      sound(sticker ? 'sticker' : 'send')
      if (!sticker) type('')
      toggle(false)
      pinned.current = true
      await sync()
    } catch (e) {
      notify((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="bar">
        <button aria-label="Back" onClick={back}>
          <ArrowLeft />
        </button>
        <Avatar p={thread} />
        <strong>
          {thread.name}
          {thread.community && <span> # general</span>}
        </strong>
        {thread.community ? (
          <button onClick={invite}>
            <UserPlus /> Invite
          </button>
        ) : (
          <>
            <button
              title="Audio call"
              aria-label="Audio call"
              onClick={() => call(false)}
            >
              <Phone />
            </button>
            <button
              title="Video call"
              aria-label="Video call"
              onClick={() => call(true)}
            >
              <Video />
            </button>
          </>
        )}
      </div>
      <div
        className="feed"
        ref={area}
        onScroll={(e) => {
          const a = e.currentTarget
          pinned.current = a.scrollHeight - a.scrollTop - a.clientHeight < 90
        }}
      >
        {more && log.length >= 50 && (
          <button onClick={older}>Earlier messages</button>
        )}
        {!log.length && (
          <div className="empty">
            <Spark />
            <h2>
              {thread.community
                ? 'Welcome to ' + thread.name
                : 'Say hi to ' + thread.name}
            </h2>
            <p>
              {thread.community
                ? 'Invite friends with your community code.'
                : 'Send your first message or sticker.'}
            </p>
          </div>
        )}
        {log.map((m) => (
          <article key={m.id} className={m.author.id === me.id ? 'mine' : ''}>
            <small>
              {m.author.name} ·{' '}
              {new Date(m.createdAt).toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </small>
            {m.sticker ? <Spark mood={m.text} /> : <p>{m.text}</p>}
          </article>
        ))}
      </div>
      {picker && (
        <div className="stickers">
          <strong>FuZion · Spark</strong>
          {stickers.map((s) => (
            <button
              disabled={busy}
              key={s}
              title={s}
              onClick={() => send(s, true)}
            >
              <Spark mood={s} />
            </button>
          ))}
        </div>
      )}
      <form
        className="compose"
        onSubmit={(e) => {
          e.preventDefault()
          void send(draft)
        }}
      >
        <button
          type="button"
          aria-label="FuZion stickers"
          aria-expanded={picker}
          onClick={() => {
            toggle(!picker)
            sound(picker ? 'close' : 'open')
          }}
        >
          <Smile />
        </button>
        <input
          placeholder={'Message ' + thread.name}
          aria-label="Message"
          maxLength={2000}
          readOnly={busy}
          value={draft}
          onChange={(e) => type(e.target.value)}
        />
        <button
          disabled={!draft.trim() || busy}
          className="primary"
          aria-label="Send"
        >
          <Send />
        </button>
      </form>
    </>
  )
}
