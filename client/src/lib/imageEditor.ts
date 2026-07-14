import { fabric } from 'fabric'

export type EditorMode = 'select' | 'crop' | 'eraser'
export type EraserShape = 'circle' | 'square'

export interface EditorHandle {
  setMode(mode: EditorMode): void
  getMode(): EditorMode
  rotate90(): void
  applyCrop(): void
  cancelSelection(): void
  hasSelection(): boolean
  setEraserSize(size: number): void
  setEraserShape(shape: EraserShape): void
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
  onHistoryChange: () => void,
  onSelectionChange: () => void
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
  let eraserShape: EraserShape = 'circle'
  let eraserDown = false
  let selectionRect: fabric.Rect | null = null
  let rectAnchor: { x: number; y: number } | null = null
  // 원본 이미지를 오프스크린 캔버스로 항상 별도로 들고 있는다. 두 가지 이유:
  // 1) 화면에 fit되어 그려진 캔버스(여백 포함) 자체를 원본 삼으면 회전/크롭마다
  //    여백까지 다시 스케일링되어 사진이 점점 작아진다.
  // 2) HTMLImageElement + onload(비동기)로 갱신하면, 지우개로 캔버스를 수정한
  //    직후 바로 다른 모드로 전환했을 때 onload가 끝나기 전이라 갱신 이전
  //    상태가 쓰이는 경쟁 상태가 생긴다(지우개 흔적이 잠깐 사라졌다 나중에
  //    되살아나는 버그의 원인). 캔버스는 동기적으로 그릴 수 있어 이 문제가 없다.
  let sourceCanvas: HTMLCanvasElement | null = null

  function sourceCanvasToDataURL(): string {
    if (!sourceCanvas) return canvasEl.toDataURL('image/png')
    return sourceCanvas.toDataURL('image/png')
  }

  function saveToUndoStack(): void {
    undoStack.push(sourceCanvasToDataURL())
    redoStack.length = 0
    onHistoryChange()
  }

  // 이미지를 캔버스 안에 표시할 배율. 원본이 캔버스보다 작으면 확대하지 않고
  // 등배(1배)로 그린다 — "자르기 후 잘린 부분이 화면 가득 확대되어 보이는" 것을
  // 막기 위해, 축소만 허용하고 확대는 하지 않는다.
  function fitScale(width: number, height: number): number {
    return Math.min(CANVAS_W / width, CANVAS_H / height, 1)
  }

  function drawSourceFitted(): void {
    if (!sourceCanvas) return
    const scale = fitScale(sourceCanvas.width, sourceCanvas.height)
    const left = (CANVAS_W - sourceCanvas.width * scale) / 2
    const top = (CANVAS_H - sourceCanvas.height * scale) / 2
    // fabric.Image는 매번 새로 만들지 않고, 같은 sourceCanvas 엘리먼트를 계속
    // 재사용해 setElement로 최신 픽셀만 반영한다(캔버스는 mutable하므로 매
    // 프레임 새 이미지를 만들 필요가 없다).
    fc.clear()
    selectionRect = null
    const fImg = new fabric.Image(sourceCanvas, {
      left,
      top,
      scaleX: scale,
      scaleY: scale,
      selectable: false,
      evented: false,
      originX: 'left',
      originY: 'top',
    })
    fc.add(fImg)
    fc.sendToBack(fImg)
    fc.renderAll()
  }

