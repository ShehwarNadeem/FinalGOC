export type Session = {
  access: string
  refresh: string
  expires: number
  client: string
}
export const callback = () => location.origin + '/spotify/callback'
function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...Array.from(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}
export async function authorize(client: string, storage: string) {
  const verifier = encode(crypto.getRandomValues(new Uint8Array(48)))
  const state = crypto.randomUUID()
  const challenge = encode(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
    ),
  )
  sessionStorage.setItem(
    'spotify-pkce',
    JSON.stringify({
      verifier,
      state,
      client,
      storage,
      expires: Date.now() + 600000,
    }),
  )
  location.assign(
    'https://accounts.spotify.com/authorize?' +
      new URLSearchParams({
        client_id: client,
        response_type: 'code',
        redirect_uri: callback(),
        scope:
          'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state',
        state,
        code_challenge_method: 'S256',
        code_challenge: challenge,
        show_dialog: 'true',
      }),
  )
}
export async function exchange(
  client: string,
  params: Record<string, string>,
): Promise<Session> {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: client, ...params }),
  })
  if (!response.ok)
    throw Error('Spotify authorization expired. Please reconnect.')
  const data = await response.json()
  if (!data.access_token || !data.expires_in)
    throw Error('Invalid Spotify response.')
  return {
    client,
    access: data.access_token,
    refresh: data.refresh_token || params.refresh_token,
    expires: Date.now() + data.expires_in * 1000,
  }
}
export async function complete() {
  const args = new URLSearchParams(location.search)
  const pending = JSON.parse(sessionStorage.getItem('spotify-pkce') || 'null')
  sessionStorage.removeItem('spotify-pkce')
  if (
    !pending ||
    pending.state !== args.get('state') ||
    pending.expires < Date.now()
  )
    throw Error('Expired connection. Return to FuZion and try again.')
  const code = args.get('code')
  if (!code) throw Error('Spotify connection cancelled.')
  const session = await exchange(pending.client, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: callback(),
    code_verifier: pending.verifier,
  })
  sessionStorage.setItem(pending.storage + 'spotify', JSON.stringify(session))
  sessionStorage.setItem('spotify-returning', 'yes')
  location.replace('/?spotify=return')
}
type Track = { id: string; name: string; artists: { name: string }[] }
export type Playback = {
  paused: boolean
  track_window: { current_track: Track }
}
export type Player = {
  addListener(event: 'ready', cb: (value: { device_id: string }) => void): void
  addListener(
    event: 'player_state_changed',
    cb: (value: Playback | null) => void,
  ): void
  addListener(event: string, cb: () => void): void
  connect(): Promise<boolean>
  disconnect(): void
  activateElement(): Promise<void>
}
type SDK = {
  Player: new (args: {
    name: string
    getOAuthToken: (cb: (token: string) => void) => void
  }) => Player
}
let loading: Promise<SDK> | undefined
export function sdk() {
  const host = window as Window & {
    Spotify?: SDK
    onSpotifyWebPlaybackSDKReady?: () => void
  }
  if (host.Spotify) return Promise.resolve(host.Spotify)
  return (loading ??= new Promise<SDK>((resolve, reject) => {
    const script = document.createElement('script')
    host.onSpotifyWebPlaybackSDKReady = () => {
      if (host.Spotify) resolve(host.Spotify)
    }
    script.onerror = () => {
      loading = undefined
      reject(Error('Spotify player could not load.'))
    }
    script.src = 'https://sdk.scdn.co/spotify-player.js'
    document.head.appendChild(script)
  }))
}
