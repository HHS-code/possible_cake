import GIF from 'gif.js'

// 케이크 캔버스와 동일한 크기·좌표
const CANVAS_W = 600
const CANVAS_H = 500
const PHOTO_DISPLAY_WIDTH = 80   // CakeCanvas의 img.scaleToWidth(80)과 동일
const FRAME_DELAY_MS = 500       // 꼬치 1개당 프레임 간격: 0.5초

export interface TimelineEntry {
  photoId: string
  imageData: string
  x: number
  y: number
  rotation: number
  placedAt: number
}

function drawCakeOn2D(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)

  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#000000'
  ctx.lineWidth = 3

  // 아래층 (bottom tier)
  ctx.beginPath()
  ctx.rect(75, 360, 450, 130)
  ctx.fill()
  ctx.stroke()

  // 가운데층 (middle tier)
  ctx.beginPath()
  ctx.rect(125, 245, 350, 108)
  ctx.fill()
  ctx.stroke()

  // 위층 (top tier)
  ctx.beginPath()
  ctx.rect(185, 145, 230, 93)
  ctx.fill()
  ctx.stroke()
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.src = dataUrl
  })
}

function drawPhotoOnCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  rotation: number,
): void {
  const scale = PHOTO_DISPLAY_WIDTH / img.naturalWidth
  const scaledW = PHOTO_DISPLAY_WIDTH
  const scaledH = img.naturalHeight * scale

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((rotation * Math.PI) / 180)
  ctx.drawImage(img, -scaledW / 2, -scaledH / 2, scaledW, scaledH)
  ctx.restore()
}

export async function fetchTimeline(roomCode: string): Promise<TimelineEntry[]> {
  const res = await fetch(`/api/rooms/${roomCode}/timeline`)
  if (!res.ok) {
    throw new Error(`timeline 조회 실패: ${res.status}`)
  }
  return res.json() as Promise<TimelineEntry[]>
}

export function exportGif(timeline: TimelineEntry[]): Promise<void> {
  return new Promise((resolve, reject) => {
    if (timeline.length === 0) {
      reject(new Error('배치된 꼬치가 없습니다'))
      return
    }

    const sorted = [...timeline].sort((a, b) => a.placedAt - b.placedAt)

    Promise.all(sorted.map((entry) => loadImage(entry.imageData))).then((images) => {
      const gif = new GIF({
        workers: 2,
        quality: 10,
        width: CANVAS_W,
        height: CANVAS_H,
        workerScript: '/gif.worker.js',
      })

      const offscreen = document.createElement('canvas')
      offscreen.width = CANVAS_W
      offscreen.height = CANVAS_H
      const ctx = offscreen.getContext('2d')!

      for (let i = 0; i < sorted.length; i++) {
        ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)
        drawCakeOn2D(ctx)

        for (let j = 0; j <= i; j++) {
          drawPhotoOnCanvas(ctx, images[j], sorted[j].x, sorted[j].y, sorted[j].rotation)
        }

        gif.addFrame(offscreen, { delay: FRAME_DELAY_MS, copy: true })
      }

      gif.on('finished', (blob: Blob) => {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = 'cake-timelapse.gif'
        a.click()
        URL.revokeObjectURL(url)
        resolve()
      })

      gif.on('error', (err: Error) => reject(err))
      gif.render()
    }).catch(reject)
  })
}
