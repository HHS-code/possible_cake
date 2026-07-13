import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { fabric } from 'fabric'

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
  mySocketId: string
  onPhotoDropped: (photoId: string, imageData: string, trayIndex: number, x: number, y: number) => void
  onPhotoMoved: (photoId: string, x: number, y: number) => void
  onPhotoDeleted: (photoId: string) => void
}

const CANVAS_W = 600
const CANVAS_H = 500

function drawCake(fc: fabric.Canvas): void {
  const bottomTier = new fabric.Rect({
    left: 75,
    top: 360,
    width: 450,
    height: 130,
    fill: '#ffffff',
    stroke: '#000000',
    strokeWidth: 3,
    selectable: false,
    evented: false,
  })
  const middleTier = new fabric.Rect({
    left: 125,
    top: 245,
    width: 350,
    height: 108,
    fill: '#ffffff',
    stroke: '#000000',
    strokeWidth: 3,
    selectable: false,
    evented: false,
  })
  const topTier = new fabric.Rect({
    left: 185,
    top: 145,
    width: 230,
    height: 93,
    fill: '#ffffff',
    stroke: '#000000',
    strokeWidth: 3,
    selectable: false,
    evented: false,
  })
  fc.add(bottomTier, middleTier, topTier)
  fc.renderAll()
}

const CakeCanvas = forwardRef<CakeCanvasHandle, Props>(function CakeCanvas({
  placedPhotos,
  mySocketId,
  onPhotoDropped,
  onPhotoMoved,
  onPhotoDeleted,
}, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const fabricRef = useRef<fabric.Canvas | null>(null)
  const photoObjectsRef = useRef<Map<string, fabric.Image>>(new Map())
  const loadingIdsRef = useRef<Set<string>>(new Set())
  const onPhotoMovedRef = useRef(onPhotoMoved)
  const [selectedOwnPhotoId, setSelectedOwnPhotoId] = useState<string | null>(null)

  useEffect(() => { onPhotoMovedRef.current = onPhotoMoved }, [onPhotoMoved])

  useImperativeHandle(ref, () => ({
    getDataURL: () => fabricRef.current?.toDataURL({ format: 'png' }) ?? '',
  }))

  // Init Fabric canvas
  useEffect(() => {
    if (!canvasRef.current) return

    const fc = new fabric.Canvas(canvasRef.current, {
      width: CANVAS_W,
      height: CANVAS_H,
      backgroundColor: '#ffffff',
      selection: false,
    })
    fabricRef.current = fc

    drawCake(fc)

    fc.on('selection:created', (e: fabric.IEvent) => {
      const selected = (e as fabric.IEvent & { selected?: fabric.Object[] }).selected
      const obj = selected?.[0]
      if (!obj) return
      for (const [photoId, img] of photoObjectsRef.current) {
        if (img === obj) {
          setSelectedOwnPhotoId(photoId)
          break
        }
      }
    })

    fc.on('selection:cleared', () => {
      setSelectedOwnPhotoId(null)
    })

    return () => {
      fc.dispose()
      fabricRef.current = null
    }
  }, [])

  // Sync placedPhotos → Fabric canvas
  useEffect(() => {
    const fc = fabricRef.current
    if (!fc) return

    // Remove photos that no longer exist
    for (const [photoId, obj] of photoObjectsRef.current) {
      if (!placedPhotos[photoId]) {
        fc.remove(obj)
        photoObjectsRef.current.delete(photoId)
        if (selectedOwnPhotoId === photoId) {
          setSelectedOwnPhotoId(null)
        }
      }
    }

    // Add or update photos
    for (const [photoId, photo] of Object.entries(placedPhotos)) {
      const existing = photoObjectsRef.current.get(photoId)
      if (existing) {
        // Update position from remote move (own move is already reflected, same values ok)
        existing.set({ left: photo.x, top: photo.y, angle: photo.rotation })
        existing.setCoords()
        fc.renderAll()
      } else if (!loadingIdsRef.current.has(photoId)) {
        loadingIdsRef.current.add(photoId)
        const isOwn = photo.ownerId === mySocketId

        fabric.Image.fromURL(
          photo.imageData,
          (img) => {
            loadingIdsRef.current.delete(photoId)
            if (!fabricRef.current) return

            img.scaleToWidth(80)
            img.set({
              left: photo.x,
              top: photo.y,
              angle: photo.rotation,
              originX: 'center',
              originY: 'center',
              selectable: isOwn,
              hasControls: false,
              hasBorders: isOwn,
              lockRotation: true,
              lockScalingX: true,
              lockScalingY: true,
              evented: isOwn,
            })

            if (isOwn) {
              img.on('modified', () => {
                onPhotoMovedRef.current(photoId, Math.round(img.left!), Math.round(img.top!))
              })
            }

            fabricRef.current.add(img)
            photoObjectsRef.current.set(photoId, img)
            fabricRef.current.renderAll()
          },
          { crossOrigin: 'anonymous' }
        )
      }
    }
  }, [placedPhotos, mySocketId, selectedOwnPhotoId])

  function handleDragOver(e: React.DragEvent<HTMLDivElement>): void {
    e.preventDefault()
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>): void {
    e.preventDefault()
    const raw = e.dataTransfer.getData('text/plain')
    if (!raw) return

    const data = JSON.parse(raw) as DragPhotoData
    const fc = fabricRef.current
    if (!fc || !canvasRef.current) return

    // canvasRef points to the lower canvas element that Fabric wraps
    const rect = canvasRef.current.getBoundingClientRect()
    const x = Math.round(e.clientX - rect.left)
    const y = Math.round(e.clientY - rect.top)

    onPhotoDropped(data.photoId, data.imageData, data.trayIndex, x, y)
  }

  function handleDeleteSelected(): void {
    if (!selectedOwnPhotoId) return
    onPhotoDeleted(selectedOwnPhotoId)
    setSelectedOwnPhotoId(null)
  }

  return (
    <div style={styles.wrapper}>
      {selectedOwnPhotoId && (
        <button style={styles.deleteBtn} onClick={handleDeleteSelected}>
          선택 꼬치 삭제
        </button>
      )}
      <div
        ref={containerRef}
        style={styles.canvasContainer}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        <canvas ref={canvasRef} />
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
  },
  deleteBtn: {
    padding: '0.3rem 1rem',
    background: '#000000',
    color: '#ffffff',
    border: 'none',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  canvasContainer: {
    border: '1px solid #cccccc',
    lineHeight: 0,
    display: 'inline-block',
  },
}
