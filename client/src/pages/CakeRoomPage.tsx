import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'

const SESSION_KEY_NICKNAME = 'user_nickname'

export default function CakeRoomPage() {
  const navigate = useNavigate()
  const { code } = useParams<{ code: string }>()

  useEffect(() => {
    const nickname = sessionStorage.getItem(SESSION_KEY_NICKNAME)
    if (!nickname) {
      navigate('/nickname', { replace: true, state: { targetCode: code } })
    }
  }, [code, navigate])

  return <div>CakeRoomPage (step 5에서 구현)</div>
}
