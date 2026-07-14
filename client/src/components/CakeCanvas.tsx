import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

export interface PlacedPhoto {
  ownerId: string
  imageData: string
  x: number
  y: number
  rotation: number
  placedAt: number
}

export interface DragPhotoData {
  photoId: string
  imageData: string
  trayIndex: number
}

export interface CakeCanvasHandle {
  getDataURL: () => string
}

interface Props {
  placedPhotos: Record<string, PlacedPhoto>
  myParticipantId: string
  selectedOwnPhotoId: string | null
  onSelectOwnPhoto: (photoId: string | null) => void
  onPhotoDropped: (photoId: string, imageData: string, trayIndex: number, x: number, y: number) => void
  onPhotoMoved: (photoId: string, x: number, y: number) => void
}

// 케이크/사진 배치 좌표는 이 기준 좌표계(BASE_W x BASE_H)로 고정하고,
// 화면에는 부모 컨테이너 크기에 맞춰 CSS scale만 적용해서 보여준다 — 그래야
// 서버에 저장되는 x/y 좌표가 화면 크기와 무관하게 일정하고, 모든 참가자
// 화면에서 꼬치가 같은 상대 위치에 보인다.
const BASE_W = 960
const BASE_H = 540

// 케이크 도형(6:5 비율, 가로 600 x 세로 500)을 좌표계 안에서 중앙에 배치하기
// 위한 offset. 케이크 자체의 크기/비율은 그대로 유지한다.
const CAKE_OFFSET_X = (BASE_W - 600) / 2
const CAKE_OFFSET_Y = (BASE_H - 500) / 2

const PHOTO_WIDTH = 70
const STICK_HEIGHT = 35
const PHOTO_ROTATION_DEG = -8

// 꼬치는 캔버스(BASE_W x BASE_H) 전체 어디에나 자유롭게 놓을 수 있다.
// 중심점만 경계 안으로 제한한다.
function clampToCanvasBounds(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.min(Math.max(x, 0), BASE_W),
    y: Math.min(Math.max(y, 0), BASE_H),
  }
}

function drawCakeOnContext(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, BASE_W, BASE_H)

  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 3

  const tiers = [
    { x: CAKE_OFFSET_X + 10, y: CAKE_OFFSET_Y + 360, w: 580, h: 140 },
    { x: CAKE_OFFSET_X + 75, y: CAKE_OFFSET_Y + 240, w: 450, h: 120 },
    { x: CAKE_OFFSET_X + 155, y: CAKE_OFFSET_Y + 140, w: 290, h: 100 },
  ]
  for (const tier of tiers) {
    ctx.beginPath()
    ctx.rect(tier.x, tier.y, tier.w, tier.h)
    ctx.fill()
    ctx.stroke()
  }
}

function drawPhotoOnContext(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  rotation: number,
): void {
  const scale = PHOTO_WIDTH / img.naturalWidth
  const scaledW = PHOTO_WIDTH
  const scaledH = img.naturalHeight * scale

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((rotation * Math.PI) / 180)

  // stick
  ctx.fillStyle = '#333333'
  const stickY = scaledH / 2
  const stickX = -2
  const stickRadius = 2
  ctx.beginPath()
  ctx.roundRect(stickX, stickY, 4, STICK_HEIGHT, stickRadius)
  ctx.fill()

  // photo
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 2
  ctx.drawImage(img, -scaledW / 2, -scaledH / 2, scaledW, scaledH)
  ctx.strokeRect(-scaledW / 2, -scaledH / 2, scaledW, scaledH)

  ctx.restore()
}

