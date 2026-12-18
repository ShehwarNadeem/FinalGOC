import test from 'node:test'
import assert from 'node:assert/strict'
import { projectURL, spotifyURL, aiURL, toolURL } from '../lib/connectors.ts'

test('projects launch only in VS Code or its GitHub editor', () => {
  assert.equal(
    projectURL('C:\\Games\\My project #2'),
    'vscode://file/C:/Games/My%20project%20%232',
  )
  assert.equal(projectURL('/Users/Dev/app'), 'vscode://file/Users/Dev/app')
  assert.equal(
    projectURL('https://github.com/team/project.git'),
    'https://vscode.dev/github/team/project',
  )
  assert.equal(projectURL('https://github.com.example.org/team/repo'), null)
  assert.equal(projectURL('javascript:alert(1)'), null)
})
test('Spotify embeds only canonical media URLs', () => {
  const path = 'album/1234567890123456789012'
  assert.equal(
    spotifyURL('https://open.spotify.com/' + path + '?si=abc'),
    'https://open.spotify.com/embed/' + path,
  )
  assert.equal(spotifyURL('https://example.com/' + path), null)
})
test('AI accepts HTTPS or loopback chat endpoints', () => {
  const path = '/v1/chat/completions'
  for (const host of [
    'https://example.org',
    'http://localhost:11434',
    'http://127.0.0.1:1234',
  ]) {
    assert.equal(aiURL(host + path), host + path)
  }
  for (const host of [
    'http://example.org',
    'http://localhost.example.org',
    'https://name:token@example.org',
    'file://localhost',
  ]) {
    assert.equal(aiURL(host + path), null)
  }
  assert.equal(aiURL('https://example.org' + path + '?key=x'), null)
})
test('tool shortcuts exclude credentials and query strings', () => {
  assert.equal(toolURL('https://example.org/docs'), 'https://example.org/docs')
  assert.equal(toolURL('https://example.org/docs?token=x'), null)
  assert.equal(toolURL('javascript:alert(1)'), null)
})
