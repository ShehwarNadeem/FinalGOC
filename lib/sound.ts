import { Cue, renderTone, sampleRate } from './tones'

export const defaultSound = {
  enabled: true,
  volume: 45,
  interface: true,
  alerts: true,
  calls: true,
}
export type SoundSettings = typeof defaultSound
type Group = 'interface' | 'alerts' | 'calls'
function group(cue: Cue): Group {
  switch (cue) {
    case 'message':
    case 'reminder':
    case 'hydrate':
    case 'friend':
      return 'alerts'
    case 'ring':
    case 'dialing':
    case 'connected':
    case 'ended':
    case 'on':
    case 'off':
      return 'calls'
    default:
      return 'interface'
  }
}
let settings = defaultSound
let context: AudioContext | undefined
let master: GainNode | undefined
const clips = new Map<Cue, AudioBuffer>()
const pending = new Map<Cue, number>()
const playing = new Map<Cue, { node: AudioBufferSourceNode; gain: GainNode }>()
let lastAlert = -Infinity
let launched = false
let awaitingLaunch = false

function enabled(cue: Cue) {
  return settings.enabled && settings.volume > 0 && settings[group(cue)]
}

export function configureSound(value: SoundSettings) {
  settings = value
  if (!enabled('launch')) awaitingLaunch = false
  playing.forEach((_, cue) => {
    if (!enabled(cue)) stopSound(cue)
  })
  pending.forEach((_, cue) => {
    if (!enabled(cue)) pending.delete(cue)
  })
  if (master && context)
    master.gain.setTargetAtTime(value.volume / 100, context.currentTime, 0.012)
}

function setup() {
  if (!context) {
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    master = ctx.createGain()
    master.gain.value = settings.volume / 100
    master.connect(ctx.destination)
    context = ctx
  }
  return context
}

// One launch per document, independent of animation and React remounts.
export function startLaunch() {
  if (launched) return
  launched = true
  awaitingLaunch = enabled('launch')
  if (awaitingLaunch) unlockSound()
}

function flushLaunch(ctx: AudioContext) {
  if (awaitingLaunch && ctx.state === 'running') {
    awaitingLaunch = false
    play('launch', ctx)
  }
}
export function unlockSound() {
  if (
    !settings.enabled ||
    !settings.volume ||
    typeof AudioContext === 'undefined'
  )
    return
  try {
    const ctx = setup()
    if (ctx.state === 'running') flushLaunch(ctx)
    else
      void ctx
        .resume()
        .then(() => flushLaunch(ctx))
        .catch(() => {})
  } catch {}
}
export function stopSound(cue: Cue) {
  pending.delete(cue)
  const active = playing.get(cue)
  if (!active || !context) return
  playing.delete(cue)
  active.gain.gain.setTargetAtTime(0, context.currentTime, 0.008)
  active.node.stop(context.currentTime + 0.045)
}
export function sound(cue: Cue) {
  if (!enabled(cue) || typeof AudioContext === 'undefined') return
  try {
    const ctx = setup()
    if (ctx.state !== 'running') {
      const start = performance.now()
      pending.set(cue, start)
      // Only short-lived interactions expire. Startup uses flushLaunch.
      void ctx
        .resume()
        .then(() => {
          if (pending.get(cue) !== start) return
          pending.delete(cue)
          if (ctx.state === 'running' && performance.now() - start < 180)
            play(cue, ctx)
        })
        .catch(() => {})
      return
    }
    play(cue, ctx)
  } catch {
    /* Sound is optional, including on devices without an audio output. */
  }
}

function play(cue: Cue, ctx: AudioContext) {
  if (!enabled(cue) || !master) return
  if (group(cue) === 'alerts') {
    if (ctx.currentTime - lastAlert < 0.75) return
    lastAlert = ctx.currentTime
  }
  let buffer = clips.get(cue)
  if (!buffer) {
    const samples = renderTone(cue)
    buffer = ctx.createBuffer(1, samples.length, sampleRate)
    buffer.copyToChannel(samples, 0)
    clips.set(cue, buffer)
  }
  stopSound(cue)
  const node = ctx.createBufferSource(),
    gain = ctx.createGain()
  node.buffer = buffer
  node.connect(gain).connect(master)
  node.onended = () => {
    if (playing.get(cue)?.node === node) playing.delete(cue)
    node.disconnect()
    gain.disconnect()
  }
  playing.set(cue, { node, gain })
  node.start()
}
