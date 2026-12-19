'use client'
import { useEffect, useRef, useState } from 'react'
import {
  Settings2,
  Lock,
  Maximize,
  Wifi,
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
  Monitor,
  MonitorOff,
} from 'lucide-react'
import { Avatar } from './lobby'
import { deviceList, encrypt, decrypt } from '@/lib/private-chat'
import { api, Person } from '@/lib/social'
import { description, attachMedia } from '@/lib/rtc'
import { sound, stopSound } from '@/lib/sound'

export type Session = { peer: Person; video: boolean; incoming?: string }
const camera = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 24, max: 30 },
}
async function tune(
  tx: RTCRtpSender | undefined,
  height: number,
  fps: number,
  screen: boolean,
) {
  if (!tx) return
  try {
    const p = tx.getParameters()
    if (!p.encodings?.length) return
    p.encodings[0].maxBitrate = screen
      ? height === 1080
        ? 3700000
        : height === 720
          ? 1900000
          : 850000
      : 1450000
    p.encodings[0].maxFramerate = fps
    p.degradationPreference =
      screen && fps === 15 ? 'maintain-resolution' : 'maintain-framerate'
    await tx.setParameters(p)
  } catch {
    /* Browsers without sender controls still adapt congestion natively. */
  }
}
type Status = { sdp: string | null } | null

