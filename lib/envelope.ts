import nacl from 'tweetnacl'
type Pair = ReturnType<typeof nacl.box.keyPair>
type Bundle = { s: string; n: string; c: string; k: Record<string, string> }
export const encode = (bytes: Uint8Array) => {
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192)
    text += String.fromCharCode(...Array.from(bytes.subarray(i, i + 8192)))
  return btoa(text)
}
export const decode = (text: string) =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
export const bytes = (s: string) => new TextEncoder().encode(s)
const string = (b: Uint8Array) => new TextDecoder().decode(b)
// Reuse the per-device shared key for history batches, only in memory.
const shared = new WeakMap<Pair, Map<string, Uint8Array>>()
function sharedKey(pair: Pair, key: string) {
  let keys = shared.get(pair)
  if (!keys) {
    keys = new Map()
    shared.set(pair, keys)
  }
  const cached = keys.get(key)
  if (cached) return cached
  const value = nacl.box.before(decode(key), pair.secretKey)
  if (keys.size >= 256) keys.clear()
  keys.set(key, value)
  return value
}
export function seal(pair: Pair, keys: string[], payload: unknown) {
  const secret = nacl.randomBytes(32),
    nonce = nacl.randomBytes(24)
  const cipher = nacl.secretbox(bytes(JSON.stringify(payload)), nonce, secret)
  const digest = nacl.hash(cipher)
  const material = new Uint8Array([
    ...Array.from(secret),
    ...Array.from(digest),
  ])
  const k: Record<string, string> = {}
  for (const key of keys)
    k[key] = encode(nacl.box.after(material, nonce, sharedKey(pair, key)))
  return (
    'fz1:' +
    JSON.stringify({
      s: encode(pair.publicKey),
      n: encode(nonce),
      c: encode(cipher),
      k,
    })
  )
}
export function unseal(pair: Pair, value: string) {
  if (!value.startsWith('fz1:')) throw Error('Unencrypted payload.')
  const box: Bundle = JSON.parse(value.slice(4))
  const recipient = box.k[encode(pair.publicKey)]
  if (!recipient) throw Error('Not addressed to this device.')
  const nonce = decode(box.n),
    cipher = decode(box.c)
  const material = nacl.box.open.after(
    decode(recipient),
    nonce,
    sharedKey(pair, box.s),
  )
  if (!material || !nacl.verify(material.subarray(32), nacl.hash(cipher)))
    throw Error('Invalid message.')
  const clear = nacl.secretbox.open(cipher, nonce, material.subarray(0, 32))
  if (!clear) throw Error('Invalid message.')
  return JSON.parse(string(clear))
}
