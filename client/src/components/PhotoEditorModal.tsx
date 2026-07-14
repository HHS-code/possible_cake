import { useEffect, useRef, useState, useCallback } from 'react'
import { initEditor } from '../lib/imageEditor'
import type { EditorMode, EditorHandle, EraserShape } from '../lib/imageEditor'

interface Props {
  imageDataUrl: string
  onSave: (editedDataUrl: string) => void
  onClose: () => void
}

const MODES: { mode: EditorMode; label: string; icon: string; title: string }[] = [
  { mode: 'select', label: '이동', icon: '✥', title: '이동/보기 전용 (드래그 없음)' },
  { mode: 'crop', label: '자르기', icon: '✂', title: '영역을 드래그해 선택한 뒤 자르기' },
  { mode: 'eraser', label: '지우개', icon: '◉', title: '문지른 부분이 투명해집니다' },
]

export default function PhotoEditorModal({ imageDataUrl, onSave, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const editorRef = useRef<EditorHandle | null>(null)
  const [mode, setMode] = useState<EditorMode>('select')
  const [eraserSize, setEraserSize] = useState(20)
  const [eraserShape, setEraserShapeState] = useState<EraserShape>('circle')
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [hasSelection, setHasSelection] = useState(false)

  const updateHistory = useCallback(() => {
    const ed = editorRef.current
    if (!ed) return
    setCanUndo(ed.canUndo())
    setCanRedo(ed.canRedo())
  }, [])

  const updateSelection = useCallback(() => {
    const ed = editorRef.current
    if (!ed) return
    setHasSelection(ed.hasSelection())
  }, [])

  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const editor = initEditor(el, imageDataUrl, updateHistory, updateSelection)
    editorRef.current = editor
    return () => {
      editor.destroy()
      editorRef.current = null
    }
  }, [imageDataUrl, updateHistory, updateSelection])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent): void {
      if (mode !== 'crop') return
      if (e.key === 'Enter') {
        editorRef.current?.applyCrop()
        updateHistory()
        updateSelection()
      } else if (e.key === 'Escape') {
        editorRef.current?.cancelSelection()
        updateSelection()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mode, updateHistory, updateSelection])

  function handleModeChange(m: EditorMode): void {
    setMode(m)
    editorRef.current?.setMode(m)
    updateSelection()
  }

  function handleRotate(): void {
    editorRef.current?.rotate90()
    updateHistory()
  }

  function handleApplyCrop(): void {
    editorRef.current?.applyCrop()
    updateHistory()
    updateSelection()
  }

  function handleCancelSelection(): void {
    editorRef.current?.cancelSelection()
    updateSelection()
  }

  function handleUndo(): void {
    editorRef.current?.undo()
    updateSelection()
  }

  function handleRedo(): void {
    editorRef.current?.redo()
    updateSelection()
  }

  function handleEraserSizeChange(e: React.ChangeEvent<HTMLInputElement>): void {
    const size = Number(e.target.value)
    setEraserSize(size)
    editorRef.current?.setEraserSize(size)
  }

  function handleEraserShapeChange(shape: EraserShape): void {
    setEraserShapeState(shape)
    editorRef.current?.setEraserShape(shape)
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
            {MODES.map(({ mode: m, label, icon, title }) => (
              <button
                key={m}
                type="button"
                title={title}
                style={mode === m ? styles.activeBtn : styles.btn}
                onClick={() => handleModeChange(m)}
              >
                <span aria-hidden style={styles.icon}>{icon}</span>
                {label}
              </button>
            ))}
            <button type="button" title="시계 방향으로 90도 회전" style={styles.btn} onClick={handleRotate}>
              <span aria-hidden style={styles.icon}>{'↻'}</span>
              회전
            </button>
          </div>

          <div style={styles.historyGroup}>
            <button type="button" title="실행취소" style={styles.iconOnlyBtn} disabled={!canUndo} onClick={handleUndo}>
              {'↶'}
            </button>
            <button type="button" title="다시실행" style={styles.iconOnlyBtn} disabled={!canRedo} onClick={handleRedo}>
              {'↷'}
            </button>
          </div>
        </div>

        {mode === 'crop' && (
          <div style={styles.subToolbar}>
            <span style={styles.hint}>영역을 드래그해서 선택한 뒤 자르기를 누르세요 (Enter로도 적용됩니다)</span>
            <button type="button" style={styles.primaryBtn} disabled={!hasSelection} onClick={handleApplyCrop}>
              자르기
            </button>
            <button type="button" style={styles.btn} disabled={!hasSelection} onClick={handleCancelSelection}>
              선택 취소
            </button>
          </div>
        )}

        {mode === 'eraser' && (
          <div style={styles.subToolbar}>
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
            <div style={styles.shapeGroup}>
              <button
                type="button"
                title="원형 지우개"
                style={eraserShape === 'circle' ? styles.activeShapeBtn : styles.shapeBtn}
                onClick={() => handleEraserShapeChange('circle')}
              >
                <span style={styles.circleIcon} />
              </button>
              <button
                type="button"
                title="사각형 지우개"
                style={eraserShape === 'square' ? styles.activeShapeBtn : styles.shapeBtn}
                onClick={() => handleEraserShapeChange('square')}
              >
                <span style={styles.squareIcon} />
              </button>
            </div>
          </div>
        )}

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
    gap: '0.6rem',
    padding: '1rem',
    maxWidth: '680px',
    width: '100%',
  },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    gap: '0.5rem',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  },
  subToolbar: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    gap: '0.75rem',
    alignItems: 'center',
    background: '#f5f5f5',
    padding: '0.5rem 0.75rem',
  },
  hint: {
    fontSize: '0.8rem',
    color: '#555555',
  },
  btn: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.35rem 0.7rem',
    border: '1px solid #000',
    background: '#fff',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  activeBtn: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0.35rem 0.7rem',
    border: '1px solid #000',
    background: '#000',
    color: '#fff',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  primaryBtn: {
    padding: '0.35rem 0.9rem',
    border: '1px solid #000',
    background: '#000',
    color: '#fff',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
  iconOnlyBtn: {
    width: '2.1rem',
    height: '2.1rem',
    border: '1px solid #000',
    background: '#fff',
    cursor: 'pointer',
    fontSize: '1rem',
    lineHeight: 1,
  },
  icon: {
    fontSize: '0.95rem',
  },
  sliderLabel: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    fontSize: '0.85rem',
  },
  slider: {
    width: '120px',
  },
  shapeGroup: {
    display: 'flex',
    gap: '0.4rem',
  },
  shapeBtn: {
    width: '2.1rem',
    height: '2.1rem',
    border: '1px solid #999',
    background: '#fff',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeShapeBtn: {
    width: '2.1rem',
    height: '2.1rem',
    border: '2px solid #000',
    background: '#eeeeee',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleIcon: {
    width: '14px',
    height: '14px',
    borderRadius: '50%',
    background: '#000000',
    display: 'block',
  },
  squareIcon: {
    width: '14px',
    height: '14px',
    background: '#000000',
    display: 'block',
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
