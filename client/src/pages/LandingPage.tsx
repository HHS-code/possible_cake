import { useNavigate } from 'react-router-dom'

const styles = {
  page: {
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '100vh',
    background: '#ffffff',
  },
  title: {
    fontFamily: 'Batang, "궁서", "GungsuhChe", serif',
    fontSize: '4rem',
    color: '#000000',
    margin: '0 0 2rem 0',
  },
  button: {
    fontFamily: 'inherit',
    fontSize: '1.25rem',
    padding: '0.75rem 2.5rem',
    background: '#000000',
    color: '#ffffff',
    border: 'none',
    cursor: 'pointer',
  },
}

export default function LandingPage() {
  const navigate = useNavigate()

  function goToPrep() {
    navigate('/prep')
  }

  return (
    <div style={styles.page}>
      <h1 style={styles.title}>가능충 케이크</h1>
      <button style={styles.button} type="button" onClick={goToPrep}>
        start
      </button>
    </div>
  )
}
