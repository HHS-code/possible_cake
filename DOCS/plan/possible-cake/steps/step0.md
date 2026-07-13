# Step 0: server-room-state

## 읽을 파일
- DOCS/plan/possible-cake/PRD.md (특히 "In-scope", "성공 기준")
- DOCS/plan/possible-cake/ADR.md (ADR-5: 방 상태 저장 방식)
- DOCS/plan/possible-cake/architecture.md ("상태 스키마", "파일/모듈 구조")

## 배경
이 프로젝트는 "가능충 케이크" — 여러 사람이 사진을 케이크에 꽂아 꾸미는 실시간 협업 웹앱이다. 이 step은 서버의 핵심 상태 저장소(방 정보)만 만든다. HTTP/Socket.IO 연결은 다음 step(step1)에서 붙인다. 지금은 순수 로직만 만들고 테스트로 검증한다.

## 작업

`server/` 디렉터리를 새로 만들고 Node.js 프로젝트로 초기화한다 (`package.json`, Jest 테스트 설정 포함).

`server/src/roomStore.js` 작성. 요구되는 동작(시그니처는 예시이며 세부 인자명은 재량):

```js
// 방 생성. 6자리 영숫자 코드를 생성해 RoomState를 만들고 Map에 저장, 코드를 반환한다.
function createRoom(): string

// 코드로 방 상태를 조회한다. 없으면 null을 반환한다.
function getRoom(code: string): RoomState | null

// 참가자 추가. 방이 없으면 에러, 이미 10명이면 실패를 알리는 결과를 반환한다(예외를 던지지 않고
// { ok: false, reason: 'room-full' } 형태로 반환 — 서버 라우팅 레이어가 이걸로 분기해야 하므로).
// 참가자를 추가했다면 방의 삭제 타이머(있다면)를 취소한다.
function addParticipant(code: string, participantId: string, nickname: string, color: string): { ok: boolean, reason?: string }

// 참가자 제거. 제거 후 참가자가 0명이 되면 삭제 타이머를 시작한다(기본 24시간, 밀리초 상수로
// 분리해 테스트에서 override 가능하게 할 것).
function removeParticipant(code: string, participantId: string): void

// 꼬치 배치. placedAt에 현재 시각(ms)을 기록한다.
function placePhoto(code: string, photoId: string, ownerId: string, imageData: string, x: number, y: number, rotation: number): void

// 꼬치 이동. ownerId가 실제 소유자와 다르면 아무 일도 하지 않는다(무시, 에러 던지지 않음).
function movePhoto(code: string, photoId: string, requesterId: string, x: number, y: number): void

// 꼬치 삭제. ownerId가 실제 소유자와 다르면 아무 일도 하지 않는다.
function deletePhoto(code: string, photoId: string, requesterId: string): void
```

RoomState 구조는 architecture.md의 "상태 스키마" 섹션을 그대로 따른다(participants, placedPhotos, emptyTimer 포함).

모듈 전역에 `Map<roomCode, RoomState>` 하나를 두고 위 함수들이 이를 조작하는 형태로 구현한다(클래스로 감싸도 되고 클로저로 감싸도 됨 — 재량).

## AC
- `cd server && npm test` 통과.
- 최소한 다음 시나리오가 테스트로 존재하고 통과해야 한다:
  - 방 생성 후 `getRoom`으로 조회 가능
  - 참가자 10명 추가는 성공, 11번째는 `{ ok: false, reason: 'room-full' }`
  - 다른 사람 소유 꼬치를 `movePhoto`/`deletePhoto` 시도해도 상태가 변하지 않음
  - 마지막 참가자 제거 시 삭제 타이머가 걸리고, 타이머 만료 후 `getRoom`이 null을 반환 (타이머 시간은 테스트용으로 짧게 override 가능한 구조여야 함)

## 금지
- HTTP 서버나 Socket.IO를 이 step에서 붙이지 마라. 이유: step1의 범위이고, 지금 섞으면 step1 검증이 이 step 실패와 뒤섞여 원인 추적이 어려워진다.
- DB나 파일 영속성을 추가하지 마라. 이유: ADR-5에서 In-memory만 쓰기로 결정했다.
