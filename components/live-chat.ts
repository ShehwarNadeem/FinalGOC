'use client'
import { useRef, useState, useEffect, useCallback } from 'react'
import { api, Thread, ChatMessage } from '@/lib/social'
import { deviceList, readable } from '@/lib/private-chat'
import { target } from './conversation'

const memory = new Map<string, ChatMessage[]>()
export function useLiveChat(
  me: string,
  thread: Thread,
  merge: (rows: ChatMessage[]) => void,
) {
  const [typing, set] = useState<{ name: string; id: string }>()
  const [loading, load] = useState(true)
  const [failed, fail] = useState(false)
  const [chat] = useState(thread)
  const sent = useRef(0)
  const timeout = useRef<ReturnType<typeof setTimeout>>()
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const receive = useCallback(
    (rows: ChatMessage[]) => {
      if (!rows.length) return
      const k = me + ':' + chat.id
      const recent = new Map((memory.get(k) || []).map((r) => [r.id, r]))
      for (const m of rows)
        if (recent.get(m.id)?.text !== '') recent.set(m.id, m)
      memory.set(
        k,
        Array.from(recent.values())
          .sort((a, b) => a.id - b.id)
          .slice(-50),
      )
      if (memory.size > 16) memory.delete(memory.keys().next().value)
      queue.current = queue.current
        .then(async () => {
          merge(await Promise.all(rows.map((m) => readable(me, chat, m))))
        })
        .catch(() => fail(true))
    },
    [me, chat, merge],
  )
  const [removed, erase] = useState<number[]>([])
  useEffect(() => {
    if (!removed.length) return
    const key = me + ':' + chat.id
    const cached = memory.get(key)
    if (cached)
      memory.set(
        key,
        cached.map((m) =>
          removed.includes(m.id) ? { ...m, text: '', sticker: false } : m,
        ),
      )
  }, [removed, me, chat.id])
  function indicate(active: boolean) {
    if (!active && !sent.current) return
    if (active && Date.now() - sent.current < 1600) return
    sent.current = active ? Date.now() : 0
    void api('typing', { ...target(chat), remove: !active }).catch(() => {})
  }
  useEffect(() => {
    void deviceList(me, chat).catch(() => {})
    let stopped = false,
      connected = false,
      reading = false,
      again = false,
      cursor = 0,
      initial = true
    let timer: ReturnType<typeof setTimeout>
    const cached = memory.get(me + ':' + chat.id)
    if (cached?.length) receive(cached)
    async function refresh() {
      if (stopped) return
      if (reading) {
        again = true
        return
      }
      reading = true
      clearTimeout(timer)
      try {
        const rows = await api<ChatMessage[]>('updates', {
          ...target(chat),
          initial,
          after: cursor,
        })
        if (stopped) return
        receive(rows)
        if (rows.length) cursor = rows.at(-1)!.id
        if (!initial && rows.length === 50) again = true
        initial = false
        fail(false)
        load(false)
      } catch {
        if (!stopped) fail(true)
      } finally {
        reading = false
        if (!stopped) {
          timer = setTimeout(
            refresh,
            again ? 0 : document.hidden ? 8000 : connected ? 6000 : 620,
          )
          again = false
        }
      }
    }
    void refresh()
    const source =
      typeof EventSource === 'undefined'
        ? null
        : new EventSource(
            '/api/events?' +
              new URLSearchParams(target(chat) as Record<string, string>),
          )
    if (source) {
      source.onerror = () => {
        connected = false
        void refresh()
      }
      source.onmessage = (e) => {
        if (stopped) return
        const event = JSON.parse(e.data)
        if (event.event === 'typing') {
          if (event.author === me) return
          clearTimeout(timeout.current)
          set(event.active ? { name: event.name, id: event.author } : undefined)
          timeout.current = setTimeout(() => set(undefined), 3500)
        } else if (event.event === 'delete') erase((old) => [...old, event.id])
        else if (event.event === 'message') {
          receive([event.message])
          set((prev) =>
            prev?.id === event.message.author.id ? undefined : prev,
          )
        } else {
          connected = true
          void refresh()
        }
      }
    }
    const visible = () => {
      if (!document.hidden) void refresh()
    }
    document.addEventListener('visibilitychange', visible)
    return () => {
      stopped = true
      source?.close()
      clearTimeout(timer)
      clearTimeout(timeout.current)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [me, chat, receive])
  return { typing, indicate, receive, removed, erase, loading, failed }
}
