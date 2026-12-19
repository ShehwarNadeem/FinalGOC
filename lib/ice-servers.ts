// Server-only. Only browser ICE settings are returned, never the Metered API key.
const stun: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
]
export function turnServers(input: unknown): RTCIceServer[] {
  if (!Array.isArray(input)) return []
  const result: RTCIceServer[] = []
  for (const entry of input) {
    if (
      !entry ||
      typeof entry.username !== 'string' ||
      !entry.username ||
      typeof entry.credential !== 'string' ||
      !entry.credential
    )
      continue
    for (const uri of Array.isArray(entry.urls) ? entry.urls : [entry.urls]) {
      if (
        typeof uri !== 'string' ||
        !/^turns?:(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::\d{1,5})?(?:\?transport=(?:udp|tcp))?$/i.test(
          uri,
        )
      )
        continue
      result.push({
        urls: uri,
        username: entry.username,
        credential: entry.credential,
      })
    }
  }
  return result.slice(0, 12)
}

export async function iceServers(
  env: Record<string, string | undefined> = process.env,
  request = fetch,
) {
  const fallback = turnServers([
    {
      urls: env.TURN_URL?.split(/[\s,]+/),
      username: env.TURN_USERNAME,
      credential: env.TURN_CREDENTIAL,
    },
  ])
  const host = env.METERED_TURN_HOST?.trim()
    .toLowerCase()
    .replace(/^https:\/\//, '')
    .replace(/\/$/, '')
  const key = env.METERED_TURN_API_KEY?.trim()
  if (host && /^[a-z0-9][a-z0-9-]{0,62}\.metered\.live$/.test(host) && key) {
    const url = new URL('https://' + host + '/api/v1/turn/credentials')
    url.searchParams.set('apiKey', key)
    try {
      const response = await request(url, {
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(4000),
      })
      const routes = response.ok ? turnServers(await response.json()) : []
      if (routes.length) return [...stun, ...routes]
      console.warn('Metered did not return usable TURN routes', response.status)
    } catch {
      console.warn('Metered unavailable. Using backup ICE configuration.')
    }
  }
  return [...stun, ...fallback]
}
