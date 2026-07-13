async function createRoom(): Promise<string> {
  const res = await fetch('/api/rooms', { method: 'POST' })
  if (!res.ok) {
    throw new Error(`방 생성 실패: ${res.status}`)
  }
  const data: { code: string } = await res.json()
  return data.code
}

export { createRoom }
