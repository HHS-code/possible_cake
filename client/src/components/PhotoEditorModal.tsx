import { useEffect, useRef, useState, useCallback } from 'react'
import { initEditor } from '../lib/imageEditor'
import type { EditorMode, EditorHandle } from '../lib/imageEditor'

interface Props {
  imageDataUrl: string
  onSave: (editedDataUrl: string) => void
  onClose: () => void
}

const MODES: { mode: EditorMode; label: string }[] = [
  { mode: 'select', label: '선택' },
  { mode: 'crop', label: '자르기' },
  { mode: 'mask', label: '마스킹' },
  { mode: 'eraser', label: '누끼' },
]

export default function PhotoEditorModal({ imageDataUrl, onSave, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const editorRef = useRef<EditorHandle | null>(null)
  const [mode, setMode] = useState<EditorMode>('select')
  const [eraserSize, setEraserSize] = useState(20)
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)

  const updateHistory = useCallback(() => {
    const ed = editorRef.current
    if (!ed) return
    setCanUndo(ed.canUndo())
    setCanRedo(ed.canRedo())
  }, [])

  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const editor = initEditor(el, imageDataUrl, updateHistory)
    editorRef.current = editor
    return () => {
      editor.destroy()
      editorRef.current = null
    }
  }, [imageDataUrl, updateHistory])

  function handleModeChange(m: EditorMode): void {
    setMode(m)
    editorRef.current?.setMode(m)
  }

  function handleRotate(): void {
    editorRef.current?.rotate90()
    updateHistory()
  }

  function handleApply(): void {
    if (mode === 'crop') editorRef.current?.applyCrop()
    if (mode === 'mask') editorRef.current?.applyMask()
    updateHistory()
  }

  function handleUndo(): void {
    editorRef.current?.undo()
  }

  function handleRedo(): void {
    editorRef.current?.redo()
  }

  function handleEraserSizeChange(e: React.ChangeEvent<HTMLInputElement>): void {
    const size = Number(e.target.value)
    setEraserSize(size)
    editorRef.current?.setEraserSize(size)
  }

  function handleSave(): void {
    const dataUrl = editorRef.current?.exportPNG()
    if (dataUrl) onSave(dataUrl)
  }

  return (
    <div style={styles.backdrop}>
      <div style={styles.modal}>
        <div style={styles.toolbar}>
          <div style={styles.modeGroup}>
            {MODES.map(({ mode: m, label }) => (
              <button
                key={m}
                type="button"
                style={mode === m ? styles.activeBtn : styles.btn}
                onClick={() => handleModeChange(m)}
              >
                {label}
              </button>
            ))}
          </div>
          <button type="button" style={styles.btn} onClick={handleRotate}>
            회전 90°
          </button>
          {(mode === 'crop' || mode === 'mask') && (
            <button type="button" style={styles.btn} onClick={handleApply}>
              적용
            </button>
          )}
          {mode === 'eraser' && (
            <label style={styles.sliderLabel}>
              지우개 크기: {eraserSize}
              <input
                type="range"
                min={5}
                max={80}
                value={eraserSize}
                onChange={handleEraserSizeChange}
                style={styles.slider}
              />
            </label>
          )}
          <div style={styles.historyGroup}>
            <button type="button" style={styles.btn} disabled={!canUndo} onClick={handleUndo}>
              실행취소
            </button>
            <button type="button" style={styles.btn} disabled={!canRedo} onClick={handleRedo}>
              다시실행
            </button>
          </div>
        </div>

        <div style={styles.canvasWrapper}>
          <canvas ref={canvasRef} />
        </div>

        <div style={styles.footerBtns}>
          <button type="button" style={styles.cancelBtn} onClick={onClose}>
            취소
          </button>
          <button type="button" style={styles.saveBtn} onClick={handleSave}>
            저장
          </button>
        </div>
      </div>
    </div>
  )
}

const styles = {
  backdrop: {
    position: 'fixed' as const,
    inset: 0,
    background: 'rgba(0,0,0,0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  modal: {
    background: '#ffffff',
    border: '2px solid #000000',
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '0.75rem',
    padding: '1rem',
    maxWidth: '680px',
    width: '100%',
  },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    gap: '0.5rem',
    alignItems: 'center',
    borderBottom: '1px solid #ccc',
    paddingBottom: '0.5rem',
  },
  modeGroup: {
    display: 'flex',
    gap: '0.25rem',
  },
  historyGroup: {
    display: 'flex',
    gap: '0.25rem',
    marginLeft: 'auto',
  },
  btn: {
    padding: '0.3rem 0.7rem',
    border: '1px solid #000',
    background: '#fff',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  activeBtn: {
    padding: '0.3rem 0.7rem',
    border: '1px solid #000',
    background: '#000',
    color: '#fff',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  sliderLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    fontSize: '0.85rem',
  },
  slider: {
    width: '100px',
  },
  canvasWrapper: {
    display: 'flex',
    justifyContent: 'center',
    background: '#e0e0e0',
  },
  footerBtns: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '0.5rem',
    paddingTop: '0.5rem',
    borderTop: '1px solid #ccc',
  },
  cancelBtn: {
    padding: '0.5rem 1.5rem',
    border: '1px solid #000',
    background: '#fff',
    cursor: 'pointer',
  },
  saveBtn: {
    padding: '0.5rem 1.5rem',
    border: '1px solid #000',
    background: '#000',
    color: '#fff',
    cursor: 'pointer',
  },
}
