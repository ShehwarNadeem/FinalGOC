'use client'

import { useState, useEffect } from 'react'
import {
  Folder,
  Heart,
  Flag,
  Shield,
  Flame,
  Hexagon,
  Terminal,
  Rocket,
  Plus,
  Pencil,
  Check,
  Trash2,
} from 'lucide-react'
import { editors, editorLink } from '@/lib/connectors'
import { sound } from '@/lib/sound'
import { z } from 'zod'

const markers = { Folder, Shield, Flame, Hexagon, Terminal, Rocket }
const colors = [
  '#59bedf',
  '#9880ff',
  '#37c796',
  '#ffa953',
  '#ff698c',
  '#cd77d8',
]
const schema = z.object({
  id: z.string(),
  path: z.string(),
  name: z.string(),
  editor: z.enum(editors),
  color: z.string(),
  marker: z.enum([
    'Folder',
    'Shield',
    'Flame',
    'Hexagon',
    'Terminal',
    'Rocket',
  ]),
  favorite: z.boolean(),
  critical: z.boolean(),
  opened: z.number(),
  count: z.number(),
})
type Project = z.infer<typeof schema>
const initial: Project = {
  id: '',
  path: '',
  name: '',
  editor: 'VS Code',
  color: colors[0],
  marker: 'Folder',
  favorite: false,
  critical: false,
  opened: 0,
  count: 0,
}

