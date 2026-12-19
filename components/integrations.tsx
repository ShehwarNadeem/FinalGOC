'use client'

import { useState, useEffect, useRef } from 'react'
import {
  Blocks,
  Folder,
  CalendarClock,
  Headphones,
  Braces,
  Bot,
  X,
  ExternalLink,
  Send,
  Trash2,
  ChevronLeft,
} from 'lucide-react'
import { Projects } from './projects'
import { Planner } from './planner'
import { SpotifyPanel } from './spotify'
import { sound } from '@/lib/sound'
import { toolURL, aiURL } from '@/lib/connectors'

const tabs = [
  ['Projects', Folder],
  ['Spotify', Headphones],
  ['Tools', Braces],
  ['AI chat', Bot],
  ['Planner', CalendarClock],
] as const
export function Integrations({
  open,
  id,
  close,
  dev,
}: {
  open: boolean
  id: string
  dev: boolean
  close: () => void
}) {
  const [tab, select] = useState(0)
  useEffect(() => {
    if (location.search.includes('spotify=return')) {
      select(1)
      history.replaceState(null, '', '/')
    }
  }, [])
  const key = 'fuzion-' + id + '-'
  return (
    <section
      hidden={!open}
      className="dock"
      aria-label={dev ? 'Developer integrations' : 'Gaming planner'}
    >
      <div className="dockHead">
        <Blocks />
        <h2>{dev ? 'Integrations' : 'Gaming planner'}</h2>
        <button
          aria-label={dev ? 'Minimize integrations' : 'Close planner'}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {dev && (
        <div className="dockTabs">
          {tabs.map(([label, Icon], i) => (
            <button
              key={label}
              aria-pressed={tab === i}
              onClick={(e) => {
                e.currentTarget
                  .closest('.dock')
                  ?.querySelector('.dockBody')
                  ?.scrollTo?.(0, 0)
                select(i)
                sound('switch')
              }}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="dockBody">
        <div hidden={!dev || tab !== 0}>
          <Projects storage={key} />
        </div>
        <div hidden={!dev || tab !== 1}>
          <SpotifyPanel storage={key} />
        </div>
        <div hidden={!dev || tab !== 2}>
          <JsonTools />
          <ToolLinks storage={key + 'shortcuts'} />
        </div>
        <div hidden={!dev || tab !== 3}>{dev && <AIChat />}</div>
        <Planner
          me={id}
          storage={key + 'planner'}
          visible={!dev || tab === 4}
          dev={dev}
        />
      </div>
    </section>
  )
}

const providers = [
  [
    'ChatGPT',
    'https://chatgpt.com',
    'https://platform.openai.com/api-keys',
    'https://api.openai.com/v1/chat/completions',
  ],
  [
    'Claude',
    'https://claude.ai',
    'https://console.anthropic.com/settings/keys',
    'https://api.anthropic.com/v1/chat/completions',
  ],
  [
    'Perplexity',
    'https://www.perplexity.ai',
    'https://www.perplexity.ai/account/api/keys',
    'https://api.perplexity.ai/chat/completions',
  ],
  [
    'Gemini',
    'https://gemini.google.com',
    'https://aistudio.google.com/apikey',
    'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  ],
  [
    'Ollama',
    'https://ollama.com',
    'https://ollama.com/download',
    'http://localhost:11434/v1/chat/completions',
  ],
  [
    'LM Studio',
    'https://lmstudio.ai',
    'https://lmstudio.ai/docs',
    'http://localhost:1234/v1/chat/completions',
  ],
]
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
        <h3>Connect your AI</h3>
        <div className="providers">
          {providers.map(([name, link, keys, base]) => (
            <div key={name}>
              <button
                aria-pressed={endpoint === base}
                onClick={() => {
                  setEndpoint(base)
                  setToken('')
                  setModel('')
                  warn('')
                  sound('switch')
                }}
              >
                {name}
              </button>
              <a href={link} target="_blank" rel="noreferrer">
                Open
              </a>
              <a href={keys} target="_blank" rel="noreferrer">
                {base.startsWith('http:') ? 'Setup' : 'API keys'}
                <ExternalLink />
              </a>
            </div>
          ))}
        </div>
        <small>
          Select a provider to fill the endpoint. Enter your model ID below.
          Browser access depends on the provider. Local models must allow this
          site’s origin.
        </small>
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
              onChange={(e) => {
                setEndpoint(e.target.value)
                setToken('')
              }}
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
