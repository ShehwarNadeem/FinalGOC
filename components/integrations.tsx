'use client'

import { useState, useEffect, useRef } from 'react'
import {
  Blocks,
  Code2,
  Headphones,
  Braces,
  Bot,
  X,
  ExternalLink,
  Play,
  Send,
  Trash2,
  ChevronLeft,
} from 'lucide-react'
import { toolURL, projectURL, spotifyURL, aiURL } from '@/lib/connectors'

const tabs = [
  ['VS Code', Code2],
  ['Spotify', Headphones],
  ['Tools', Braces],
  ['AI chat', Bot],
] as const
export function Integrations({
  open,
  id,
  close,
}: {
  open: boolean
  id: string
  close: () => void
}) {
  const [tab, select] = useState(0)
  const [visited, mark] = useState([0])
  const key = 'fuzion-' + id + '-'
  return (
    <section
      hidden={!open}
      className="dock"
      aria-label="Developer integrations"
    >
      <div className="dockHead">
        <Blocks />
        <h2>Integrations</h2>
        <button aria-label="Minimize integrations" onClick={close}>
          <X />
        </button>
      </div>
      <div className="dockTabs">
        {tabs.map(([label, Icon], i) => (
          <button
            key={label}
            aria-pressed={tab === i}
            onClick={() => {
              select(i)
              if (!visited.includes(i)) mark([...visited, i])
            }}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      <div className="dockBody">
        <div hidden={tab !== 0}>
          <Connection storage={key + 'editor'} />
        </div>
        <div hidden={tab !== 1}>
          {visited.includes(1) && <Connection music storage={key + 'music'} />}
        </div>
        <div hidden={tab !== 2}>
          <JsonTools />
          <ToolLinks storage={key + 'shortcuts'} />
        </div>
        <div hidden={tab !== 3}>
          <AIChat />
        </div>
      </div>
    </section>
  )
}

// Store only the selected project or a canonical public Spotify embed URL.
function Connection({
  music = false,
  storage,
}: {
  music?: boolean
  storage: string
}) {
  const [value, input] = useState('')
  const [saved, setSaved] = useState('')
  const [error, warn] = useState('')
  const parse = music ? spotifyURL : projectURL
  useEffect(() => {
    try {
      const last = localStorage.getItem(storage) || ''
      if (last && parse(last)) {
        input(last)
        setSaved(last)
      }
    } catch {}
  }, [storage, music, parse])
  function save(raw: string) {
    const clean = raw.trim()
    if (clean && !parse(clean)) {
      warn(
        music
          ? 'Use an open.spotify.com track, album or playlist link.'
          : 'Use an absolute local path or a GitHub repository URL.',
      )
      return
    }
    const next = music && clean ? parse(clean)!.replace('/embed/', '/') : clean
    input(next)
    setSaved(next)
    warn('')
    try {
      if (next) localStorage.setItem(storage, next)
      else localStorage.removeItem(storage)
    } catch {
      warn('Browser storage unavailable. Changes last until reload.')
    }
  }
  const url = saved ? parse(saved) : null
  return (
    <>
      <h3>{music ? 'Spotify player' : 'Open a project'}</h3>
      <p>
        {music
          ? 'Paste a public track, album or playlist link to load Spotify here. Minimize this panel to keep the player open.'
          : 'Open a local folder in VS Code or a GitHub repository in the browser editor.'}
      </p>
      {url &&
        (music ? (
          <iframe
            src={url}
            title="Spotify player"
            width="100%"
            height="352"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            referrerPolicy="no-referrer"
          />
        ) : (
          <a
            className="projectLink"
            href={url}
            target={url.startsWith('https') ? '_blank' : undefined}
            rel="noopener noreferrer"
          >
            <Code2 />
            <span>{saved}</span>
            <ExternalLink />
          </a>
        ))}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (value.trim()) save(value)
        }}
      >
        <label>
          {music ? 'Spotify link' : 'Folder path or GitHub URL'}
          <input
            required
            value={value}
            onChange={(e) => input(e.target.value)}
            placeholder={
              music ? 'https://open.spotify.com/…' : 'C:\\Projects\\FuZion'
            }
            spellCheck={false}
          />
        </label>
        <button className="primary" disabled={!value.trim()}>
          {music ? <Play /> : <Code2 />}
          {music ? 'Load player' : 'Save project'}
        </button>
        {saved && (
          <button type="button" onClick={() => save('')}>
            {music ? 'Remove player' : 'Forget project'}
          </button>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      <small>
        {music
          ? 'Spotify controls playback availability.'
          : 'Select the saved project above to launch it. Local paths require the desktop app.'}{' '}
        Saved in this browser.
      </small>
    </>
  )
}

function ToolLinks({ storage }: { storage: string }) {
  const [links, update] = useState<string[]>([])
  const [value, input] = useState('')
  const [error, warn] = useState('')
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storage) || '[]')
      if (Array.isArray(saved))
        update(saved.filter((x) => typeof x === 'string' && toolURL(x) === x))
    } catch {}
  }, [storage])
  function save(next: string[]) {
    update(next)
    input('')
    warn('')
    try {
      localStorage.setItem(storage, JSON.stringify(next))
    } catch {
      warn('Could not save shortcuts in this browser.')
    }
  }
  return (
    <>
      <h3>Tool shortcuts</h3>
      <p>Pin your dashboards, docs or issue tracker in this browser.</p>
      {links.map((url) => (
        <div className="toolLink" key={url}>
          <a target="_blank" rel="noopener noreferrer" href={url}>
            <ExternalLink />
            {url.slice(8)}
          </a>
          <button
            aria-label={'Remove ' + url}
            onClick={() => save(links.filter((link) => link !== url))}
          >
            <X />
          </button>
        </div>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const url = toolURL(value)
          if (!url) {
            warn('Enter an HTTPS link without credentials, query or fragment.')
            return
          }
          save(Array.from(new Set([...links, url])))
        }}
      >
        <input
          aria-label="Tool URL"
          placeholder="https://…"
          type="url"
          required
          value={value}
          onChange={(e) => input(e.target.value)}
        />
        <button className="primary">Pin tool</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </>
  )
}