export function Projects({ storage }: { storage: string }) {
  const [items, list] = useState<Project[]>([]),
    [draft, edit] = useState<Project | null>(null),
    [view, set] = useState('Folders'),
    [error, warn] = useState(''),
    [search, type] = useState('')
  useEffect(() => {
    try {
      const data = localStorage.getItem(storage + 'projects')
      const legacy = localStorage.getItem(storage + 'editor')
      if (data) list(schema.array().parse(JSON.parse(data)))
      else if (legacy && editorLink(legacy, 'VS Code'))
        list([
          {
            ...initial,
            id: crypto.randomUUID(),
            path: legacy,
            name: legacy.split(/[\\/]/).pop() || legacy,
          },
        ])
    } catch {
      warn('Unable to read projects in this browser.')
    }
  }, [storage])
  function save(next: Project[]) {
    list(next)
    warn('')
    try {
      localStorage.setItem(storage + 'projects', JSON.stringify(next))
      localStorage.removeItem(storage + 'editor')
    } catch {
      warn('Could not save projects in this browser.')
    }
  }
  function update(p: Project) {
    save([
      p,
      ...items
        .filter((i) => i.id !== p.id)
        .map((i) => (p.critical ? { ...i, critical: false } : i)),
    ])
  }
  function start(project: Project) {
    warn('')
    edit(project)
  }
  if (draft)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const path = draft.path.trim()
          if (!editorLink(path, draft.editor)) {
            warn(
              'Use an absolute folder path for this editor. GitHub URLs work in VS Code.',
            )
            return
          }
          if (
            items.some(
              (i) =>
                i.path === path &&
                i.editor === draft.editor &&
                i.id !== draft.id,
            )
          ) {
            warn('Already saved under this editor.')
            return
          }
          update({
            ...draft,
            id: draft.id || crypto.randomUUID(),
            path,
            name:
              draft.name.trim() ||
              path.split(/[\\/]/).filter(Boolean).pop() ||
              path,
          })
          edit(null)
          type('')
          set('Folders')
          sound('save')
        }}
      >
        <h3>{draft.id ? 'Edit project' : 'New project'}</h3>
        <label>
          Environment
          <select
            className="field"
            value={draft.editor}
            onChange={(e) =>
              edit({ ...draft, editor: e.target.value as Project['editor'] })
            }
          >
            {editors.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Folder path
          <input
            required
            placeholder="C:\Projects\FuZion"
            value={draft.path}
            onChange={(e) => edit({ ...draft, path: e.target.value })}
          />
        </label>
        <small>
          {draft.editor === 'VS Code'
            ? 'You can also paste a GitHub repository URL.'
            : draft.editor === 'PyCharm'
              ? 'Requires JetBrains Toolbox and a project already known by its folder name.'
              : 'Requires the desktop editor and its URL handler.'}
        </small>
        <label>
          Label
          <input
            placeholder="Use folder name"
            value={draft.name}
            onChange={(e) => edit({ ...draft, name: e.target.value })}
          />
        </label>
        <div className="markerRow">
          {colors.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={'Color ' + c}
              aria-pressed={draft.color === c}
              style={{ background: c }}
              onClick={() => edit({ ...draft, color: c })}
            >
              {draft.color === c && <Check />}
            </button>
          ))}
        </div>
        <div className="markerRow" style={{ color: draft.color }}>
          {(Object.keys(markers) as Project['marker'][]).map((m) => {
            const Icon = markers[m]
            return (
              <button
                key={m}
                type="button"
                aria-label={m}
                aria-pressed={draft.marker === m}
                onClick={() => edit({ ...draft, marker: m })}
              >
                <Icon />
              </button>
            )
          })}
        </div>
        <div className="dockRow">
          <button
            type="button"
            aria-pressed={draft.favorite}
            onClick={() => edit({ ...draft, favorite: !draft.favorite })}
          >
            <Heart />
            Favorite
          </button>
          <button
            type="button"
            aria-pressed={draft.critical}
            onClick={() => edit({ ...draft, critical: !draft.critical })}
          >
            <Flag />
            Top priority
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        <button className="primary">Save project</button>
        <div className="dockRow">
          <button
            type="button"
            onClick={() => {
              edit(null)
              warn('')
            }}
          >
            Cancel
          </button>
          {draft.id && (
            <button
              type="button"
              onClick={() => {
                save(items.filter((i) => i.id !== draft.id))
                edit(null)
              }}
            >
              <Trash2 />
              Remove shortcut
            </button>
          )}
        </div>
      </form>
    )
  const shown = items
    .filter(
      (p) =>
        (view !== 'Favorites' || p.favorite) &&
        ((view !== 'Recent' && view !== 'Most opened') || p.count > 0) &&
        [p.name, p.editor, p.path]
          .join(' ')
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      view === 'Recent'
        ? b.opened - a.opened
        : view === 'Most opened'
          ? b.count - a.count
          : Number(b.critical) - Number(a.critical) ||
            Number(b.favorite) - Number(a.favorite) ||
            a.name.localeCompare(b.name),
    )
  function row(p: Project) {
    const Icon = markers[p.marker]
    return (
      <div
        key={p.id}
        className={'projectItem' + (p.critical ? ' priority' : '')}
        style={{ borderLeftColor: p.color }}
      >
        <a
          className="launchProject"
          href={editorLink(p.path, p.editor) || undefined}
          target={p.path.startsWith('https:') ? '_blank' : undefined}
          rel="noreferrer"
          title={p.path}
          onClick={() => {
            update({ ...p, count: p.count + 1, opened: Date.now() })
            sound('project')
          }}
        >
          <Icon style={{ color: p.color }} />
          <span>
            {p.critical && <b>Top priority</b>}
            <strong>{p.name}</strong>
            <small>
              {p.editor} · {p.count} opens
            </small>
          </span>
        </a>
        <button
          aria-label={'Favorite ' + p.name}
          aria-pressed={p.favorite}
          onClick={() => {
            update({ ...p, favorite: !p.favorite })
            sound('save')
          }}
        >
          <Heart fill={p.favorite ? 'currentColor' : 'none'} />
        </button>
        <button aria-label={'Edit ' + p.name} onClick={() => start(p)}>
          <Pencil />
        </button>
      </div>
    )
  }
  return (
    <>
      <div className="dockRow">
        <h3>Projects</h3>
        <button className="primary" onClick={() => start(initial)}>
          <Plus />
          New folder
        </button>
      </div>
      <input
        aria-label="Find projects"
        placeholder="Find a folder or editor"
        value={search}
        onChange={(e) => type(e.target.value)}
      />
      <select
        aria-label="Project filter"
        className="field"
        value={view}
        onChange={(e) => set(e.target.value)}
      >
        {['Folders', 'Favorites', 'Recent', 'Most opened'].map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      {error && <p role="alert">{error}</p>}
      {view === 'Folders' ? (
        editors.map((editor) => {
          const rows = shown.filter((p) => p.editor === editor)
          return (
            <section className="editorGroup" key={editor}>
              <div className="dockRow">
                <strong>
                  {editor} · {rows.length}
                </strong>
                <button
                  aria-label={'Add ' + editor + ' folder'}
                  onClick={() => start({ ...initial, editor })}
                >
                  <Plus />
                </button>
              </div>
              {rows.map(row)}
            </section>
          )
        })
      ) : shown.length ? (
        shown.map(row)
      ) : (
        <p>No matching projects yet.</p>
      )}
      <small>
        Shortcuts stay in this browser. Open counts track launch clicks.
      </small>
    </>
  )
}
