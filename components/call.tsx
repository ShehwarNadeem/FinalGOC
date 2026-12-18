'use client'
import { useEffect, useRef, useState } from 'react'
import {
  Mic,
  MicOff,
  PhoneOff,
  Video,
  VideoOff,
  Monitor,
  MonitorOff,
} from 'lucide-react'
import { api, Person } from '@/lib/social'
import { description, attachMedia } from '@/lib/rtc'
import { sound, stopSound } from '@/lib/sound'

export type Session = { peer: Person; video: boolean; incoming?: string }
const camera = {
  width: { ideal: 1280 },
  height: { ideal: 720 },
  frameRate: { ideal: 24, max: 30 },
}
type Status = { sdp: string | null } | null

export function Call({
  session,
  finish,
}: {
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
  const [audioBlocked, block] = useState(false)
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
      mic.current?.stop()
      visual.current?.stop()
      sender.current = undefined
      if (call) void api('end', { call }).catch(() => {})
    }
    const fail = (e: unknown) =>
      end(
        e instanceof DOMException && e.name === 'NotAllowedError'
          ? 'Allow microphone and camera access to call.'
          : 'Call failed. Check your devices and network.',
      )
    async function start() {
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
      if (local.current) local.current.srcObject = devices
      const servers = await api<RTCIceServer[]>('ice')
      if (gone) return
      const conn = (pc = new RTCPeerConnection({ iceServers: servers }))
      const dc = (channel.current = conn.createDataChannel('controls', {
        negotiated: true,
        id: 0,
      }))
      dc.onopen = () => {
        if (gone) return
        sound('connected')
        dc.send(visual.current ? 'video' : 'audio')
        setStatus('Connected')
        clearTimeout(timeout)
        if (call) void api('end', { call }).catch(() => {})
      }
      dc.onmessage = (e) => {
        if (e.data === 'bye') end()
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
        await conn.setRemoteDescription({ type: 'offer', sdp: offer.sdp })
        sender.current = await attachMedia(conn, mic.current, visual.current)
        const sdp = await description(conn, true)
        if (!gone) await api('answer', { call, sdp })
      } else {
        sender.current = await attachMedia(conn, mic.current, visual.current)
        const sdp = await description(conn, false)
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
            await conn.setRemoteDescription({ type: 'answer', sdp: answer.sdp })
          } else timer = setTimeout(() => poll().catch(fail), 850)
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
  }, [finish, incoming, peer.id, video])
  async function change(kind: string) {
    const tx = sender.current
    if (!tx) return
    let next: MediaStreamTrack | undefined
    try {
      if (kind && mode !== kind) {
        const stream =
          kind === 'camera'
            ? await navigator.mediaDevices.getUserMedia({ video: camera })
            : await navigator.mediaDevices.getDisplayMedia({
                video: { frameRate: { ideal: 15, max: 30 } },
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
    }
  }
  return (
    <div className="call">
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
      <div className="tools">
        {audioBlocked && (
          <button
            onClick={() => audio.current?.play().then(() => block(false))}
          >
            Play audio
          </button>
        )}
        <button
          aria-label={muted ? 'Unmute' : 'Mute'}
          disabled={status !== 'Connected'}
          onClick={() => {
            if (mic.current) mic.current.enabled = muted
            mute(!muted)
            sound(muted ? 'on' : 'off')
          }}
        >
          {muted ? <MicOff /> : <Mic />}
        </button>
        <button
          disabled={status !== 'Connected'}
          aria-label="Toggle camera"
          onClick={() => change('camera')}
        >
          {mode === 'camera' ? <VideoOff /> : <Video />}
        </button>
        <button
          disabled={status !== 'Connected'}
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
