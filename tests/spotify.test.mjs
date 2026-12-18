import test from 'node:test'
import assert from 'node:assert/strict'
import { authorize, complete, exchange } from '../lib/spotify.ts'
import { editorLink } from '../lib/connectors.ts'

test('folder dispatch is editor-specific', () => {
  const folder = 'C:/Dev/Test Project'
  for (const [editor, scheme] of [
    ['VS Code', 'vscode'],
    ['Windsurf', 'windsurf'],
    ['Cursor', 'cursor'],
  ])
    assert.equal(
      editorLink(folder, editor),
      scheme + '://file/C:/Dev/Test%20Project',
    )
  assert.equal(
    editorLink(folder, 'PyCharm'),
    'jetbrains://pycharm/navigate/reference?project=Test%20Project&path=.',
  )
  assert.equal(editorLink('https://github.com/team/repo', 'Cursor'), null)
})

test('Spotify PKCE checks state, exchanges the verifier once and refreshes without a secret', async (t) => {
  const store = new Map()
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
    delete globalThis.location
    delete globalThis.sessionStorage
  })
  let url
  globalThis.location = {
    origin: 'https://example.org',
    assign: (v) => (url = new URL(v)),
    replace: (v) => (url = v),
  }
  globalThis.sessionStorage = {
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
    getItem: (k) => store.get(k),
  }
  let calls = 0
  globalThis.fetch = async (endpoint, { body }) => {
    calls++
    assert.equal(endpoint, 'https://accounts.spotify.com/api/token')
    assert.equal(body.has('client_secret'), false)
    if (calls === 1) {
      const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(body.get('code_verifier')),
      )
      assert.equal(
        Buffer.from(digest).toString('base64url'),
        url.searchParams.get('code_challenge'),
      )
    } else assert.equal(body.get('refresh_token'), 'r')
    return Response.json({
      access_token: 'token',
      refresh_token: calls === 1 ? 'r' : undefined,
      expires_in: 3600,
    })
  }
  await authorize('client', 'user-')
  location.search = '?code=test&state=invalid'
  await assert.rejects(complete, /Expired/)
  assert.equal(calls, 0)
  await authorize('client', 'user-')
  assert.equal(
    url.searchParams.get('redirect_uri'),
    'https://example.org/spotify/callback',
  )
  location.search = '?code=test&state=' + url.searchParams.get('state')
  await complete()
  await assert.rejects(complete, /Expired/)
  assert.equal(JSON.parse(store.get('user-spotify')).refresh, 'r')
  assert.equal(
    (
      await exchange('client', {
        grant_type: 'refresh_token',
        refresh_token: 'r',
      })
    ).refresh,
    'r',
  )
})
