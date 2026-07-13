import type { DragPhotoData } from './CakeCanvas'

interface Props {
  photos: string[]
  placedTrayIndices: number[]
}

export default function PhotoTray({ photos, placedTrayIndices }: Props) {
  const placedSet = new Set(placedTrayIndices)
  const unplacedPhotos = photos
    .map((imageData, index) => ({ imageData, index }))
    .filter(({ index }) => !placedSet.has(index))

  if (unplacedPhotos.length === 0 && photos.length === 0) {
    return (
      <div style={styles.tray}>
        <span style={styles.empty}>사진 준비 단계에서 사진을 추가하면 여기에 나타납니다.</span>
      </div>
    )
  }

  return (
    <div style={styles.tray}>
      {unplacedPhotos.length === 0 ? (
        <span style={styles.empty}>모든 꼬치를 케이크에 배치했습니다!</span>
      ) : (
        unplacedPhotos.map(({ imageData, index }) => (
          <SkewerItem key={index} imageData={imageData} trayIndex={index} />
        ))
      )}
    </div>
  )
}

interface SkewerItemProps {
  imageData: string
  trayIndex: number
}

function SkewerItem({ imageData, trayIndex }: SkewerItemProps) {
  function handleDragStart(e: React.DragEvent<HTMLDivElement>): void {
    const data: DragPhotoData = {
      photoId: `photo-${trayIndex}-${Date.now()}`,
      imageData,
      trayIndex,
    }
    e.dataTransfer.setData('text/plain', JSON.stringify(data))
    e.dataTransfer.effectAllowed = 'copy'
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      style={styles.skewer}
      title="드래그해서 케이크 위에 배치하세요"
    >
      <img src={imageData} alt={`꼬치 ${trayIndex + 1}`} style={styles.photo} />
      <div style={styles.stick} />
    </div>
  )
}

const styles = {
  tray: {
    height: '130px',
    borderTop: '2px solid #000000',
    background: '#f8f8f8',
    display: 'flex',
    alignItems: 'flex-end',
    gap: '0.5rem',
    padding: '0 1rem 0.5rem 1rem',
    overflowX: 'auto' as const,
    flexShrink: 0,
  },
  empty: {
    fontSize: '0.85rem',
    color: '#888888',
    alignSelf: 'center' as const,
  },
  skewer: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    cursor: 'grab',
    flexShrink: 0,
    userSelect: 'none' as const,
  },
  photo: {
    width: '70px',
    height: '70px',
    objectFit: 'cover' as const,
    border: '2px solid #000000',
    transform: 'rotate(-8deg)',
    background: '#ffffff',
  },
  stick: {
    width: '4px',
    height: '35px',
    background: '#333333',
    borderRadius: '2px',
  },
}
