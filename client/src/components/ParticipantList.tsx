interface Participant {
  nickname: string
  color: string
}

interface Props {
  participants: Record<string, Participant>
}

export default function ParticipantList({ participants }: Props) {
  const entries = Object.entries(participants)

  return (
    <div style={styles.container}>
      <h3 style={styles.heading}>참가자 {entries.length}명</h3>
      <ul style={styles.list}>
        {entries.map(([id, p]) => (
          <li key={id} style={styles.item}>
            <span style={{ ...styles.dot, background: p.color }} />
            <span style={{ color: p.color, fontWeight: 'bold' }}>{p.nickname}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const styles = {
  container: {
    width: '160px',
    minWidth: '160px',
    padding: '1rem 0.75rem',
    borderRight: '1px solid #000000',
    overflowY: 'auto' as const,
  },
  heading: {
    margin: '0 0 0.75rem 0',
    fontSize: '0.85rem',
    fontWeight: 'bold' as const,
    color: '#000000',
    borderBottom: '1px solid #000000',
    paddingBottom: '0.4rem',
  },
  list: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '0.5rem',
  },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.4rem',
    fontSize: '0.9rem',
  },
  dot: {
    width: '10px',
    height: '10px',
    borderRadius: '50%',
    flexShrink: 0,
    border: '1px solid #00000033',
  },
}
