export function projectURL(text: string) {
  const repo = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/?$/i.exec(text)
  if (repo && repo.slice(1).every((v) => v !== '.' && v !== '..'))
    return (
      'https://vscode.dev/github/' +
      repo[1] +
      '/' +
      repo[2].replace(/\.git$/, '')
    )
  const path = text.replaceAll('\\', '/')
  if (!/^(?:[a-z]:\/|\/(?!\/))/i.test(path) || path.includes('\0')) return null
  return (
    'vscode://file/' +
    path
      .replace(/^\//, '')
      .split('/')
      .map((value, i) =>
        i === 0 && /^[a-z]:$/i.test(value) ? value : encodeURIComponent(value),
      )
      .join('/')
  )
}
export const editors = ['VS Code', 'Cursor', 'PyCharm', 'Windsurf'] as const
export function editorLink(path: string, editor: (typeof editors)[number]) {
  const url = projectURL(path)
  if (!url || editor === 'VS Code') return url
  if (!url.startsWith('vscode://file/')) return null
  if (editor === 'PyCharm') {
    const name = path.split(/[\\/]/).filter(Boolean).pop()
    return name
      ? 'jetbrains://pycharm/navigate/reference?project=' +
          encodeURIComponent(name) +
          '&path=.'
      : null
  }
  return url.replace(/^vscode:/, editor === 'Cursor' ? 'cursor:' : 'windsurf:')
}
export function spotifyURL(text: string) {
  const match =
    /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(album|playlist|track)\/([0-9a-zA-Z]{22})\/?(?:[?#].*)?$/.exec(
      text,
    )
  return match
    ? 'https://open.spotify.com/embed/' + match[1] + '/' + match[2]
    : null
}
export function toolURL(value: string) {
  try {
    const url = new URL(value)
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return null
    return url.href
  } catch {
    return null
  }
}
export function aiURL(text: string) {
  try {
    const url = new URL(text)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))
      return null
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !url.pathname.endsWith('/chat/completions')
    )
      return null
    return url.href
  } catch {
    return null
  }
}
