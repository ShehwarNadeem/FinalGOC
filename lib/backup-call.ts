import { api } from './social'
import { mediaPackets, VoiceKeys } from './media-packets'

type BackupOptions = {
  call: string
  keys: VoiceKeys
  answering: boolean
  mic: MediaStreamTrack
  local: HTMLVideoElement
  canvas: HTMLCanvasElement
  audio: HTMLAudioElement
  connected: () => void
  blocked: (value: boolean) => void
  video: (value: boolean) => void
  muted: (value: boolean) => void
  finish: (reason?: string) => void
  reconnect: () => void
}

export function backupCall(options: BackupOptions) {
  const crypto = mediaPackets(options.keys, options.answering)
  const ctx = new AudioContext({ latencyHint: 'interactive' })
  const speaker = ctx.createMediaStreamDestination()
  let capture: AudioWorkletNode | undefined,
    source: MediaStreamAudioSourceNode | undefined
  let socket: WebSocket | undefined,
    closed = false,
    ready = false,
    active = false,
    paired = false
  let mic = options.mic,
    next = 0,
    last = Date.now(),
    retry = 0,
    videoSize = 512,
    encoding = false,
    drawing = false
  let reconnectTimer: ReturnType<typeof setTimeout>
  const frame = document.createElement('canvas')
  const local = options.local

  function send(kind: number, data: Uint8Array) {
    if (
      !ready ||
      !socket ||
      socket.readyState !== WebSocket.OPEN ||
      socket.bufferedAmount > 32000
    )
      return
    for (const packet of crypto.pack(kind, data)) socket.send(packet)
  }
  function state() {
    send(0, Uint8Array.of(mic.enabled ? 1 : 0, local.srcObject ? 1 : 0))
  }
  function replaceMic(track: MediaStreamTrack) {
    mic = track
    source?.disconnect()
    if (!capture || closed) return
    source = ctx.createMediaStreamSource(new MediaStream([track]))
    source.connect(capture)
    state()
  }
  async function play() {
    await Promise.all([ctx.resume(), options.audio.play()])
    if (!closed) options.blocked(false)
  }
  function sound(data: Uint8Array) {
    if (data.length !== 640 || ctx.state !== 'running') return
    const buffer = ctx.createBuffer(1, 640, 16000)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < 640; i++) {
      const n = data[i]
      samples[i] = ((n > 127 ? -1 : 1) * (256 ** ((n & 127) / 127) - 1)) / 255
    }
    const now = ctx.currentTime
    if (next > now + 0.18) return
    if (next <= now) next = now + 0.055
    const node = ctx.createBufferSource()
    node.buffer = buffer
    node.connect(speaker)
    node.start(next)
    next += buffer.duration
  }
  async function show(data: Uint8Array) {
    if (drawing) return
    drawing = true
    try {
      const image = await createImageBitmap(
        new Blob([data], { type: 'image/jpeg' }),
      )
      if (!closed && image.width <= 720 && image.height <= 720) {
        const canvas = options.canvas
        if (canvas.width !== image.width || canvas.height !== image.height) {
          canvas.width = image.width
          canvas.height = image.height
        }
        canvas.getContext('2d')?.drawImage(image, 0, 0)
        options.video(true)
      }
      image.close()
    } catch {
    } finally {
      drawing = false
    }
  }
  function picture() {
    if (
      !paired ||
      encoding ||
      !local.srcObject ||
      local.readyState < 2 ||
      !local.videoWidth ||
      !socket ||
      socket.bufferedAmount > 1800
    )
      return
    const stream = local.srcObject
    const ratio = Math.min(
      1,
      videoSize / Math.max(local.videoWidth, local.videoHeight),
    )
    frame.width = Math.max(1, Math.round(local.videoWidth * ratio))
    frame.height = Math.max(1, Math.round(local.videoHeight * ratio))
    frame.getContext('2d')?.drawImage(local, 0, 0, frame.width, frame.height)
    encoding = true
    frame.toBlob(
      async (blob) => {
        try {
          if (!blob || closed || local.srcObject !== stream) return
          // Five frames can land in one second. Leave headroom for speech,
          // packet headers and network jitter under the 160 kB/s socket cap.
          if (blob.size > 22000) {
            videoSize = Math.max(160, Math.floor(videoSize * 0.75))
            return
          }
          if (blob.size < 11000) videoSize = Math.min(512, videoSize + 32)
          const bytes = new Uint8Array(await blob.arrayBuffer())
          if (!closed && local.srcObject === stream) send(2, bytes)
        } finally {
          encoding = false
        }
      },
      'image/jpeg',
      0.48,
    )
  }
  function receive(packet: ArrayBuffer) {
    const frame = crypto.open(new Uint8Array(packet))
    if (!frame || closed) return
    last = Date.now()
    if (frame.kind === 3) return options.finish()
    if (!paired) {
      paired = true
      retry = 0
      options.connected()
      if (!active) {
        active = true
        options.audio.srcObject = speaker.stream
        void play().catch(() => options.blocked(true))
        if (ctx.state !== 'running') options.blocked(true)
      }
      state()
    }
    if (frame.kind === 0) {
      options.muted(!frame.data[0])
      if (!frame.data[1]) options.video(false)
    }
    if (frame.kind === 1) sound(frame.data)
    if (frame.kind === 2) void show(frame.data)
  }
  function retryLater() {
    if (closed) return
    ready = paired = false
    if (++retry > 8)
      return options.finish(
        'Cannot reach the FuZion internet call service. Please retry.',
      )
    if (active) options.reconnect()
    reconnectTimer = setTimeout(connect, Math.min(2500, 450 * retry))
  }
  async function connect() {
    try {
      const { ticket } = await api<{ ticket: string }>('link', {
        call: options.call,
      })
      if (closed) return
      const ws = (socket = new WebSocket(
        'wss://' + location.host + '/api/call-link',
      ))
      const opening = setTimeout(() => {
        if (socket === ws && !ready) reconnect()
      }, 8000)
      ws.onopen = () => ws.send(options.call + '.' + ticket)
      ws.binaryType = 'arraybuffer'
      ws.onmessage = ({ data }) => {
        if (closed || socket !== ws) return
        if (data === 'ready') {
          clearTimeout(opening)
          ready = true
          state()
        } else if (data instanceof ArrayBuffer) receive(data)
      }
      ws.onclose = () => {
        clearTimeout(opening)
        if (socket === ws) retryLater()
      }
    } catch {
      retryLater()
    }
  }
  // A radio change can leave a socket apparently open on the old network.
  // Discard it without waiting for TCP to time out.
  function reconnect() {
    if (closed || !socket) return
    const old = socket
    socket = undefined
    old.close()
    retryLater()
  }
  const beat = setInterval(() => {
    const silent = Date.now() - last
    if (silent > 28000)
      return options.finish('The other device stopped responding.')
    if (paired && silent > 4800) return reconnect()
    state()
  }, 800)
  const camera = setInterval(picture, 240)
  async function start() {
    // Request a one-use seat while the browser loads the microphone processor.
    void connect()
    await ctx.audioWorklet.addModule('/fuzion-voice.js')
    if (closed) return
    capture = new AudioWorkletNode(ctx, 'fuzion-voice', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    })
    capture.port.onmessage = (e) => {
      if (paired && mic.enabled) send(1, e.data)
    }
    capture.connect(ctx.destination)
    replaceMic(mic)
  }
  void start().catch(() => {
    if (!closed)
      options.finish('This browser cannot start internet call audio.')
  })
  return {
    replaceMic,
    state,
    play,
    stop() {
      if (closed) return
      closed = true
      if (active) send(3, Uint8Array.of(1))
      clearTimeout(reconnectTimer)
      clearInterval(beat)
      clearInterval(camera)
      socket?.close()
      capture?.disconnect()
      source?.disconnect()
      speaker.stream.getTracks().forEach((t) => t.stop())
      void ctx.close().catch(() => {})
    },
  }
}
