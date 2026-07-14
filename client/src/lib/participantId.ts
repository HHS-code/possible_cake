const STORAGE_KEY_PREFIX = 'participant_id_'

// 같은 방에 새로고침/재접속해도 같은 사람으로 인식되도록, 소켓 ID 대신
// 브라우저에 영구 저장되는 참가자 ID를 방 코드별로 발급/재사용한다.
export function getOrCreateParticipantId(roomCode: string): string {
  const key = STORAGE_KEY_PREFIX + roomCode
  const existing = localStorage.getItem(key)
  if (existing) return existing

  const id = crypto.randomUUID()
  localStorage.setItem(key, id)
  return id
}
