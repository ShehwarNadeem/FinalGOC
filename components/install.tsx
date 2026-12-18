'use client'

import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Download, Share, Smartphone, CheckCircle2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from './ui/dialog'

type InstallPrompt = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
const Install = createContext({
  installed: false,
  ios: false,
  request: async () => false,
})

export function InstallProvider({ children }: { children: ReactNode }) {
  const prompt = useRef<InstallPrompt>()
  const [installed, mark] = useState(false)
  const [ios, setIOS] = useState(false)
  useEffect(() => {
    const app = window.matchMedia('(display-mode: standalone)')
    const standalone = () =>
      app.matches ||
      !!(navigator as Navigator & { standalone?: boolean }).standalone
    const changed = () => mark(standalone())
    const complete = () => {
      prompt.current = undefined
      mark(true)
    }
    const capture = (event: Event) => {
      event.preventDefault()
      prompt.current = event as InstallPrompt
    }
    changed()
    setIOS(
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    )
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', complete)
    app.addEventListener('change', changed)
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      void navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch(() => {})
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', complete)
      app.removeEventListener('change', changed)
    }
  }, [])
  async function request() {
    const event = prompt.current
    if (!event) return false
    prompt.current = undefined
    try {
      await event.prompt()
      const { outcome } = await event.userChoice
      if (outcome === 'accepted') mark(true)
      return true
    } catch {
      return false
    }
  }
  return (
    <Install.Provider value={{ installed, ios, request }}>
      {children}
    </Install.Provider>
  )
}

export function InstallButton({ compact = false }: { compact?: boolean }) {
  const { installed, ios, request } = useContext(Install)
  const [guide, show] = useState(false)
  if (installed)
    return compact ? null : (
      <span className="installStatus">
        <CheckCircle2 size={16} />
        FuZion installed
      </span>
    )
  return (
    <>
      <button
        type="button"
        className={'installButton' + (compact ? ' compactInstall' : '')}
        aria-label="Install FuZion"
        title="Install FuZion"
        onClick={async () => {
          if (!(await request())) show(true)
        }}
      >
        <Download />
        {!compact && <span>Install FuZion</span>}
      </button>
      <Dialog open={guide} onOpenChange={show}>
        <DialogContent className="fz modal installGuide">
          <DialogTitle>
            <Smartphone /> Install FuZion
          </DialogTitle>
          <DialogDescription>
            Add FuZion to your Home Screen to launch it in its own window. Chats
            and calls need internet access.
          </DialogDescription>
          <div className={ios ? 'guideSteps iosFirst' : 'guideSteps'}>
            <section>
              <strong>Android · Chrome</strong>
              <p>
                Open this page in Chrome. Tap ⋮, then Install app or Add to Home
                screen. Choose Install and confirm.
              </p>
            </section>
            <section>
              <strong>iPhone & iPad · Safari</strong>
              <p>
                Open this page in Safari. Tap Share <Share size={15} /> and
                choose Add to Home Screen. Turn on Open as Web App if shown,
                then tap Add.
              </p>
            </section>
          </div>
          <button className="primary" onClick={() => show(false)}>
            Got it
          </button>
        </DialogContent>
      </Dialog>
    </>
  )
}
