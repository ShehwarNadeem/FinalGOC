'use client'
import { complete } from '@/lib/spotify'
import { useEffect, useState, useRef } from 'react'
export default function SpotifyCallback() {
  const [error, set] = useState('')
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    void complete().catch((e) => set(e.message))
  }, [])
  return (
    <main
      className="fz"
      style={{ alignItems: 'center', justifyContent: 'center' }}
    >
      <h2>{error || 'Connecting Spotify…'}</h2>
      {error && (
        <a className="primary" href="/">
          Return to FuZion
        </a>
      )}
    </main>
  )
}
