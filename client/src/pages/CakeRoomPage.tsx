import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getSocket, resetSocket } from '../lib/socket'
import { usePhotos } from '../contexts/PhotoContext'
import ParticipantList from '../components/ParticipantList'
import CakeCanvas from '../components/CakeCanvas'
import type { CakeCanvasHandle, PlacedPhoto } from '../components/CakeCanvas'
import PhotoTray from '../components/PhotoTray'
import SaveButtons from '../components/SaveButtons'

const SESSION_KEY_NICKNAME = 'user_nickname'
const SESSION_KEY_COLOR = 'user_color'

interface Participant {
  nickname: string
  color: string
}

interface RoomState {
  participants: Record<string, Participant>
  placedPhotos: Record<string, PlacedPhoto>
}

type PageState = 'connecting' | 'in-room' | 'rejected'

export default function CakeRoomPage() {
  const navigate = useNavigate()
  const { code } = useParams<{ code: string }>()
  const { photos } = usePhotos()

  const [pageState, setPageState] = useState<PageState>('connecting')
  const [joinError, setJoinError] = useState('')
  const [mySocketId, setMySocketId] = useState('')
  const [participants, setParticipants] = useState<Record<string, Participant>>({})
  const [placedPhotos, setPlacedPhotos] = useState<Record<string, PlacedPhoto>>({})
  const [placedTrayIndices, setPlacedTrayIndices] = useState<number[]>([])

  const roomCodeRef = useRef(code)
  const cakeCanvasRef = useRef<CakeCanvasHandle>(null)

  useEffect(() => {
    const nickname = sessionStorage.getItem(SESSION_KEY_NICKNAME)
    const color = sessionStorage.getItem(SESSION_KEY_COLOR) ?? '#000000'

    if (!nickname) {
      navigate('/nickname', { replace: true, state: { targetCode: code } })
      return
    }

    resetSocket()
    const socket = getSocket()
    let mounted = true

    socket.on('connect', () => {
      if (!mounted) return
      setMySocketId(socket.id!)
      socket.emit('join-room', { roomCode: code, nickname, color })
    })

    socket.on('join-rejected', ({ reason }: { reason: string }) => {
      if (!mounted) return
      const message = reason === 'room-full'
        ? '방이 가득 찼습니다 (최대 10명).'
        : reason === 'room-not-found'
        ? '존재하지 않는 방 코드입니다.'
        : `입장이 거부되었습니다: ${reason}`
      setJoinError(message)
      setPageState('rejected')
    })

    socket.on('room-state', ({ participants: ps, placedPhotos: pp }: RoomState) => {
      if (!mounted) return
      setParticipants(ps)
      setPlacedPhotos(pp)
      setPageState('in-room')
    })

    socket.on('participant-joined', ({ participantId, nickname: nick, color: col }: { participantId: string; nickname: string; color: string }) => {
      if (!mounted) return
      setParticipants(prev => ({ ...prev, [participantId]: { nickname: nick, color: col } }))
    })

    socket.on('participant-left', ({ participantId }: { participantId: string }) => {
      if (!mounted) return
      setParticipants(prev => {
        const next = { ...prev }
        delete next[participantId]
        return next
      })
    })

    socket.on('photo-placed', ({ photoId, ownerId, imageData, x, y, rotation, placedAt }: PlacedPhoto & { photoId: string }) => {
      if (!mounted) return
      setPlacedPhotos(prev => ({
        ...prev,
        [photoId]: { ownerId, imageData, x, y, rotation, placedAt },
      }))
    })

    socket.on('photo-moved', ({ photoId, x, y }: { photoId: string; x: number; y: number }) => {
      if (!mounted) return
      setPlacedPhotos(prev => {
        if (!prev[photoId]) return prev
        return { ...prev, [photoId]: { ...prev[photoId], x, y } }
      })
    })

    socket.on('photo-deleted', ({ photoId }: { photoId: string }) => {
      if (!mounted) return
      setPlacedPhotos(prev => {
        const next = { ...prev }
        delete next[photoId]
        return next
      })
    })

    return () => {
      mounted = false
      socket.off('connect')
      socket.off('join-rejected')
      socket.off('room-state')
      socket.off('participant-joined')
      socket.off('participant-left')
      socket.off('photo-placed')
      socket.off('photo-moved')
      socket.off('photo-deleted')
      resetSocket()
    }
  }, [code, navigate])

  function handlePhotoDropped(photoId: string, imageData: string, trayIndex: number, x: number, y: number): void {
    if (!mySocketId) return
    // Optimistic: add to local state immediately
    setPlacedPhotos(prev => ({
      ...prev,
      [photoId]: { ownerId: mySocketId, imageData, x, y, rotation: 0, placedAt: Date.now() },
    }))
    setPlacedTrayIndices(prev => [...prev, trayIndex])

    const socket = getSocket()
    socket.emit('place-photo', { roomCode: roomCodeRef.current, photoId, imageData, x, y, rotation: 0 })
  }

  function handlePhotoMoved(photoId: string, x: number, y: number): void {
    const socket = getSocket()
    socket.emit('move-photo', { roomCode: roomCodeRef.current, photoId, x, y })
  }

  function handlePhotoDeleted(photoId: string): void {
    const socket = getSocket()
    socket.emit('delete-photo', { roomCode: roomCodeRef.current, photoId })
    // Optimistic: remove locally
    setPlacedPhotos(prev => {
      const next = { ...prev }
      delete next[photoId]
      return next
    })
  }

  if (pageState === 'rejected') {
    return (
      <div style={styles.centeredPage}>
        <p style={styles.errorText}>{joinError}</p>
        <button
          style={styles.primaryBtn}
          onClick={() => navigate('/nickname', { state: { targetCode: code } })}
        >
          닉네임 페이지로 돌아가기
        </button>
      </div>
    )
  }

  if (pageState === 'connecting') {
    return (
      <div style={styles.centeredPage}>
        <p>방에 연결 중...</p>
      </div>
    )
  }

  return (
    <div style={styles.page}>
      <div style={styles.main}>
        <div style={styles.leftPanel}>
          <SaveButtons cakeCanvasRef={cakeCanvasRef} roomCode={code ?? ''} />
          <ParticipantList participants={participants} />
        </div>
        <div style={styles.canvasArea}>
          <div style={styles.roomCode}>방 코드: <strong>{code}</strong></div>
          <CakeCanvas
            ref={cakeCanvasRef}
            placedPhotos={placedPhotos}
            mySocketId={mySocketId}
            onPhotoDropped={handlePhotoDropped}
            onPhotoMoved={handlePhotoMoved}
            onPhotoDeleted={handlePhotoDeleted}
          />
        </div>
      </div>
      <PhotoTray photos={photos} placedTrayIndices={placedTrayIndices} />
    </div>
  )
}

const styles = {
  page: {
    display: 'flex',
    flexDirection: 'column' as const,
    height: '100vh',
    background: '#ffffff',
    overflow: 'hidden',
  },
  main: {
    display: 'flex',
    flex: 1,
    overflow: 'hidden',
  },
  leftPanel: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '1rem',
    padding: '1rem',
    borderRight: '1px solid #eeeeee',
    overflowY: 'auto' as const,
    minWidth: '120px',
  },
  canvasArea: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    overflow: 'auto',
    padding: '1rem',
  },
  roomCode: {
    fontSize: '0.8rem',
    color: '#666666',
    alignSelf: 'flex-start' as const,
  },
  centeredPage: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100vh',
    background: '#ffffff',
    gap: '1rem',
  },
  errorText: {
    color: '#cc0000',
    fontSize: '1rem',
    margin: 0,
  },
  primaryBtn: {
    padding: '0.6rem 1.5rem',
    background: '#000000',
    color: '#ffffff',
    border: 'none',
    cursor: 'pointer',
    fontSize: '1rem',
  },
}