const CakeCanvas = forwardRef<CakeCanvasHandle, Props>(function CakeCanvas({
  placedPhotos,
  myParticipantId,
  selectedOwnPhotoId,
  onSelectOwnPhoto,
  onPhotoDropped,
  onPhotoMoved,
}, ref) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [draggingPhoto, setDraggingPhoto] = useState<{ photoId: string; x: number; y: number } | null>(null)
  const dragOffsetRef = useRef({ x: 0, y: 0 })
  const [stageWidthPx, setStageWidthPx] = useState(BASE_W)

  useImperativeHandle(ref, () => ({
    getDataURL: () => renderToDataURL(placedPhotos),
  }))

  // stage의 실제 렌더 크기를 추적해서, 사진 위치를 퍼센트가 아닌 px로 정확히
  // 계산한다 — 퍼센트 + transform 조합은 브라우저 서브픽셀 반올림 때문에
  // 드래그 중 미세하게 떨려 보이는 문제가 있었다.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return

    function updateWidth(): void {
      setStageWidthPx(stage!.getBoundingClientRect().width)
    }

    updateWidth()
    const observer = new ResizeObserver(updateWidth)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const stageScale = stageWidthPx / BASE_W

  function renderToDataURL(photos: Record<string, PlacedPhoto>): string {
    const canvas = document.createElement('canvas')
    canvas.width = BASE_W
    canvas.height = BASE_H
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''

    drawCakeOnContext(ctx)

    const sorted = Object.values(photos).sort((a, b) => a.placedAt - b.placedAt)
    for (const photo of sorted) {
      const img = new Image()
      img.src = photo.imageData
      // 이미 브라우저 캐시에 로드되어 있으므로 동기적으로 그릴 수 있다.
      if (img.complete && img.naturalWidth > 0) {
        drawPhotoOnContext(ctx, img, photo.x, photo.y, photo.rotation + PHOTO_ROTATION_DEG)
      }
    }

    return canvas.toDataURL('image/png')
  }

  function getBaseCoordsFromClientPoint(clientX: number, clientY: number): { x: number; y: number } {
    const stage = stageRef.current
    if (!stage) return { x: 0, y: 0 }
    const rect = stage.getBoundingClientRect()
    const scale = rect.width / BASE_W
    return {
      x: Math.round((clientX - rect.left) / scale),
      y: Math.round((clientY - rect.top) / scale),
    }
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>): void {
    e.preventDefault()
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>): void {
    e.preventDefault()
    const raw = e.dataTransfer.getData('text/plain')
    if (!raw) return

    const data = JSON.parse(raw) as DragPhotoData
    const point = getBaseCoordsFromClientPoint(e.clientX, e.clientY)
    const clamped = clampToCanvasBounds(point.x, point.y)

    onPhotoDropped(data.photoId, data.imageData, data.trayIndex, clamped.x, clamped.y)
  }

  function handlePhotoMouseDown(photoId: string, photo: PlacedPhoto) {
    return function onMouseDown(e: React.MouseEvent<HTMLDivElement>): void {
      e.preventDefault()
      e.stopPropagation()
      onSelectOwnPhoto(photoId)

      const point = getBaseCoordsFromClientPoint(e.clientX, e.clientY)
      dragOffsetRef.current = { x: point.x - photo.x, y: point.y - photo.y }
      setDraggingPhoto({ photoId, x: photo.x, y: photo.y })

      function onMouseMove(moveEvent: MouseEvent): void {
        const movePoint = getBaseCoordsFromClientPoint(moveEvent.clientX, moveEvent.clientY)
        const clamped = clampToCanvasBounds(
          movePoint.x - dragOffsetRef.current.x,
          movePoint.y - dragOffsetRef.current.y,
        )
        setDraggingPhoto({ photoId, x: clamped.x, y: clamped.y })
      }

      function onMouseUp(): void {
        document.removeEventListener('mousemove', onMouseMove)
        document.removeEventListener('mouseup', onMouseUp)
        setDraggingPhoto((current) => {
          if (current && current.photoId === photoId) {
            onPhotoMoved(photoId, current.x, current.y)
          }
          return null
        })
      }

      document.addEventListener('mousemove', onMouseMove)
      document.addEventListener('mouseup', onMouseUp)
    }
  }

  function handleStageClick(e: React.MouseEvent<HTMLDivElement>): void {
    if (e.target === stageRef.current) {
      onSelectOwnPhoto(null)
    }
  }

  const sortedPhotos = Object.entries(placedPhotos).sort(
    ([, a], [, b]) => a.placedAt - b.placedAt,
  )

  return (
    <div style={styles.wrapper}>
      <div ref={containerRef} style={styles.canvasContainer}>
        <div
          ref={stageRef}
          style={styles.stage}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onClick={handleStageClick}
        >
          <svg style={styles.cakeSvg} viewBox={`0 0 ${BASE_W} ${BASE_H}`}>
            <rect
              x={CAKE_OFFSET_X + 10}
              y={CAKE_OFFSET_Y + 360}
              width={580}
              height={140}
              fill="#ffffff"
              stroke="#000000"
              strokeWidth={3}
            />
            <rect
              x={CAKE_OFFSET_X + 75}
              y={CAKE_OFFSET_Y + 240}
              width={450}
              height={120}
              fill="#ffffff"
              stroke="#000000"
              strokeWidth={3}
            />
            <rect
              x={CAKE_OFFSET_X + 155}
              y={CAKE_OFFSET_Y + 140}
              width={290}
              height={100}
              fill="#ffffff"
              stroke="#000000"
              strokeWidth={3}
            />
          </svg>

          {sortedPhotos.map(([photoId, photo], index) => {
            const isOwn = photo.ownerId === myParticipantId
            const isDragging = draggingPhoto?.photoId === photoId
            const pos = isDragging
              ? { x: draggingPhoto.x, y: draggingPhoto.y }
              : { x: photo.x, y: photo.y }
            const isSelected = isOwn && selectedOwnPhotoId === photoId

            return (
              <div
                key={photoId}
                onMouseDown={isOwn ? handlePhotoMouseDown(photoId, photo) : undefined}
                style={{
                  ...styles.photoWrapper,
                  left: `${pos.x * stageScale}px`,
                  top: `${pos.y * stageScale}px`,
                  transform: `translate(-50%, -50%) rotate(${photo.rotation + PHOTO_ROTATION_DEG}deg)`,
                  zIndex: index,
                  pointerEvents: isOwn ? 'auto' : 'none',
                  cursor: isOwn ? 'grab' : 'default',
                }}
              >
                <img
                  src={photo.imageData}
                  alt="꼬치"
                  style={{
                    ...styles.photoImg,
                    width: `${PHOTO_WIDTH * stageScale}px`,
                    height: `${PHOTO_WIDTH * stageScale}px`,
                    outline: isSelected ? '2px solid #0066ff' : 'none',
                  }}
                  draggable={false}
                />
                <div
                  style={{
                    ...styles.stick,
                    height: `${STICK_HEIGHT * stageScale}px`,
                  }}
                />
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
})

export default CakeCanvas

const styles = {
  wrapper: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    gap: '0.5rem',
    width: '100%',
    flex: 1,
    minHeight: 0,
  },
  canvasContainer: {
    border: '1px solid #cccccc',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: '100%',
    minHeight: 0,
  },
  stage: {
    position: 'relative' as const,
    width: '100%',
    aspectRatio: `${BASE_W} / ${BASE_H}`,
    maxWidth: '100%',
    maxHeight: '100%',
    background: '#ffffff',
  },
  cakeSvg: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    pointerEvents: 'none' as const,
  },
  photoWrapper: {
    position: 'absolute' as const,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    userSelect: 'none' as const,
  },
  photoImg: {
    objectFit: 'cover' as const,
    border: '2px solid #000000',
    background: '#ffffff',
  },
  stick: {
    width: '4px',
    background: '#333333',
    borderRadius: '2px',
  },
}
