import nacl from 'tweetnacl'

export type VoiceKeys = [string, string]
export function newVoiceKeys(): VoiceKeys {
  const key = () =>
    btoa(String.fromCharCode(...Array.from(nacl.randomBytes(32))))
  return [key(), key()]
}

export function mediaPackets(keys: VoiceKeys, answering: boolean) {
  const [outbound, inbound] = (answering ? [keys[1], keys[0]] : keys).map((s) =>
    Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
  )
  if (outbound.length !== 32 || inbound.length !== 32 || keys[0] === keys[1])
    throw Error('Invalid media keys')
  let sent = 0,
    received = 0
  let partial: Uint8Array[] = []
  const size = 5200
  function pack(kind: number, payload: Uint8Array) {
    const count = Math.ceil(payload.length / size)
    const result: Uint8Array[] = []
    if (count > 8) return result
    for (let i = 0; i < count; i++) {
      const chunk = payload.subarray(i * size, (i + 1) * size)
      const clear = new Uint8Array(chunk.length + 7)
      new DataView(clear.buffer).setUint32(0, ++sent)
      clear.set([kind, i, count], 4)
      clear.set(chunk, 7)
      const nonce = nacl.randomBytes(24)
      const frame = new Uint8Array(clear.length + 40)
      frame.set(nonce)
      frame.set(nacl.secretbox(clear, nonce, outbound), 24)
      result.push(frame)
    }
    return result
  }
  function open(frame: Uint8Array) {
    if (frame.length < 48 || frame.length > size + 47) return
    const clear = nacl.secretbox.open(
      frame.subarray(24),
      frame.subarray(0, 24),
      inbound,
    )
    if (!clear) return
    const seq = new DataView(clear.buffer, clear.byteOffset).getUint32(0)
    const kind = clear[4],
      index = clear[5],
      total = clear[6]
    if (seq <= received || index >= total || total > 8) return
    if (index === 0 || seq !== received + 1) partial = []
    received = seq
    if (index !== partial.length) return
    partial.push(clear.subarray(7))
    if (partial.length !== total) return
    const data = new Uint8Array(partial.reduce((n, row) => n + row.length, 0))
    let offset = 0
    for (const row of partial) {
      data.set(row, offset)
      offset += row.length
    }
    partial = []
    return { kind, data }
  }
  return { pack, open }
}
