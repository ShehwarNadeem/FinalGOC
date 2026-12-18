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

// Send a single description with ICE candidates. Media flows directly between peers.
export async function description(pc: RTCPeerConnection, answer: boolean) {
  await pc.setLocalDescription(
    answer ? await pc.createAnswer() : await pc.createOffer(),
  )
  if (pc.iceGatheringState !== 'complete')
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(limit)
        pc.onicegatheringstatechange = null
        resolve()
      }
      const limit = setTimeout(done, 3200)
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') done()
      }
    })
  return pc.localDescription?.sdp
}
