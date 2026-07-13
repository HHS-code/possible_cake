import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { createRoom } from '../lib/api'

const SESSION_KEY_NICKNAME = 'user_nickname'
const SESSION_KEY_COLOR = 'user_color'

function saveUserToSession(nickname: string, color: string): void {
  sessionStorage.setItem(SESSION_KEY_NICKNAME, nickname)
  sessionStorage.setItem(SESSION_KEY_COLOR, color)
}

export default function NicknamePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const locationState = location.state as { targetCode?: string } | null

  const [nickname, setNickname] = useState('')
  const [color, setColor] = useState('#e57373')
  const [showJoinForm, setShowJoinForm] = useState(false)
  const [joinCode, setJoinCode] = useState('')
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (locationState?.targetCode) {
      setJoinCode(locationState.targetCode)
      setShowJoinForm(true)
    }
  }, [locationState?.targetCode])

  function validateNickname(): boolean {
    if (!nickname.trim()) {
      setError('닉네임을 입력해 주세요.')
      return false
    }
    return true
  }

  async function handleCreateRoom(): Promise<void> {
    if (!validateNickname()) return
    setError('')
    setCreating(true)
    try {
      const code = await createRoom()
      saveUserToSession(nickname.trim(), color)
      navigate(`/room/${code}`)
    } catch {
      setError('방 생성에 실패했습니다. 서버를 확인해 주세요.')
    } finally {
      setCreating(false)
    }
  }

  function handleShowJoinForm(): void {
    setShowJoinForm(true)
    setError('')
  }

  function handleJoinRoom(): void {
    if (!validateNickname()) return
    const code = joinCode.trim().toUpperCase()
    if (!code) {
      setError('방 코드를 입력해 주세요.')
      return
    }
    saveUserToSession(nickname.trim(), color)
    navigate(`/room/${code}`)
  }

  return (
    <div style={styles.page}>
      <h2 style={styles.title}>닉네임 입력</h2>

      <div style={styles.field}>
        <label style={styles.label} htmlFor="nickname">닉네임</label>
        <input
          id="nickname"
          type="text"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          style={styles.input}
          maxLength={20}
          placeholder="표시될 이름"
        />
      </div>

      <div style={styles.field}>
        <label style={styles.label} htmlFor="color">표시 색상</label>
        <input
          id="color"
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          style={styles.colorPicker}
        />
      </div>

      {error && <p style={styles.error}>{error}</p>}

      <div style={styles.buttonRow}>
        <button
          type="button"
          style={creating ? styles.disabledBtn : styles.primaryBtn}
          disabled={creating}
          onClick={handleCreateRoom}
        >
          {creating ? '생성 중...' : '가능충 케이크 방 생성'}
        </button>
        {!showJoinForm && (
          <button
            type="button"
            style={styles.secondaryBtn}
            onClick={handleShowJoinForm}
          >
            가능충 케이크 방 입장
          </button>
        )}
      </div>

      {showJoinForm && (
        <div style={styles.joinForm}>
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            style={styles.input}
            maxLength={10}
            placeholder="방 코드 입력"
          />
          <button
            type="button"
            style={styles.primaryBtn}
            onClick={handleJoinRoom}
          >
            확인
          </button>
        </div>
      )}
    </div>
  )
}

const styles = {
  page: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    background: '#ffffff',
    gap: '1.25rem',
    padding: '2rem 1rem',
  },
  title: {
    fontFamily: 'Batang, "궁서", serif',
    fontSize: '2rem',
    margin: 0,
  },
  field: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '0.4rem',
    width: '280px',
  },
  label: {
    fontSize: '0.9rem',
    color: '#333333',
  },
  input: {
    padding: '0.5rem 0.75rem',
    border: '1px solid #000000',
    fontSize: '1rem',
    outline: 'none',
    width: '100%',
  },
  colorPicker: {
    width: '48px',
    height: '36px',
    border: '1px solid #000000',
    padding: '0',
    cursor: 'pointer',
  },
  error: {
    color: '#cc0000',
    margin: 0,
    fontSize: '0.9rem',
  },
  buttonRow: {
    display: 'flex',
    gap: '0.75rem',
    flexWrap: 'wrap' as const,
    justifyContent: 'center',
  },
  primaryBtn: {
    padding: '0.6rem 1.5rem',
    background: '#000000',
    color: '#ffffff',
    border: 'none',
    cursor: 'pointer',
    fontSize: '1rem',
  },
  secondaryBtn: {
    padding: '0.6rem 1.5rem',
    background: '#ffffff',
    color: '#000000',
    border: '1px solid #000000',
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
  joinForm: {
    display: 'flex',
    gap: '0.5rem',
    alignItems: 'center',
    width: '280px',
  },
}
