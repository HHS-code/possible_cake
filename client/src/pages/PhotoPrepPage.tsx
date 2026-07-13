import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import PhotoEditorModal from '../components/PhotoEditorModal'
import { usePhotos } from '../contexts/PhotoContext'

const MAX_PHOTOS = 30
const MAX_FILE_BYTES = 10 * 1024 * 1024
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/heic'])

export default function PhotoPrepPage() {
  const navigate = useNavigate()
  const { photos, addPhoto } = usePhotos()
  const [pendingDataUrl, setPendingDataUrl] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>): void {
    setErrorMsg(null)
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (!ACCEPTED_TYPES.has(file.type)) {
      setErrorMsg('JPG, PNG, HEIC 파일만 업로드할 수 있습니다.')
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setErrorMsg('파일 크기는 10MB 이하여야 합니다.')
      return
    }
    if (photos.length >= MAX_PHOTOS) {
      setErrorMsg('사진은 최대 30장까지 업로드할 수 있습니다.')
      return
    }

    const reader = new FileReader()
    reader.onload = (ev) => {
      setPendingDataUrl(ev.target?.result as string)
    }
    reader.readAsDataURL(file)
  }

  function handleSave(editedDataUrl: string): void {
    addPhoto(editedDataUrl)
    setPendingDataUrl(null)
  }

  const atLimit = photos.length >= MAX_PHOTOS

  return (
    <div style={styles.page}>
      <h2 style={styles.title}>사진 준비</h2>

      {errorMsg && <p style={styles.error}>{errorMsg}</p>}

      <input
        type="file"
        accept="image/jpeg,image/png,image/heic"
        ref={fileInputRef}
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

      <button
        type="button"
        style={atLimit ? styles.disabledBtn : styles.uploadBtn}
        disabled={atLimit}
        onClick={() => fileInputRef.current?.click()}
      >
        사진 업로드 ({photos.length}/{MAX_PHOTOS})
      </button>

      {photos.length > 0 && (
        <div style={styles.grid}>
          {photos.map((src, i) => (
            <img key={i} src={src} style={styles.thumbnail} alt={`사진 ${i + 1}`} />
          ))}
        </div>
      )}

      <button
        type="button"
        style={styles.nextBtn}
        onClick={() => navigate('/nickname')}
      >
        다음
      </button>

      {pendingDataUrl && (
        <PhotoEditorModal
          imageDataUrl={pendingDataUrl}
          onSave={handleSave}
          onClose={() => setPendingDataUrl(null)}
        />
      )}
    </div>
  )
}

const styles = {
  page: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    minHeight: '100vh',
    padding: '2rem 1rem',
    background: '#ffffff',
    gap: '1rem',
  },
  title: {
    fontFamily: 'Batang, "궁서", serif',
    fontSize: '2rem',
    margin: 0,
  },
  error: {
    color: '#cc0000',
    margin: 0,
    fontSize: '0.9rem',
  },
  uploadBtn: {
    padding: '0.6rem 1.5rem',
    background: '#000000',
    color: '#ffffff',
    border: 'none',
    cursor: 'pointer',
    fontSize: '1rem',
  },
  disabledBtn: {
    padding: '0.6rem 1.5rem',
    background: '#aaaaaa',
    color: '#ffffff',
    border: 'none',
    cursor: 'not-allowed',
    fontSize: '1rem',
  },
  grid: {
    display: 'flex',
    flexWrap: 'wrap' as const,
    gap: '0.5rem',
    justifyContent: 'flex-start',
    maxWidth: '660px',
    width: '100%',
  },
  thumbnail: {
    width: '100px',
    height: '100px',
    objectFit: 'cover' as const,
    border: '1px solid #cccccc',
  },
  nextBtn: {
    padding: '0.6rem 2rem',
    background: '#000000',
    color: '#ffffff',
    border: 'none',
    cursor: 'pointer',
    fontSize: '1rem',
    marginTop: '1rem',
  },
}
