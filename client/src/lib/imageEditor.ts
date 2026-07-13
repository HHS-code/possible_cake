import { fabric } from 'fabric'

export type EditorMode = 'select' | 'crop' | 'mask' | 'eraser'

export interface EditorHandle {
  setMode(mode: EditorMode): void
  getMode(): EditorMode
  rotate90(): void
  applyCrop(): void
  applyMask(): void
  setEraserSize(size: number): void
  undo(): void
  redo(): void
  canUndo(): boolean
  canRedo(): boolean
  exportPNG(): string
  destroy(): void
}

const CANVAS_W = 600
const CANVAS_H = 450

export function initEditor(
  canvasEl: HTMLCanvasElement,
  imageDataUrl: string,
  onHistoryChange: () => void
): EditorHandle {
  const fc = new fabric.Canvas(canvasEl, {
    width: CANVAS_W,
    height: CANVAS_H,
    selection: false,
  })

  const undoStack: string[] = []
  const redoStack: string[] = []
  let currentMode: EditorMode = 'select'
  let eraserSize = 20
  let eraserDown = false
  let selectionRect: fabric.Rect | null = null
  let rectAnchor: { x: number; y: number } | null = null

  function saveToUndoStack(): void {
    undoStack.push(canvasEl.toDataURL('image/png'))
    redoStack.length = 0
    onHistoryChange()
  }

  function loadBackground(dataUrl: string): Promise<void> {
    return new Promise((resolve) => {
      const imgEl = new Image()
      imgEl.onload = () => {
        const scale = Math.min(
          CANVAS_W / imgEl.naturalWidth,
          CANVAS_H / imgEl.naturalHeight
        )
        const left = (CANVAS_W - imgEl.naturalWidth * scale) / 2
        const top = (CANVAS_H - imgEl.naturalHeight * scale) / 2
        const fImg = new fabric.Image(imgEl, {
          left,
          top,
          scaleX: scale,
          scaleY: scale,
          selectable: false,
          evented: false,
          originX: 'left',
          originY: 'top',
        })
        fc.clear()
        selectionRect = null
        fc.add(fImg)
        fc.sendToBack(fImg)
        fc.renderAll()
        resolve()
      }
      imgEl.src = dataUrl
    })
  }

  loadBackground(imageDataUrl)

  fc.on('mouse:down', (e: fabric.IEvent<MouseEvent>) => {
    if (!e.e) return
    const pt = fc.getPointer(e.e)

    if (currentMode === 'eraser') {
      if (!eraserDown) {
        saveToUndoStack()
      }
      eraserDown = true
      applyEraserAt(pt.x, pt.y)
      return
    }

    if (currentMode === 'crop' || currentMode === 'mask') {
      if (selectionRect) {
        fc.remove(selectionRect)
      }
      rectAnchor = { x: pt.x, y: pt.y }
      selectionRect = new fabric.Rect({
        left: pt.x,
        top: pt.y,
        width: 0,
        height: 0,
        fill: currentMode === 'mask' ? 'rgba(0,0,0,0.5)' : 'rgba(0,128,255,0.1)',
        stroke: currentMode === 'mask' ? '#000000' : '#0080ff',
        strokeWidth: 2,
        strokeDashArray: currentMode === 'crop' ? [6, 3] : undefined,
        selectable: false,
        evented: false,
      })
      fc.add(selectionRect)
    }
  })

  fc.on('mouse:move', (e: fabric.IEvent<MouseEvent>) => {
    if (!e.e) return
    const pt = fc.getPointer(e.e)

    if (currentMode === 'eraser' && eraserDown) {
      applyEraserAt(pt.x, pt.y)
      return
    }

    if ((currentMode === 'crop' || currentMode === 'mask') && selectionRect && rectAnchor) {
      const x = Math.min(pt.x, rectAnchor.x)
      const y = Math.min(pt.y, rectAnchor.y)
      const w = Math.abs(pt.x - rectAnchor.x)
      const h = Math.abs(pt.y - rectAnchor.y)
      selectionRect.set({ left: x, top: y, width: w, height: h })
      fc.renderAll()
    }
  })

  fc.on('mouse:up', () => {
    if (currentMode === 'eraser' && eraserDown) {
      eraserDown = false
      const dataUrl = canvasEl.toDataURL('image/png')
      loadBackground(dataUrl)
    }
  })

  function applyEraserAt(x: number, y: number): void {
    const ctx = canvasEl.getContext('2d')!
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    ctx.arc(x, y, eraserSize / 2, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  function rotate90(): void {
    saveToUndoStack()
    const src = canvasEl
    const tmp = document.createElement('canvas')
    tmp.width = src.height
    tmp.height = src.width
    const ctx = tmp.getContext('2d')!
    ctx.translate(tmp.width / 2, tmp.height / 2)
    ctx.rotate(Math.PI / 2)
    ctx.drawImage(src, -src.width / 2, -src.height / 2)
    loadBackground(tmp.toDataURL('image/png'))
  }

  function applyCrop(): void {
    if (!selectionRect) return
    const left = selectionRect.left ?? 0
    const top = selectionRect.top ?? 0
    const width = selectionRect.width ?? 0
    const height = selectionRect.height ?? 0
    if (width < 5 || height < 5) return
    saveToUndoStack()
    const tmp = document.createElement('canvas')
    tmp.width = width
    tmp.height = height
    tmp.getContext('2d')!.drawImage(canvasEl, left, top, width, height, 0, 0, width, height)
    loadBackground(tmp.toDataURL('image/png'))
  }

  function applyMask(): void {
    if (!selectionRect) return
    const left = selectionRect.left ?? 0
    const top = selectionRect.top ?? 0
    const width = selectionRect.width ?? 0
    const height = selectionRect.height ?? 0
    if (width < 5 || height < 5) return
    saveToUndoStack()
    const ctx = canvasEl.getContext('2d')!
    ctx.fillStyle = '#000000'
    ctx.fillRect(left, top, width, height)
    const dataUrl = canvasEl.toDataURL('image/png')
    loadBackground(dataUrl)
  }

  function restoreState(dataUrl: string): void {
    loadBackground(dataUrl).then(() => onHistoryChange())
  }

  function exportPNG(): string {
    const canvas = canvasEl
    const ctx = canvas.getContext('2d')!
    const { width, height } = canvas
    const imageData = ctx.getImageData(0, 0, width, height)
    const px = imageData.data
    let minX = width, maxX = 0, minY = height, maxY = 0
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (px[(y * width + x) * 4 + 3] > 0) {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    if (maxX < minX) return canvas.toDataURL('image/png')
    const w = maxX - minX + 1
    const h = maxY - minY + 1
    const tmp = document.createElement('canvas')
    tmp.width = w
    tmp.height = h
    tmp.getContext('2d')!.drawImage(canvas, minX, minY, w, h, 0, 0, w, h)
    return tmp.toDataURL('image/png')
  }

  return {
    setMode(mode) {
      currentMode = mode
      if (selectionRect && mode !== 'crop' && mode !== 'mask') {
        fc.remove(selectionRect)
        selectionRect = null
        fc.renderAll()
      }
    },
    getMode() { return currentMode },
    rotate90,
    applyCrop,
    applyMask,
    setEraserSize(size) { eraserSize = size },
    undo() {
      if (undoStack.length === 0) return
      redoStack.push(canvasEl.toDataURL('image/png'))
      const prev = undoStack.pop()!
      restoreState(prev)
    },
    redo() {
      if (redoStack.length === 0) return
      undoStack.push(canvasEl.toDataURL('image/png'))
      const next = redoStack.pop()!
      restoreState(next)
    },
    canUndo() { return undoStack.length > 0 },
    canRedo() { return redoStack.length > 0 },
    exportPNG,
    destroy() { fc.dispose() },
  }
}
