import { useState } from 'react'
import type { RefObject } from 'react'
import type { CakeCanvasHandle } from './CakeCanvas'
import { fetchTimeline, exportGif } from '../lib/gifExport'

interface Props {
  cakeCanvasRef: RefObject<CakeCanvasHandle | null>
  roomCode: string
}

export default function SaveButtons({ cakeCanvasRef, roomCode }: Props) {
  const [gifGenerating, setGifGenerating] = useState(false)
  const [error, setError] = useState('')

  function handleSavePng(): void {
    const dataUrl = cakeCanvasRef.current?.getDataURL()
    if (!dataUrl) return
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = 'cake.png'
    a.click()
  }

  async function handleSaveGif(): Promise<void> {
    setGifGenerating(true)
    setError('')
    try {
      const timeline = await fetchTimeline(roomCode)
      await exportGif(timeline)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GIF 생성 실패')
    } finally {
      setGifGenerating(false)
    }
  }

  return (
    <div style={styles.wrapper}>
      <button style={styles.btn} onClick={handleSavePng}>
        PNG 저장
      </button>
      <button style={styles.btn} onClick={handleSaveGif} disabled={gifGenerating}>
        {gifGenerating ? 'GIF 생성 중...' : 'GIF 저장'}
      </button>
      {error && <span style={styles.error}>{error}</span>}
    </div>
  )
}

const styles = {
  wrapper: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '0.4rem',
  },
  btn: {
    padding: '0.4rem 0.8rem',
    background: '#000000',
    color: '#ffffff',
    border: 'none',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  error: {
    color: '#cc0000',
    fontSize: '0.75rem',
  },
}
