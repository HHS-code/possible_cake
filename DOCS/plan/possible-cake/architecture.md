# Architecture — 가능충 케이크

## 컴포넌트 개요

```
client/ (React + Vite, SPA)
├── LandingPage        — 제목 + start 버튼
├── PhotoPrepPage       — 업로드 버튼 + 사진 목록(그리드) + 편집 팝업 트리거
│   └── PhotoEditorModal — Fabric.js 캔버스: 회전/자르기/마스킹/누끼따기/undo/redo/저장
├── NicknamePage        — 닉네임 입력 + 색상 선택 + [방 생성]/[방 입장] 버튼
├── RoomJoinForm         — 방코드 입력 (또는 /room/:code 로 직접 진입)
└── CakeRoomPage         — 케이크 화면
    ├── ParticipantList (좌측)      — 방 참가자 닉네임 + 색상
    ├── CakeCanvas (중앙)           — 3단 케이크 + 배치된 꼬치들 (Fabric.js 캔버스)
    ├── PhotoTray (하단)            — 내 편집된 사진 꼬치 목록, 드래그 소스
    └── SaveButtons (좌측 상단)     — PNG 저장 / GIF 저장

server/ (Node.js + Express + Socket.IO)
├── roomStore.js         — In-memory Map<roomCode, RoomState>, 자동 삭제 타이머
├── roomSocketHandlers.js — join/leave, place-photo, move-photo, delete-photo 이벤트
└── app.js               — Express 정적 서빙 + Socket.IO 서버 부트스트랩
```

## 데이터 흐름

### 1. 사진 준비 단계 (로컬, 서버 통신 없음)
- 사용자가 업로드한 이미지는 브라우저 메모리(File → base64/Blob URL)에만 존재.
- 편집 팝업에서 Fabric.js 캔버스로 편집 → 저장 시 최종 이미지를 base64 PNG(투명 배경 지원)로 직렬화해 `PhotoPrepPage`의 로컬 상태(사진 목록)에 추가.
- 이 단계에서는 서버에 아무것도 전송하지 않음(PRD: 방 진입 전까지 공유 안 됨).

### 2. 방 생성/입장
- **방 생성**: 클라이언트가 `POST /api/rooms` 요청 → 서버가 랜덤 방코드(예: 6자 영숫자) 생성, `RoomState` 초기화(참가자 0명) → 코드/URL 응답.
- **방 입장**: 클라이언트가 Socket.IO로 `join-room { roomCode, nickname, color }` emit.
  - 서버가 방 존재 여부 확인, 현재 인원 10명 미만인지 확인.
  - 정원 초과 시 `join-rejected` 응답, 클라이언트는 에러 표시.
  - 성공 시 소켓을 해당 room에 join, 참가자 목록에 추가, `room-state`(현재 참가자 목록 + 배치된 꼬치 전체)를 신규 입장자에게 전송, 나머지 참가자에게는 `participant-joined` 브로드캐스트.

### 3. 케이크 데코 (실시간)
- 사용자가 `PhotoTray`에서 꼬치를 `CakeCanvas`로 드래그&드롭 → 로컬 캔버스에 즉시 반영(낙관적 UI) + `place-photo { photoId, x, y, rotation, imageData, ownerId }` emit.
- 서버는 해당 이벤트를 `RoomState.placedPhotos`에 추가하고, **배치 시각(timestamp)을 함께 기록**(GIF 타임랩스용) → 같은 room의 다른 소켓들에 `photo-placed` 브로드캐스트.
- 이동: 소유자가 자기 꼬치를 드래그 → `move-photo { photoId, x, y }` emit → 서버가 위치 갱신 후 브로드캐스트. 서버는 `ownerId` 일치 여부만 검증(다른 사람 꼬치 이동 요청은 무시).
- 삭제: 소유자가 삭제 → `delete-photo { photoId }` → 서버 상태에서 제거 후 브로드캐스트.
- 겹침/충돌 처리 없음(ADR-3, PRD 합의: 자유 배치, 서버는 그대로 전달만).

### 4. 퇴장 및 방 삭제
- 소켓 disconnect 시 서버가 참가자 목록에서 제거, 나머지에 `participant-left` 브로드캐스트.
- 참가자 수가 0이 되면 방에 삭제 타이머(기본 24시간) 시작. 그 안에 누군가 재입장하면 타이머 취소.
- 타이머 만료 시 `RoomState`를 Map에서 제거.

### 5. PNG/GIF 저장
- **PNG**: 클라이언트가 `CakeCanvas`(케이크+꼬치만 그려진 캔버스)를 `canvas.toDataURL('image/png')`로 export → 브라우저 다운로드. 서버 통신 없음.
- **GIF**: 클라이언트가 서버에 현재 방의 `placedPhotos`(이미지 데이터 + 배치 시각 + 좌표) 스냅샷을 요청(`GET /api/rooms/:code/timeline` 또는 소켓 요청) → 배치 시각 순으로 정렬 → 프레임마다 꼬치를 하나씩 누적해 캔버스에 그리고 gif.js로 인코딩 → 다운로드.

## 상태 스키마 (서버, In-memory)

```
RoomState {
  code: string
  createdAt: number
  participants: Map<socketId, { nickname, color }>
  placedPhotos: Map<photoId, {
    ownerId: socketId,
    imageData: string,   // base64 PNG (편집 완료된 꼬치 이미지)
    x: number, y: number, rotation: number,
    placedAt: number      // GIF 타임랩스 정렬 기준
  }>
  emptyTimer: TimeoutHandle | null   // 마지막 참가자 퇴장 후 삭제 타이머
}
```

## 파일/모듈 구조 (제안)

```
possible_cake/
├── client/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── LandingPage.tsx
│   │   │   ├── PhotoPrepPage.tsx
│   │   │   ├── NicknamePage.tsx
│   │   │   └── CakeRoomPage.tsx
│   │   ├── components/
│   │   │   ├── PhotoEditorModal.tsx
│   │   │   ├── PhotoTray.tsx
│   │   │   ├── ParticipantList.tsx
│   │   │   ├── CakeCanvas.tsx
│   │   │   └── SaveButtons.tsx
│   │   ├── lib/
│   │   │   ├── socket.ts        — Socket.IO 클라이언트 초기화
│   │   │   ├── gifExport.ts     — gif.js 래핑
│   │   │   └── imageEditor.ts   — Fabric.js 헬퍼(회전/자르기/누끼따기)
│   │   └── App.tsx              — 라우팅(/  /prep  /nickname  /room/:code)
│   └── vite.config.ts
├── server/
│   ├── src/
│   │   ├── app.js
│   │   ├── roomStore.js
│   │   ├── roomSocketHandlers.js
│   │   └── roomHttpRoutes.js    — POST /api/rooms, GET /api/rooms/:code/timeline
│   └── package.json
└── DOCS/plan/possible-cake/     — 본 계획 문서
```

## 정원 초과 처리 (PRD 성공 기준 관련)

- 서버가 `join-room` 처리 시 `participants.size >= 10`이면 join을 거부하고 `join-rejected { reason: 'room-full' }` 전송.
- 클라이언트는 이를 받아 "방이 가득 찼습니다" 안내 후 방 입장 화면으로 돌려보냄.
