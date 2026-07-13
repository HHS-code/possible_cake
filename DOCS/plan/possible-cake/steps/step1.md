# Step 1: server-http-and-socket

## 읽을 파일
- DOCS/plan/possible-cake/PRD.md
- DOCS/plan/possible-cake/ADR.md (ADR-3: 실시간 동기화, ADR-4: 백엔드 런타임)
- DOCS/plan/possible-cake/architecture.md ("데이터 흐름" 2~4번, "파일/모듈 구조")
- server/src/roomStore.js (step0 산출물 — 이 step은 이 모듈을 그대로 사용한다. 함수를 다시 만들지 않는다)

## 배경
step0에서 방 상태를 다루는 순수 로직(`roomStore.js`)을 만들었다. 이번 step은 그 로직을 실제 네트워크(HTTP + WebSocket)에 연결해서, 여러 브라우저가 실제로 통신할 수 있게 만드는 단계다.

## 작업

`server/src/app.js` — Express 앱 + Socket.IO 서버 부트스트랩.

`server/src/roomHttpRoutes.js`:
```
POST /api/rooms
  → roomStore.createRoom() 호출, { code } 응답
```

`server/src/roomSocketHandlers.js` — Socket.IO 연결마다 다음 이벤트를 처리:

```
클라이언트 → 서버
  "join-room" { roomCode, nickname, color }
    → roomStore.addParticipant 호출
    → 실패(room-full 또는 방 없음) 시 "join-rejected" { reason } 을 요청한 소켓에만 emit
    → 성공 시:
        - 소켓을 Socket.IO room(roomCode)에 join
        - 요청한 소켓에 "room-state" { participants, placedPhotos } (현재 전체 상태) emit
        - 같은 room의 다른 소켓들에 "participant-joined" { participantId, nickname, color } broadcast

  "place-photo" { roomCode, photoId, imageData, x, y, rotation }
    → roomStore.placePhoto 호출 (ownerId는 소켓의 참가자 id)
    → 같은 room 전체(요청자 포함)에 "photo-placed" broadcast

  "move-photo" { roomCode, photoId, x, y }
    → roomStore.movePhoto 호출
    → 같은 room 전체에 "photo-moved" broadcast (소유자가 아니면 roomStore가 무시하므로 별도 검증 불필요)

  "delete-photo" { roomCode, photoId }
    → roomStore.deletePhoto 호출
    → 같은 room 전체에 "photo-deleted" { photoId } broadcast

연결 해제 (socket "disconnect" 이벤트)
    → roomStore.removeParticipant 호출
    → 같은 room 나머지에 "participant-left" { participantId } broadcast
```

참가자 id는 Socket.IO의 `socket.id`를 그대로 사용해도 된다(재량).

정적 파일 서빙: `server/src/app.js`가 프로덕션 빌드 시 `client/dist`를 정적으로 서빙하도록 구성한다(단, 이 step에서는 client가 아직 없으므로 폴더 존재 여부와 무관하게 동작하게만 — 즉 없으면 그냥 API/소켓만 응답).

## AC
- `cd server && npm test` 통과.
- 최소한 다음을 검증하는 통합 테스트가 있어야 한다 (Socket.IO 클라이언트 라이브러리로 실제 소켓 연결을 맺어 테스트):
  - `POST /api/rooms` 호출 시 6자리 코드가 응답에 포함됨
  - 소켓 A가 join-room 성공 시 room-state를 받음
  - 소켓 A가 place-photo emit 시, 같은 room에 있는 소켓 B가 photo-placed를 수신함
  - 정원 10명 초과 시 11번째 소켓이 join-rejected { reason: 'room-full' }을 받음

## 금지
- 프론트엔드 코드를 이 step에서 만들지 마라. 이유: step2부터가 client 범위다.
- roomStore.js의 함수 시그니처를 바꾸지 마라. 바꿔야 할 이유가 생기면 멈추고 사람에게 보고해라(자기완결 규칙에 따라 이 step 산출물의 report에 "아직 안 된 것"으로 명시).
