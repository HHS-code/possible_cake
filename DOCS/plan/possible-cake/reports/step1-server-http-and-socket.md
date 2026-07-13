# Step 1: HTTP API와 실시간 소켓 서버 연결

## 이 단계를 왜 했나?

step 0에서 "방 만들기 / 참가자 추가 / 사진 배치" 같은 핵심 로직을 코드로 만들었다. 그런데 그 코드는 서버 메모리 안에만 있는 함수 묶음일 뿐 — 브라우저에서 요청을 보내면 아무것도 받지 못한다.

이 단계의 목표는 딱 하나다. **그 로직을 실제 네트워크에 꽂는 것.** 방을 만드는 HTTP 요청을 받을 수 있게, 그리고 꼬치 배치·이동을 실시간으로 여러 브라우저에 퍼뜨릴 수 있게.

## 무엇을 만들었나?

세 개의 파일을 새로 만들었다.

- **app.js**: 서버를 부팅하는 파일. Express(HTTP 요청 처리기)와 Socket.IO(실시간 통신 처리기)를 하나의 HTTP 서버에 묶어 돌린다. `client/dist` 폴더가 있으면 거기서 프론트엔드 파일도 함께 내보낸다(이 단계에선 아직 없으므로 그냥 API만 응답).

- **roomHttpRoutes.js**: HTTP로 들어오는 요청을 처리한다. 지금은 방 생성 하나뿐.
  ```
  POST /api/rooms  →  방 코드 6자리 발급 후 { code: "AB12CD" } 응답
  ```

- **roomSocketHandlers.js**: 실시간 이벤트를 처리한다. 브라우저가 연결을 맺으면 이 파일이 해당 연결의 이벤트를 받는다.

## 데이터가 어떻게 흐르나?

### 방 만들기 (HTTP)

```
브라우저                         서버
  |                               |
  |-- POST /api/rooms ----------->|
  |                               | createRoom() → "AB12CD"
  |<--- { code: "AB12CD" } -------|
```

브라우저가 버튼을 누르면 서버에 POST 요청 하나를 보낸다. 서버는 6자리 코드를 만들어서 바로 돌려준다. 이 코드가 방의 고유 번호다.

---

### 방 입장 & 실시간 동기화 (Socket.IO)

Socket.IO는 일반 HTTP와 다르다. 일반 HTTP는 요청-응답 한 번이면 끝이지만, Socket.IO는 브라우저와 서버 사이에 **연결을 계속 열어두고** 언제든 양방향으로 메시지를 주고받는다(전화 통화처럼).

```
브라우저 A               서버                   브라우저 B
   |                      |                        |
   |-- join-room -------->|                        |
   |                      |-- room-state -------->A|   (현재 방 상태 전달)
   |                      |                        |
   |                   B가 입장                    |
   |                      |<------- join-room -----B|
   |                      |-- room-state -------->B|
   |<-- participant-joined|                        |   (A에게 B가 들어왔다고 알림)
   |                      |                        |
   A가 꼬치 배치           |                        |
   |-- place-photo ------>|                        |
   |                      |-- photo-placed ------>A|   (A 포함 방 전체에 브로드캐스트)
   |                      |-- photo-placed ------>B|
```

숫자 예시: 방 코드 "AB12CD"로 10명이 접속해 있을 때 참가자 A가 꼬치 하나를 x=150, y=200 위치에 올리면, 서버가 그 정보를 받아 저장하고 나머지 9명 모두에게 `photo-placed` 메시지를 한꺼번에 보낸다.

---

### 정원 초과 처리

11번째 사람이 `join-room`을 보내면 서버가 `join-rejected { reason: "room-full" }` 메시지를 그 사람한테만 보낸다. 방 안의 나머지 10명에게는 아무 메시지도 가지 않는다.

## 쉽게 말하면

step 0은 케이크 가게의 **주문 장부**를 만들었다. 이 단계는 그 장부를 사용하는 **카운터(HTTP)** 와 **무전기(Socket.IO)** 를 설치한 것이다. 카운터에서 방 번호를 발급받고, 무전기로 실시간 배치 상황을 방 안 모든 사람에게 동시에 전달한다.

## 만든 파일

| 파일 | 역할 |
|------|------|
| `server/src/app.js` | 서버 부팅: Express + Socket.IO 조립, 포트 3000으로 시작 |
| `server/src/roomHttpRoutes.js` | HTTP 라우트: POST /api/rooms |
| `server/src/roomSocketHandlers.js` | 소켓 이벤트 핸들러 5종 (join/place/move/delete/disconnect) |
| `server/src/__tests__/integration.test.js` | 실제 네트워크 연결을 맺어 동작을 검증하는 통합 테스트 |

## 제대로 됐는지 어떻게 확인했나?

AC(Acceptance Criteria) 4가지를 실제 소켓 연결로 검증했다.

```
PASS src/__tests__/roomStore.test.js  (17개 — step 0 기존 테스트, 모두 유지)
PASS src/__tests__/integration.test.js (4개 — 이 단계 신규)

  POST /api/rooms
    ✓ 방 생성 시 6자리 영숫자 코드가 응답에 포함된다

  Socket.IO 통합
    ✓ 소켓 A가 join-room 성공 시 room-state를 받는다
    ✓ 소켓 A가 place-photo emit 시 같은 방의 소켓 B가 photo-placed를 수신한다
    ✓ 11번째 참가자가 join-room 시 join-rejected { reason: room-full }을 받는다

Tests: 21 passed, 21 total
```

통합 테스트는 실제로 포트를 열고 소켓 클라이언트 라이브러리로 연결을 맺어 테스트했다. HTTP 목(mock)이나 소켓 목 없이, 코드가 실제 네트워크에서 동작하는 방식 그대로 검증한 것이다.

## 전체 그림에서 지금 어디?

```
[step 0] 방 상태 로직 (roomStore)         ✓ 완료
[step 1] HTTP API + Socket.IO 서버        ✓ 완료  ← 지금 여기
[step 2] 클라이언트 뼈대 + 랜딩 페이지    ○ 다음
[step 3] 사진 업로드 & 편집 팝업
[step 4] 닉네임 입력 & 방 생성/입장
[step 5] 케이크 화면 (실시간 배치)
[step 6] PNG/GIF 저장
```

다음 step 2가 "클라이언트 뼈대 + 랜딩 페이지"인 이유: 서버가 준비됐으니 이제 브라우저 쪽에서 서버로 요청을 보낼 수 있는 React 앱 틀을 만들어야 한다. step 2는 Vite + React를 설정하고, `POST /api/rooms`를 실제로 호출하는 랜딩 화면까지 만드는 단계다.

## 아직 안 된 것 (솔직하게)

- `GET /api/rooms/:code/timeline` (GIF 타임랩스용) — 아키텍처 문서에 명시됐지만 이 step에서는 작업 범위 밖. step 6에서 구현 예정.
- move-photo / delete-photo 이벤트에 대한 통합 테스트 없음 — 이 단계의 AC에 포함되지 않아 생략. step 5 (케이크 화면)에서 end-to-end 검증이 이뤄질 예정.
- 프로덕션 배포 설정 (CORS 도메인 한정, 환경 변수 분리 등) — ADR-8 참고, 추후 배포 단계에서 확정.
