// Allow signalling to proceed over HTTPS even if the browser never finishes
// preparing WebRTC. An empty description is encrypted like a normal offer.
export async function directDescription(
  prepare: () => Promise<string>,
  discard: () => void,
  deadline = 2400,
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const limit = new Promise<string>((resolve) => {
      timer = setTimeout(() => resolve(''), deadline)
    })
    const result = await Promise.race([prepare(), limit])
    if (result) return result
  } catch {
    // WebRTC may be disabled or incompatible with the remote device.
  } finally {
    clearTimeout(timer)
  }
  discard()
  return ''
}

// The answering peer must reuse the offered transceivers to avoid one-way media.
export async function attachMedia(
  pc: RTCPeerConnection,
  mic: MediaStreamTrack,
  video?: MediaStreamTrack,
) {
  if (pc.remoteDescription) {
    const tracks = pc.getTransceivers()
    const audio = tracks.find((t) => t.receiver.track.kind === 'audio')
    const visual = tracks.find((t) => t.receiver.track.kind === 'video')
    if (!audio || !visual) throw Error('Incomplete call offer')
    audio.direction = 'sendrecv'
    visual.direction = 'sendrecv'
    await audio.sender.replaceTrack(mic)
    if (video) await visual.sender.replaceTrack(video)
    return visual.sender
  }
  pc.addTransceiver(mic, { direction: 'sendrecv' })
  return pc.addTransceiver(video || 'video', { direction: 'sendrecv' }).sender
}

// Send an early SDP and keep discovery running. Both sides publish cumulative
// batches so that missing one status response cannot lose a route.
export async function description(pc: RTCPeerConnection, answer: boolean) {
  await pc.setLocalDescription(
    answer ? await pc.createAnswer() : await pc.createOffer(),
  )
  if (pc.iceGatheringState !== 'complete') {
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer)
        pc.removeEventListener('icegatheringstatechange', changed)
        resolve()
      }
      const changed = () => {
        if (pc.iceGatheringState === 'complete') done()
      }
      const timer = setTimeout(done, 100)
      pc.addEventListener('icegatheringstatechange', changed)
      changed()
    })
  }
  const sdp = pc.localDescription?.sdp
  if (!sdp) throw Error('Missing session description')
  return sdp
}

export function candidateExchange(
  pc: RTCPeerConnection,
  send: (rows: RTCIceCandidateInit[]) => Promise<void>,
) {
  const gathered: RTCIceCandidateInit[] = []
  const received = new Set<string>()
  let sent = 0,
    started = false,
    stopped = false,
    writing = false,
    failures = 0
  let timer: ReturnType<typeof setTimeout>
  function schedule() {
    if (
      stopped ||
      !started ||
      writing ||
      sent === gathered.length ||
      failures >= 4
    )
      return
    clearTimeout(timer)
    timer = setTimeout(flush, failures ? 400 * failures : 100)
  }
  async function flush() {
    if (stopped) return
    writing = true
    const batch = gathered.slice()
    try {
      await send(batch)
      sent = batch.length
      failures = 0
    } catch {
      failures++
    } finally {
      writing = false
      schedule()
    }
  }
  function gather({ candidate }: RTCPeerConnectionIceEvent) {
    if (!candidate?.candidate || gathered.length >= 128) return
    gathered.push(candidate.toJSON())
    schedule()
  }
  pc.addEventListener('icecandidate', gather)
  return {
    start(initial: string) {
      // Records captured while signalling was in flight may already be in SDP.
      for (let i = gathered.length - 1; i >= 0; i--)
        if (initial.includes(gathered[i].candidate!)) gathered.splice(i, 1)
      started = true
      schedule()
    },
    async apply(rows: RTCIceCandidateInit[]) {
      if (!Array.isArray(rows) || !pc.remoteDescription) return
      for (const row of rows.slice(0, 128)) {
        if (stopped) return
        if (
          !row ||
          typeof row.candidate !== 'string' ||
          !row.candidate.startsWith('candidate:')
        )
          continue
        const id = JSON.stringify([
          row.sdpMid,
          row.sdpMLineIndex,
          row.candidate,
        ])
        if (received.has(id)) continue
        try {
          await pc.addIceCandidate(row)
          received.add(id)
        } catch {
          // An unsupported network interface should not prevent trying the rest.
        }
      }
    },
    stop() {
      stopped = true
      clearTimeout(timer)
      pc.removeEventListener('icecandidate', gather)
    },
  }
}
