'use client'

import { useEffect, useState } from 'react'
import * as Menu from '@radix-ui/react-dropdown-menu'
import {
  ChevronDown,
  Copy,
  Settings,
  UserCircle,
  Timer,
  Gamepad2,
  Code2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import { useSettings } from './appearance'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from './ui/dialog'
import { Avatar } from './lobby'
import { Person } from '@/lib/social'
import { sound } from '@/lib/sound'

export function ProfileMenu({
  me,
  activity,
  copy,
  dev,
}: {
  me: Person
  activity: () => void
  copy: () => void
  dev: boolean
}) {
  const settings = useSettings()
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger
        className="pilot"
        aria-label="Profile menu"
        title="Profile and settings"
      >
        <span className="halo">
          <Avatar p={me} />
        </span>
        <ChevronDown />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          align="end"
          sideOffset={12}
          collisionPadding={10}
          className="fz profileList"
        >
          <div>
            <Avatar p={me} />
            <span className="playerLabel">
              <strong>{me.name}</strong>
              <small>{me.username ? '@' + me.username : 'FuZion'}</small>
            </span>
          </div>
          <Menu.Item onSelect={activity}>
            {dev ? <Code2 /> : <Gamepad2 />}Edit {dev ? 'status' : 'activity'}
          </Menu.Item>
          <Menu.Item onSelect={copy}>
            <Copy />
            {me.username ? 'Copy username' : 'Copy my ID'}
          </Menu.Item>
          <Menu.Separator />
          <Menu.Item onSelect={() => settings(false)}>
            <Settings />
            Settings
          </Menu.Item>
          <Menu.Item onSelect={() => settings(true)}>
            <UserCircle />
            Account & security
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}

function clock(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

export function SessionTimer({ dev }: { dev: boolean }) {
  const [minutes, setMinutes] = useState(25)
  const [left, setLeft] = useState(minutes * 60)
  const [end, setEnd] = useState(0)
  const [open, show] = useState(false)
  useEffect(() => {
    if (!end) return
    function tick() {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(remaining)
      if (!remaining) {
        setEnd(0)
        sound('friend')
        show(true)
      }
    }
    const timer = setInterval(tick, 500)
    return () => clearInterval(timer)
  }, [end])
  function reset(n: number) {
    setEnd(0)
    setMinutes(n)
    setLeft(n * 60)
  }
  const label = dev ? 'Focus timer' : 'Session timer'
  return (
    <>
      <button
        className="sessionClock"
        title={label}
        aria-label={label}
        onClick={() => show(true)}
      >
        <Timer />
        {(end > 0 || left < minutes * 60) && <b>{clock(left)}</b>}
      </button>
      <Dialog open={open} onOpenChange={show}>
        <DialogContent className="fz modal countdown">
          <DialogTitle>{left ? label : 'Time for a break'}</DialogTitle>
          <DialogDescription>
            {left
              ? 'Get a reminder to take a break while FuZion is open.'
              : 'Your session is complete. Start another when you’re ready.'}
          </DialogDescription>
          <output
            style={{
              background:
                'conic-gradient(var(--ice) ' +
                (100 * left) / (minutes * 60) +
                '%,var(--wash) 0)',
            }}
          >
            <span>{clock(left)}</span>
          </output>
          <div>
            {[5, 15, 25, 45].map((n) => (
              <button
                key={n}
                aria-pressed={minutes === n}
                onClick={() => reset(n)}
              >
                {n} min
              </button>
            ))}
          </div>
          <div>
            <button aria-label="Reset timer" onClick={() => reset(minutes)}>
              <RotateCcw />
            </button>
            <button
              className="primary"
              onClick={() => {
                if (end) {
                  setEnd(0)
                } else {
                  const duration = left || minutes * 60
                  setLeft(duration)
                  setEnd(Date.now() + duration * 1000)
                  show(false)
                }
              }}
            >
              {end ? <Pause /> : <Play />}
              {end
                ? 'Pause'
                : left && left !== minutes * 60
                  ? 'Resume'
                  : 'Start timer'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
