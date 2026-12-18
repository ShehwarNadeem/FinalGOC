'use client'

import Image from 'next/image'
import { Check, Play, RotateCcw, Settings, Sparkles } from 'lucide-react'
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from './ui/dialog'

const storageKey = 'fuzion-appearance-v1'
const themes = ['Aurora', 'Lagoon', 'Ember', 'Orchid', 'Midnight', 'Daylight']
const choices = {
  palette: themes,
  wallpaper: ['Glow', 'Stars', 'Grid', 'Plain'],
  bubble: ['Classic', 'Round', 'Square'],
  textSize: ['Small', 'Medium', 'Large'],
  density: ['Relaxed', 'Compact'],
  surface: ['Glass', 'Solid'],
  intro: ['On', 'Off'],
}
type Option = keyof typeof choices
type Preferences = Record<Option, string>
const defaults: Preferences = {
  palette: 'Aurora',
  wallpaper: 'Glow',
  bubble: 'Classic',
  textSize: 'Medium',
  density: 'Relaxed',
  surface: 'Glass',
  intro: 'On',
}

function readSettings() {
  const result = { ...defaults }
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '{}')
    for (const key of Object.keys(choices) as Option[]) {
      if (choices[key].includes(value?.[key])) result[key] = value[key]
    }
  } catch {
    /* Storage can be disabled in private windows. */
  }
  return result
}

const ShowSettings = createContext(() => {})

export function SettingsButton() {
  const show = useContext(ShowSettings)
  return (
    <button type="button" title="Settings" aria-label="Settings" onClick={show}>
      <Settings />
    </button>
  )
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(defaults)
  const [open, setOpen] = useState(false)
  const [intro, play] = useState(0)
  const [saved, setSaved] = useState(true)
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => {
      setReduced(media.matches)
      if (media.matches) play(0)
    }
    update()
    const initial = readSettings()
    setPrefs(initial)
    if (!media.matches && initial.intro === 'On') play(1)
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null)
        setPrefs(readSettings())
    }
    window.addEventListener('storage', sync)
    media.addEventListener('change', update)
    return () => {
      window.removeEventListener('storage', sync)
      media.removeEventListener('change', update)
    }
  }, [])

  useEffect(() => {
    if (!intro) return
    const dismiss = () => play(0)
    const timer = setTimeout(dismiss, 1500)
    window.addEventListener('keydown', dismiss)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', dismiss)
    }
  }, [intro])

  useEffect(() => {
    // Radix dialogs render outside the main app tree.
    Object.assign(document.documentElement.dataset, prefs)
  }, [prefs])

  function change(next: Preferences) {
    setPrefs(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }

  function options(key: Option, label: string) {
    return (
      <fieldset className="choice">
        <legend>{label}</legend>
        <div className={key === 'palette' ? 'swatches' : 'segments'}>
          {choices[key].map((value) => {
            const selected = prefs[key] === value
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => change({ ...prefs, [key]: value })}
              >
                {key === 'palette' && (
                  <span data-palette={value} className="swatch">
                    {selected && <Check size={16} />}
                  </span>
                )}
                {value}
              </button>
            )
          })}
        </div>
      </fieldset>
    )
  }

  return (
    <ShowSettings.Provider value={() => setOpen(true)}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="fz modal preferences">
          <div>
            <DialogTitle>
              <Sparkles size={21} /> Make FuZion yours
            </DialogTitle>
            <DialogDescription>
              {saved
                ? 'Changes save automatically in this browser.'
                : 'Storage is unavailable. Changes last until you reload.'}
            </DialogDescription>
          </div>
          {options('palette', 'Theme')}
          <div className="chatPreview" aria-label="Chat preview">
            <article>
              <p>Game night?</p>
            </article>
            <article className="mine">
              <p>Count me in! 🎮</p>
            </article>
          </div>
          {options('wallpaper', 'Chat background')}
          {options('bubble', 'Message shape')}
          {options('textSize', 'Message size')}
          {options('density', 'Spacing')}
          {options('surface', 'Panels')}
          {options('intro', 'Launch animation')}
          {reduced && (
            <small>
              Your device’s reduced motion setting pauses the intro.
            </small>
          )}
          <div className="prefActions">
            <button
              disabled={reduced}
              onClick={() => {
                setOpen(false)
                play(Date.now())
              }}
            >
              <Play />
              Replay intro
            </button>
            <button onClick={() => change(defaults)}>
              <RotateCcw />
              Reset
            </button>
          </div>
          <p className="dedication">Made with 💝 for the Community</p>
        </DialogContent>
      </Dialog>
      {intro !== 0 && (
        <div
          key={intro}
          className="fzIntro"
          aria-hidden="true"
          onClick={() => play(0)}
        >
          <div className="introMark">
            <span />
            <span />
            <Image src="/fuzion.svg" alt="" width={104} height={104} priority />
          </div>
          <strong>FuZion</strong>
        </div>
      )}
    </ShowSettings.Provider>
  )
}