  // dataURL(또는 기존 sourceCanvas) 기준으로 sourceCanvas를 다시 만들고 그린다.
  // Image.onload를 거치지만, 이 시점 이후의 모든 조작(지우개 등)은 sourceCanvas에
  // 직접 동기적으로 반영되므로 이후의 경쟁 상태는 없다.
  function loadSourceImage(dataUrl: string): Promise<void> {
    return new Promise((resolve) => {
      const imgEl = new Image()
      imgEl.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = imgEl.naturalWidth
        canvas.height = imgEl.naturalHeight
        canvas.getContext('2d')!.drawImage(imgEl, 0, 0)
        sourceCanvas = canvas
        drawSourceFitted()
        resolve()
      }
      imgEl.src = dataUrl
    })
  }

  loadSourceImage(imageDataUrl)

  let drawingSelection = false

  fc.on('mouse:down', (e: fabric.IEvent<MouseEvent>) => {
    if (!e.e) return

    if (currentMode === 'eraser') {
      const pt = fc.getPointer(e.e)
      if (!eraserDown) {
        saveToUndoStack()
      }
      eraserDown = true
      applyEraserAt(pt.x, pt.y)
      return
    }

    if (currentMode === 'crop') {
      // 이미 그려둔 선택 박스(또는 그 리사이즈 핸들)를 클릭한 거라면 그림판처럼
      // 새로 그리지 않는다 — Fabric이 자체적으로 이동/리사이즈를 처리하게 둔다.
      if (e.target && e.target === selectionRect) return

      const pt = fc.getPointer(e.e)
      if (selectionRect) {
        fc.remove(selectionRect)
      }
      drawingSelection = true
      rectAnchor = { x: pt.x, y: pt.y }
      selectionRect = new fabric.Rect({
        left: pt.x,
        top: pt.y,
        width: 0,
        height: 0,
        fill: 'rgba(0,0,0,0.08)',
        stroke: '#000000',
        strokeWidth: 1,
        strokeDashArray: [6, 4],
        selectable: false,
        evented: false,
      })
      fc.add(selectionRect)
      onSelectionChange()
    }
  })

  fc.on('mouse:move', (e: fabric.IEvent<MouseEvent>) => {
    if (!e.e) return

    if (currentMode === 'eraser' && eraserDown) {
      const pt = fc.getPointer(e.e)
      applyEraserAt(pt.x, pt.y)
      return
    }

    if (currentMode === 'crop' && drawingSelection && selectionRect && rectAnchor) {
      const pt = fc.getPointer(e.e)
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
      return
    }
    if (currentMode === 'crop' && drawingSelection) {
      drawingSelection = false
      rectAnchor = null
      // 박스를 다 그렸으면, 그림판처럼 안쪽을 드래그해 이동하거나 모서리
      // 핸들로 리사이즈할 수 있도록 selectable로 전환한다.
      if (selectionRect && (selectionRect.width ?? 0) >= 5 && (selectionRect.height ?? 0) >= 5) {
        selectionRect.set({
          selectable: true,
          evented: true,
          hasControls: true,
          hasBorders: true,
          lockRotation: true,
          fill: 'rgba(0,0,0,0.08)',
        })
        selectionRect.setControlsVisibility({ mtr: false })
        fc.setActiveObject(selectionRect)
        fc.renderAll()
      } else if (selectionRect) {
        fc.remove(selectionRect)
        selectionRect = null
      }
      onSelectionChange()
    }
  })

  // 화면 표시 좌표(x, y)를 sourceCanvas의 실제 픽셀 좌표로 변환해 그 위에
  // 직접, 동기적으로 지운다. 화면 캔버스에 그린 뒤 나중에 캡처하던 예전
  // 방식은 Image.onload가 끝나기 전 다른 조작이 끼어드는 경쟁 상태가 있었다.
  function applyEraserAt(displayX: number, displayY: number): void {
    if (!sourceCanvas) return
    const scale = fitScale(sourceCanvas.width, sourceCanvas.height)
    const offsetLeft = (CANVAS_W - sourceCanvas.width * scale) / 2
    const offsetTop = (CANVAS_H - sourceCanvas.height * scale) / 2
    const x = (displayX - offsetLeft) / scale
    const y = (displayY - offsetTop) / scale
    const radius = eraserSize / 2 / scale

    const ctx = sourceCanvas.getContext('2d')!
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.beginPath()
    if (eraserShape === 'circle') {
      ctx.arc(x, y, radius, 0, Math.PI * 2)
    } else {
      ctx.rect(x - radius, y - radius, radius * 2, radius * 2)
    }
    ctx.fill()
    ctx.restore()

    fc.getObjects().forEach((obj) => obj.set('dirty', true))
    fc.renderAll()
  }

  function rotate90(): void {
    if (!sourceCanvas) return
    saveToUndoStack()
    const src = sourceCanvas
    const tmp = document.createElement('canvas')
    tmp.width = src.height
    tmp.height = src.width
    const ctx = tmp.getContext('2d')!
    ctx.translate(tmp.width / 2, tmp.height / 2)
    ctx.rotate(Math.PI / 2)
    ctx.drawImage(src, -src.width / 2, -src.height / 2)
    loadSourceImage(tmp.toDataURL('image/png'))
  }

  // canvasEl 상의 선택 박스 좌표(캔버스 표시 좌표)를, 실제 원본 이미지가
  // 그려진 좌표계로 변환한다. drawSourceFitted가 스케일해 그리므로 역변환 필요.
  function selectionRectToSourceCoords(): { left: number; top: number; width: number; height: number } | null {
    if (!selectionRect || !sourceCanvas) return null
    const scale = fitScale(sourceCanvas.width, sourceCanvas.height)
    const offsetLeft = (CANVAS_W - sourceCanvas.width * scale) / 2
    const offsetTop = (CANVAS_H - sourceCanvas.height * scale) / 2
    // 리사이즈 핸들로 크기를 바꾸면 width/height가 아니라 scaleX/scaleY가
    // 바뀌므로, 실제 표시 크기는 getScaledWidth/Height로 읽어야 한다.
    const left = ((selectionRect.left ?? 0) - offsetLeft) / scale
    const top = ((selectionRect.top ?? 0) - offsetTop) / scale
    const width = selectionRect.getScaledWidth() / scale
    const height = selectionRect.getScaledHeight() / scale
    return { left, top, width, height }
  }

  function applyCrop(): void {
    const rect = selectionRectToSourceCoords()
    if (!rect || !sourceCanvas) return
    const { left, top, width, height } = rect
    if (width < 5 || height < 5) return
    saveToUndoStack()
    const tmp = document.createElement('canvas')
    tmp.width = width
    tmp.height = height
    tmp.getContext('2d')!.drawImage(sourceCanvas, left, top, width, height, 0, 0, width, height)
    selectionRect = null
    loadSourceImage(tmp.toDataURL('image/png'))
  }

  function cancelSelection(): void {
    if (!selectionRect) return
    fc.remove(selectionRect)
    selectionRect = null
    rectAnchor = null
    fc.renderAll()
    onSelectionChange()
  }

  function restoreState(dataUrl: string): void {
    loadSourceImage(dataUrl).then(() => onHistoryChange())
  }

  // sourceCanvas는 화면 표시용 여백(fit을 위한 레터박스) 없이 항상 실제
  // 편집 결과(지우개로 지워진 투명 영역 포함) 그대로다. 화면 캔버스를 다시
  // 스캔해 여백을 크롭할 필요 없이 sourceCanvas를 그대로 내보내면 된다.
  function exportPNG(): string {
    if (!sourceCanvas) return canvasEl.toDataURL('image/png')
    return sourceCanvas.toDataURL('image/png')
  }

  return {
    setMode(mode) {
      currentMode = mode
      if (selectionRect && mode !== 'crop') {
        fc.remove(selectionRect)
        selectionRect = null
        fc.renderAll()
        onSelectionChange()
      }
    },
    getMode() { return currentMode },
    rotate90,
    applyCrop,
    cancelSelection,
    hasSelection() { return selectionRect !== null },
    setEraserSize(size) { eraserSize = size },
    setEraserShape(shape) { eraserShape = shape },
    undo() {
      if (undoStack.length === 0) return
      redoStack.push(sourceCanvasToDataURL())
      const prev = undoStack.pop()!
      restoreState(prev)
    },
    redo() {
      if (redoStack.length === 0) return
      undoStack.push(sourceCanvasToDataURL())
      const next = redoStack.pop()!
      restoreState(next)
    },
    canUndo() { return undoStack.length > 0 },
    canRedo() { return redoStack.length > 0 },
    exportPNG,
    destroy() { fc.dispose() },
  }
}