function JsonTools() {
  const [value, set] = useState('')
  const [note, say] = useState('')
  function format(indent: number) {
    try {
      set(JSON.stringify(JSON.parse(value), null, indent))
      say('Valid JSON')
    } catch {
      say('Invalid JSON. Check your quotes, commas and brackets.')
    }
  }
  return (
    <>
      <h3>JSON formatter</h3>
      <p>Check and format data locally in this browser.</p>
      <textarea
        aria-label="JSON input"
        spellCheck={false}
        rows={12}
        placeholder='{"project":"FuZion"}'
        value={value}
        onChange={(e) => {
          set(e.target.value)
          say('')
        }}
      />
      <div className="dockRow">
        <button className="primary" onClick={() => format(2)}>
          Format
        </button>
        <button onClick={() => format(0)}>Minify</button>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value)
              say('Copied')
            } catch {
              say('Select the text and copy manually.')
            }
          }}
        >
          Copy
        </button>
        <button
          aria-label="Clear JSON"
          onClick={() => {
            set('')
            say('')
          }}
        >
          <Trash2 />
        </button>
      </div>
      <p role="status">{note}</p>
    </>
  )
}

type Message = { role: 'user' | 'assistant'; content: string }
function AIChat() {
  const [endpoint, setEndpoint] = useState('')
  const [model, setModel] = useState('')
  const [token, setToken] = useState('')
  const [url, connect] = useState('')
  const [history, setHistory] = useState<Message[]>([])
  const [draft, type] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const request = useRef<AbortController>()
  const feed = useRef<HTMLDivElement>(null)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight
  }, [history, busy])
  async function send() {
    if (!draft.trim() || busy) return
    const messages: Message[] = [
      ...history,
      { role: 'user', content: draft.trim() },
    ]
    const controller = new AbortController()
    request.current = controller
    const timeout = setTimeout(() => controller.abort(), 90000)
    wait(true)
    warn('')
    try {
      const response = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        redirect: 'error',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: {
          'Content-Type': 'application/json',
          ...(token.trim() ? { Authorization: 'Bearer ' + token.trim() } : {}),
        },
        body: JSON.stringify({ model: model.trim(), messages, stream: false }),
      })
      if (!response.ok) {
        warn(
          'Provider returned ' +
            response.status +
            '. Check the model, key and quota.',
        )
        return
      }
      const content = (await response.json())?.choices?.[0]?.message?.content
      if (typeof content !== 'string' || !content.trim()) {
        warn('No text reply. Check the endpoint format.')
        return
      }
      setHistory([...messages, { role: 'assistant', content }])
      type('')
    } catch {
      warn(
        controller.signal.aborted
          ? 'Request stopped.'
          : 'Unable to reach the model. Check the URL and browser access (CORS).',
      )
    } finally {
      clearTimeout(timeout)
      wait(false)
    }
  }
  if (!url)
    return (
      <>
        <h3>Bring your own AI</h3>
        <p>
          Use a trusted Chat Completions endpoint that allows browser requests
          from FuZion.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const target = aiURL(endpoint)
            if (!target || !model.trim()) {
              warn(
                'Enter a full HTTPS or localhost URL ending in /chat/completions and a model name.',
              )
              return
            }
            warn('')
            connect(target)
          }}
        >
          <label>
            Endpoint
            <input
              required
              type="url"
              placeholder="https://host/v1/chat/completions"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
            />
          </label>
          <label>
            Model
            <input
              required
              placeholder="Model ID"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
          </label>
          <label>
            API key (optional)
            <input
              type="password"
              autoComplete="off"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </label>
          <small>
            Use a restricted or temporary key. Only this AI conversation and key
            go directly to the chosen endpoint when you send. Provider fees may
            apply. Leaving Developer mode clears this session.
          </small>
          {error && <p role="alert">{error}</p>}
          <button className="primary">Open AI chat</button>
        </form>
      </>
    )
  return (
    <>
      <div className="dockRow">
        <button
          disabled={busy}
          onClick={() => {
            connect('')
            setToken('')
            setHistory([])
            type('')
            warn('')
          }}
        >
          <ChevronLeft />
          Disconnect
        </button>
        <button
          disabled={busy}
          onClick={() => {
            setHistory([])
            warn('')
          }}
        >
          Clear chat
        </button>
      </div>
      <h3>{model}</h3>
      <small>Sending directly to {new URL(url).origin}</small>
      <div ref={feed} className="aiFeed" role="log">
        {history.map((m, i) => (
          <div key={i}>
            <strong>{m.role === 'user' ? 'You' : 'Assistant'}</strong>
            <p>{m.content}</p>
          </div>
        ))}
        {busy && <p>Waiting for reply…</p>}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        {error && <p role="alert">{error}</p>}
        <textarea
          aria-label="AI message"
          placeholder="Ask your model…"
          rows={3}
          value={draft}
          disabled={busy}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault()
              void send()
            }
          }}
        />
        {busy ? (
          <button type="button" onClick={() => request.current?.abort()}>
            Stop
          </button>
        ) : (
          <button disabled={!draft.trim()} className="primary">
            <Send />
            Send
          </button>
        )}
      </form>
    </>
  )
}
