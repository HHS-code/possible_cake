import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getSocket, resetSocket } from '../lib/socket'
import { getOrCreateParticipantId } from '../lib/participantId'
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
  const [participants, setParticipants] = useState<Record<string, Participant>>({})
  const [placedPhotos, setPlacedPhotos] = useState<Record<string, PlacedPhoto>>({})
  const [placedTrayIndices, setPlacedTrayIndices] = useState<number[]>([])
  const [selectedOwnPhotoId, setSelectedOwnPhotoId] = useState<string | null>(null)
  const photoIdToTrayIndexRef = useRef<Map<string, number>>(new Map())

  const roomCodeRef = useRef(code)
  const cakeCanvasRef = useRef<CakeCanvasHandle>(null)
  const myParticipantIdRef = useRef(code ? getOrCreateParticipantId(code) : '')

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
      socket.emit('join-room', {
        roomCode: code,
        participantId: myParticipantIdRef.current,
        nickname,
        color,
      })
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
    const myParticipantId = myParticipantIdRef.current
    if (!myParticipantId) return
    // Optimistic: add to local state immediately
    setPlacedPhotos(prev => ({
      ...prev,
      [photoId]: { ownerId: myParticipantId, imageData, x, y, rotation: 0, placedAt: Date.now() },
    }))
    photoIdToTrayIndexRef.current.set(photoId, trayIndex)
    setPlacedTrayIndices(prev => [...prev, trayIndex])

    const socket = getSocket()
    socket.emit('place-photo', {
      roomCode: roomCodeRef.current,
      participantId: myParticipantId,
      photoId,
      imageData,
      x,
      y,
      rotation: 0,
    })
  }

  function handlePhotoMoved(photoId: string, x: number, y: number): void {
    // Optimistic: 서버 응답을 기다리지 않고 로컬 화면부터 갱신한다. 그렇지
    // 않으면 mouseup 직후 서버 응답이 올 때까지 사진이 드래그 시작 전
    // 위치로 잠깐 되돌아갔다가 다시 이동하는 깜빡임이 보인다.
    setPlacedPhotos(prev => {
      if (!prev[photoId]) return prev
      return { ...prev, [photoId]: { ...prev[photoId], x, y } }
    })

    const socket = getSocket()
    socket.emit('move-photo', {
      roomCode: roomCodeRef.current,
      participantId: myParticipantIdRef.current,
      photoId,
      x,
      y,
    })
  }

  function handlePhotoDeleted(photoId: string): void {
    const socket = getSocket()
    socket.emit('delete-photo', {
      roomCode: roomCodeRef.current,
      participantId: myParticipantIdRef.current,
      photoId,
    })
    // Optimistic: remove locally
    setPlacedPhotos(prev => {
      const next = { ...prev }
      delete next[photoId]
      return next
    })
    // 삭제된 꼬치는 다시 사진 목록(트레이)에서 배치 가능한 상태로 되돌린다.
    const trayIndex = photoIdToTrayIndexRef.current.get(photoId)
    if (trayIndex !== undefined) {
      photoIdToTrayIndexRef.current.delete(photoId)
      setPlacedTrayIndices(prev => prev.filter(i => i !== trayIndex))
    }
  }

  function handleReturnSelectedPhoto(): void {
    if (!selectedOwnPhotoId) return
    handlePhotoDeleted(selectedOwnPhotoId)
    setSelectedOwnPhotoId(null)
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

  // 케이크 캔버스가 아닌 곳(트레이 경계선 밖, 여백 등)에 꼬치를 놓았을 때
  // 브라우저 기본 동작(새 탭에서 이미지 열기 등)으로 드래그 데이터가 유실되지
  // 않도록, 페이지 전체에서 기본 동작만 막고 배치는 하지 않는다. 트레이의
  // 사진은 그대로 남아 있으므로 실질적으로 "잃어버리는" 일이 없다.
  function handlePageDragOver(e: React.DragEvent<HTMLDivElement>): void {
    e.preventDefault()
  }

  function handlePageDrop(e: React.DragEvent<HTMLDivElement>): void {
    e.preventDefault()
  }

  return (
    <div style={styles.page} onDragOver={handlePageDragOver} onDrop={handlePageDrop}>
      <div style={styles.main}>
        <div style={styles.leftPanel}>
          {selectedOwnPhotoId && (
            <button style={styles.returnPhotoBtn} onClick={handleReturnSelectedPhoto}>
              선택 사진 되돌리기
            </button>
          )}
          <SaveButtons cakeCanvasRef={cakeCanvasRef} roomCode={code ?? ''} />
          <ParticipantList participants={participants} />
        </div>
        <div style={styles.canvasArea}>
          <div style={styles.roomCode}>방 코드: <strong>{code}</strong></div>
          <CakeCanvas
            ref={cakeCanvasRef}
            placedPhotos={placedPhotos}
            myParticipantId={myParticipantIdRef.current}
            selectedOwnPhotoId={selectedOwnPhotoId}
            onSelectOwnPhoto={setSelectedOwnPhotoId}
            onPhotoDropped={handlePhotoDropped}
            onPhotoMoved={handlePhotoMoved}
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
  returnPhotoBtn: {
    padding: '0.4rem 0.8rem',
    background: '#000000',
    color: '#ffffff',
    border: 'none',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  canvasArea: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    overflow: 'hidden',
    padding: '1rem',
    minWidth: 0,
    minHeight: 0,
  },
  roomCode: {
    fontSize: '0.8rem',
    color: '#531c1c',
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