export function Call({
  me,
  session,
  finish,
}: {
  me: string
  session: Session
  finish: (reason?: string) => void
}) {
  const { peer, video, incoming } = session
  const remote = useRef<HTMLVideoElement>(null),
    audio = useRef<HTMLAudioElement>(null),
    local = useRef<HTMLVideoElement>(null)
  const mic = useRef<MediaStreamTrack>(),
    visual = useRef<MediaStreamTrack>(),
    sender = useRef<RTCRtpSender>()
  const [status, setStatus] = useState('Connecting…'),
    [muted, mute] = useState(false),
    [mode, setMode] = useState(video ? 'camera' : ''),
    [notice, setNotice] = useState(''),
    [remoteVideo, showVideo] = useState(false)
  const channel = useRef<RTCDataChannel>()
  const [prefs, configure] = useState(false)
  const [list, enumerate] = useState<MediaDeviceInfo[]>([])
  const [height, resolution] = useState(720),
    [fps, rate] = useState(30)
  const [input, chooseMic] = useState(''),
    [output, chooseOutput] = useState(''),
    [lens, chooseLens] = useState('')
  const [duration, count] = useState(0),
    [quality, measure] = useState(''),
    [safety, code] = useState('')
  const connection = useRef<RTCPeerConnection>()
  const [switching, switchDevice] = useState(false)
  const [remoteMuted, quiet] = useState(false)
  const [audioBlocked, block] = useState(false)
  useEffect(() => {
    if (status !== 'Connected') return
    const started = Date.now()
    const timer = setInterval(() => {
      count(Math.floor((Date.now() - started) / 1000))
    }, 1000)
    const stats = setInterval(async () => {
      try {
        const result = await connection.current?.getStats()
        result?.forEach((report) => {
          if (
            report.type === 'candidate-pair' &&
            report.state === 'succeeded' &&
            report.nominated &&
            report.currentRoundTripTime !== undefined
          )
            measure(Math.round(1000 * report.currentRoundTripTime) + ' ms RTT')
        })
      } catch {}
    }, 3000)
    return () => {
      clearInterval(timer)
      clearInterval(stats)
    }
  }, [status])
  useEffect(() => {
    const refresh = () => {
      void navigator.mediaDevices
        ?.enumerateDevices?.()
        .then(enumerate)
        .catch(() => {})
    }
    refresh()
    navigator.mediaDevices?.addEventListener?.('devicechange', refresh)
    return () =>
      navigator.mediaDevices?.removeEventListener?.('devicechange', refresh)
  }, [prefs, status])
  useEffect(() => {
    if (status !== 'Ringing…') return
    sound('dialing')
    const timer = setInterval(() => sound('dialing'), 3400)
    return () => {
      clearInterval(timer)
      stopSound('dialing')
    }
  }, [status])
  useEffect(() => {
    let gone = false,
      call = incoming,
      pc: RTCPeerConnection | undefined,
      timer: ReturnType<typeof setTimeout>,
      timeout: ReturnType<typeof setTimeout>
    const end = (reason?: string) => {
      if (!gone) finish(reason)
    }
    const stop = () => {
      if (gone) return
      gone = true
      clearTimeout(timer)
      clearTimeout(timeout)
      if (channel.current?.readyState === 'open') channel.current.send('bye')
      pc?.close()
      connection.current = undefined
      mic.current?.stop()
      visual.current?.stop()
      sender.current = undefined
      if (call && pc) void api('end', { call }).catch(() => {})
    }
    const fail = (e: unknown) =>
      end(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Allow microphone and camera access to call.'
          : e instanceof Error && e.message.startsWith('Your friend')
            ? e.message
            : 'Call failed. Check your devices and network.',
      )
    async function start() {
      void deviceList(me, peer, true).catch(() => {})
      const ice = api<RTCIceServer[]>('ice').catch(() => [
        { urls: 'stun:stun.l.google.com:19302' },
      ])
      const devices = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: video ? camera : false,
      })
      if (gone) {
        devices.getTracks().forEach((t) => t.stop())
        return
      }
      mic.current = devices.getAudioTracks()[0]
      visual.current = devices.getVideoTracks()[0]
      chooseMic(mic.current.getSettings().deviceId || '')
      if (visual.current) {
        chooseLens(visual.current.getSettings().deviceId || '')
        visual.current.contentHint = 'motion'
      }
      if (local.current) local.current.srcObject = devices
      const servers = await ice
      if (gone) return
      const conn = (pc = new RTCPeerConnection({ iceServers: servers }))
      connection.current = conn
      const dc = (channel.current = conn.createDataChannel('controls', {
        negotiated: true,
        id: 0,
      }))
      dc.onopen = () => {
        if (gone) return
        sound('connected')
        void tune(sender.current, 720, 24, false)
        const fingerprints = [
          conn.localDescription,
          conn.remoteDescription,
        ].map(
          (d) => d?.sdp.match(/a=fingerprint:sha-256 ([A-Fa-f0-9:]+)/i)?.[1],
        )
        if (fingerprints.every(Boolean))
          void crypto.subtle
            .digest(
              'SHA-256',
              new TextEncoder().encode(fingerprints.sort().join('|')),
            )
            .then((hash) =>
              code(
                Array.from(new Uint8Array(hash).slice(0, 12), (n) =>
                  n.toString(16).padStart(2, '0'),
                )
                  .join('')
                  .match(/.{4}/g)!
                  .join(' '),
              ),
            )
        dc.send(visual.current ? 'video' : 'audio')
        setStatus('Connected')
        clearTimeout(timeout)
        if (call) void api('end', { call }).catch(() => {})
      }
      dc.onmessage = (e) => {
        if (e.data === 'bye') end()
        else if (e.data === 'muted' || e.data === 'unmuted')
          quiet(e.data === 'muted')
        else showVideo(e.data === 'video')
      }
      dc.onclose = () => end()
      conn.onconnectionstatechange = () => {
        if (conn.connectionState === 'failed')
          end('Connection failed. This network may need a TURN relay.')
        if (conn.connectionState === 'disconnected') setStatus('Reconnecting…')
        if (conn.connectionState === 'connected') setStatus('Connected')
      }
      conn.ontrack = ({ track, receiver }) => {
        // A small target is a hint. The browser retains its own safety minimum.
        try {
          if ('jitterBufferTarget' in receiver)
            (
              receiver as RTCRtpReceiver & { jitterBufferTarget: number }
            ).jitterBufferTarget = track.kind === 'audio' ? 20 : 40
        } catch {}
        // Play voice independently so it never waits for a camera keyframe.
        if (track.kind === 'audio' && audio.current) {
          audio.current.srcObject = new MediaStream([track])
          audio.current
            .play()
            .then(() => block(false))
            .catch(() => block(true))
        } else if (track.kind === 'video' && remote.current) {
          remote.current.srcObject = new MediaStream([track])
        }
      }
      timeout = setTimeout(() => end('Call timed out.'), 55000)
      if (incoming) {
        const offer = await api<Status>('status', { call })
        if (!offer?.sdp || gone) return end('Call expired.')
        await conn.setRemoteDescription({
          type: 'offer',
          sdp: await decrypt(me, peer, peer.id, 'call-offer', offer.sdp),
        })
        sender.current = await attachMedia(conn, mic.current, visual.current)
        const sdp = await encrypt(
          me,
          peer,
          'call-answer:' + incoming,
          await description(conn, true),
          true,
        )
        if (!gone) await api('answer', { call, sdp })
      } else {
        sender.current = await attachMedia(conn, mic.current, visual.current)
        const sdp = await encrypt(
          me,
          peer,
          'call-offer',
          await description(conn, false),
          true,
        )
        if (gone) return
        call = (
          await api<{ id: string }>('dial', { peer: peer.id, sdp, video })
        ).id
        if (gone) {
          await api('end', { call })
          return
        }
        setStatus('Ringing…')
        const poll = async () => {
          const answer = await api<Status>('status', { call })
          if (gone) return
          if (!answer) return end('Call declined or expired.')
          if (answer.sdp) {
            setStatus('Connecting…')
            await conn.setRemoteDescription({
              type: 'answer',
              sdp: await decrypt(
                me,
                peer,
                peer.id,
                'call-answer:' + call,
                answer.sdp,
              ),
            })
          } else timer = setTimeout(() => poll().catch(fail), 420)
        }
        await poll()
      }
    }
    void start().catch(fail)
    window.addEventListener('pagehide', stop)
    return () => {
      window.removeEventListener('pagehide', stop)
      stop()
    }
  }, [finish, incoming, peer, video, me])
  function display(h: number, f: number) {
    return {
      width: { ideal: Math.round((h * 16) / 9), max: Math.round((h * 16) / 9) },
      height: { ideal: h, max: h },
      frameRate: { ideal: f, max: f },
    }
  }
  async function screenQuality(h: number, f: number) {
    if (mode === 'screen' && visual.current) {
      try {
        await visual.current.applyConstraints(display(h, f))
        await tune(sender.current, h, f, true)
      } catch {
        setNotice(
          'Your browser cannot change this capture. Restart sharing to retry.',
        )
        return
      }
    }
    resolution(h)
    rate(f)
  }
  async function audioDevice(id: string, speaker = false) {
    if (switching) return
    switchDevice(true)
    let track: MediaStreamTrack | undefined
    try {
      if (speaker) {
        const el = audio.current as HTMLAudioElement & {
          setSinkId(id: string): Promise<void>
        }
        await el.setSinkId(id)
        chooseOutput(id)
      } else {
        const tx = connection.current
          ?.getSenders()
          .find((s) => s.track?.kind === 'audio')
        if (!tx) throw Error()
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: { exact: id },
            noiseSuppression: true,
            echoCancellation: true,
            autoGainControl: true,
          },
        })
        track = stream.getAudioTracks()[0]
        track.enabled = !muted
        if (!connection.current) throw Error()
        await tx.replaceTrack(track)
        mic.current?.stop()
        mic.current = track
        chooseMic(id)
      }
      setNotice('')
    } catch {
      track?.stop()
      setNotice('Cannot switch audio device. Check permissions.')
    } finally {
      switchDevice(false)
    }
  }
  async function change(kind: string, device?: string) {
    const tx = sender.current
    if (!tx || switching) return
    switchDevice(true)
    let next: MediaStreamTrack | undefined
    try {
      if (kind && (mode !== kind || device)) {
        const stream =
          kind === 'camera'
            ? await navigator.mediaDevices.getUserMedia({
                video: {
                  ...camera,
                  ...(device || lens
                    ? { deviceId: { exact: device || lens } }
                    : {}),
                },
              })
            : await navigator.mediaDevices.getDisplayMedia({
                video: display(height, fps),
                audio: false,
              })
        next = stream.getVideoTracks()[0]
        if (next) next.contentHint = kind === 'camera' ? 'motion' : 'detail'
      }
      if (sender.current !== tx) {
        next?.stop()
        return
      }
      await tx.replaceTrack(next || null)
      visual.current?.stop()
      visual.current = next
      if (next && kind === 'camera')
        chooseLens(next.getSettings().deviceId || '')
      if (next)
        void tune(
          tx,
          kind === 'screen' ? height : 720,
          kind === 'screen' ? fps : 24,
          kind === 'screen',
        )
      if (next)
        next.onended = () => {
          if (visual.current === next) void change('')
        }
      if (local.current)
        local.current.srcObject = next ? new MediaStream([next]) : null
      setMode(next ? kind : '')
      sound(next ? 'on' : 'off')
      setNotice('')
      if (channel.current?.readyState === 'open')
        channel.current.send(next ? 'video' : 'audio')
    } catch {
      next?.stop()
      setNotice('Sharing unavailable or permission denied.')
    } finally {
      switchDevice(false)
    }
  }
  return (
    <div className="call liveCall">
      <audio ref={audio} autoPlay />
      <video
        ref={remote}
        muted
        autoPlay
        playsInline
        className={remoteVideo ? '' : 'audioOnly'}
      />
      <div className="calltitle">
        <strong>{peer.name}</strong> · {status}
        <small>
          <Lock />
          Encrypted · {Math.floor(duration / 60)}:
          {String(duration % 60).padStart(2, '0')}{' '}
          {quality && (
            <>
              <Wifi />
              {quality}
            </>
          )}
        </small>
        {notice && <p>{notice}</p>}
      </div>
      <video
        ref={local}
        hidden={!mode}
        autoPlay
        muted
        playsInline
        className="self"
      />
      {!remoteVideo && (
        <div className="speakerCard">
          <Avatar p={peer} />
          <h2>{peer.name}</h2>
          <span>
            {remoteMuted
              ? 'Microphone muted'
              : status === 'Connected'
                ? 'Voice call'
                : status}
          </span>
        </div>
      )}
      {prefs && (
        <section className="deviceSheet">
          <h3>Call settings</h3>
          {(['audioinput', 'audiooutput', 'videoinput'] as const).map(
            (k, i) => {
              const label = ['Microphone', 'Speakers', 'Camera'][i]
              const values = list.filter((d) => d.kind === k && d.deviceId)
              if (
                k === 'audiooutput' &&
                (!audio.current || !('setSinkId' in audio.current))
              )
                return (
                  <small key={k}>
                    Choose speakers in your system settings on this browser.
                  </small>
                )
              return (
                <label key={k}>
                  {label}
                  <select
                    disabled={
                      switching || !values.length || status !== 'Connected'
                    }
                    value={[input, output, lens][i]}
                    onChange={(e) => {
                      const v = e.target.value
                      if (i === 2) {
                        if (mode === 'camera') void change('camera', v)
                        else chooseLens(v)
                      } else void audioDevice(v, i === 1)
                    }}
                  >
                    <option value="" disabled={i !== 1}>
                      System default
                    </option>
                    {values.map((d, j) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || label + ' ' + (j + 1)}
                      </option>
                    ))}
                  </select>
                </label>
              )
            },
          )}
          <label>
            Screen sharing resolution
            <select
              value={height}
              onChange={(e) => void screenQuality(Number(e.target.value), fps)}
            >
              {[480, 720, 1080].map((n) => (
                <option key={n} value={n}>
                  {n}p
                </option>
              ))}
            </select>
          </label>
          <label>
            Screen frame rate
            <select
              value={fps}
              onChange={(e) =>
                void screenQuality(height, Number(e.target.value))
              }
            >
              <option value="15">15 fps · Text</option>
              <option value="30">30 fps · Motion</option>
            </select>
          </label>
          {safety && (
            <small>
              Compare this code with your friend to verify this call.
              <code>{safety}</code>
            </small>
          )}
          <button onClick={() => configure(false)}>Done</button>
        </section>
      )}
      <div className="tools">
        <button
          aria-label="Call settings"
          aria-pressed={prefs}
          onClick={() => configure(!prefs)}
        >
          <Settings2 />
        </button>
        {remoteVideo && (
          <button
            aria-label="Expand video"
            onClick={() =>
              void remote.current
                ?.requestFullscreen?.()
                .catch(() => setNotice('Fullscreen unavailable.'))
            }
          >
            <Maximize />
          </button>
        )}
        {audioBlocked && (
          <button
            onClick={() => audio.current?.play().then(() => block(false))}
          >
            Play audio
          </button>
        )}
        <button
          aria-label={muted ? 'Unmute' : 'Mute'}
          disabled={switching || status !== 'Connected'}
          onClick={() => {
            if (mic.current) mic.current.enabled = muted
            if (channel.current?.readyState === 'open')
              channel.current.send(muted ? 'unmuted' : 'muted')
            mute(!muted)
            sound(muted ? 'on' : 'off')
          }}
        >
          {muted ? <MicOff /> : <Mic />}
        </button>
        <button
          disabled={switching || status !== 'Connected'}
          aria-label="Toggle camera"
          onClick={() => change('camera')}
        >
          {mode === 'camera' ? <VideoOff /> : <Video />}
        </button>
        <button
          disabled={
            switching ||
            status !== 'Connected' ||
            typeof navigator.mediaDevices?.getDisplayMedia !== 'function'
          }
          aria-label="Toggle screen sharing"
          onClick={() => change('screen')}
        >
          {mode === 'screen' ? <MonitorOff /> : <Monitor />}
        </button>
        <button className="hang" aria-label="Hang up" onClick={() => finish()}>
          <PhoneOff />
        </button>
      </div>
    </div>
  )
}
