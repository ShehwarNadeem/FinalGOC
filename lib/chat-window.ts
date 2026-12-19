import type { ChatMessage } from './social'

// Return recent history first, in chronological order within each render.
export function newestBatches(rows: ChatMessage[]) {
  const batches: ChatMessage[][] = []
  for (let end = rows.length; end > 0; end -= 10)
    batches.push(rows.slice(Math.max(0, end - 10), end))
  return batches
}

type WindowState = {
  rows: ChatMessage[]
  cursor?: number
  checked: number
}

// Cache wire rows only, never the decrypted results. A stream event can race
// history or arrive out of order, so only a database page may advance cursor.
export class ChatWindows {
  private windows = new Map<string, WindowState>()

  read(key: string) {
    return this.windows.get(key)
  }

  remember(key: string, rows: ChatMessage[], page = false) {
    const state = this.read(key) ?? { rows: [], checked: 0 }
    const recent = new Map(state.rows.map((m) => [m.id, m]))
    for (const row of rows)
      if (recent.get(row.id)?.text !== '') recent.set(row.id, row)
    state.rows = Array.from(recent.values())
      .sort((a, b) => a.id - b.id)
      .slice(-50)
    if (page) {
      state.cursor = rows.at(-1)?.id ?? state.cursor ?? 0
      state.checked = Date.now()
    }
    this.windows.delete(key)
    this.windows.set(key, state)
    if (this.windows.size > 16)
      this.windows.delete(this.windows.keys().next().value)
  }

  remove(key: string, id: number) {
    const state = this.read(key)
    if (state)
      state.rows = state.rows.map((m) =>
        m.id === id ? { ...m, text: '', sticker: false } : m,
      )
  }
}
