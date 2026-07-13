# Step 4: client-nickname-and-room-entry

## 읽을 파일
- DOCS/plan/possible-cake/PRD.md (전체 플로우 3, 4번)
- DOCS/plan/possible-cake/architecture.md ("데이터 흐름" 2번: 방 생성/입장)
- client/src/pages/PhotoPrepPage.tsx, 사진 목록을 들고 있는 전역 상태(step3 산출물 — 그 상태를 그대로 이어받아 방 입장 후 step5로 전달한다)
- server/src/roomHttpRoutes.js, server/src/roomSocketHandlers.js (step1 산출물 — 이 step이 호출할 API/이벤트 계약)

## 배경
사진 준비(step3)까지 끝났다. 이제 닉네임을 입력하고 방을 만들거나 들어가는 화면을 만든다. 실제 소켓 연결과 케이크 화면 렌더링은 step5에서 하고, 이 step은 "방에 들어가기 직전까지"만 담당한다 — 단, 서버의 `POST /api/rooms`(방 생성) HTTP 호출은 이 step에서 실제로 연동한다.

## 작업

`client/src/pages/NicknamePage.tsx` (`/nickname` 경로, step2에서 placeholder였던 것을 교체):
- 닉네임 텍스트 입력
- 색상 선택(color picker) — PRD "디자인 원칙" 예외 항목이므로 자유 컬러 허용
- [가능충 케이크 방 생성] 버튼:
  - `POST /api/rooms` 호출 → 응답으로 받은 방 코드로 `/room/:code`로 이동
- [가능충 케이크 방 입장] 버튼:
  - 클릭 시 방코드 입력 폼을 보여줌(같은 화면 내 토글 또는 별도 섹션 — 재량)
  - 코드 입력 후 확인하면 `/room/:code`로 이동 (이 시점에는 방이 실제 존재하는지 검증하지 않는다 — 존재 여부/정원 검증은 step5에서 소켓 join-room 시 서버가 응답하는 join-rejected로 처리)
- 닉네임과 색상은 sessionStorage 또는 전역 상태로 저장해 `/room/:code` 진입 후(step5) 소켓 join-room emit 시 사용할 수 있게 한다.

`/room/:code` 직접 URL 접속(공유 링크로 들어온 경우) 지원: 닉네임이 아직 없는 상태로 `/room/:code`에 접속하면 `NicknamePage`로 리다이렉트하되, 원래 가려던 방 코드를 기억했다가 닉네임 입력 후 그 방으로 자동 이동하게 한다.

`client/src/lib/api.ts` — `POST /api/rooms` 호출하는 fetch 래퍼 함수를 정의한다(서버 base URL은 환경변수 또는 개발 시 Vite proxy로 처리 — 재량, dev 환경에서 CORS 없이 동작하게만 하면 됨).

## AC
- `cd client && npm run build` 성공.
- `cd server && npm start`와 `cd client && npm run dev`를 함께 띄운 상태에서 수동 확인: 닉네임 입력 후 [방 생성] 클릭 시 실제로 서버에 방이 생기고 `/room/<코드>` 로 이동하는지 확인. 다른 브라우저 탭에서 그 코드를 [방 입장]으로 입력하면 같은 `/room/<코드>`로 이동하는지 확인. 이 결과를 report에 기록한다.

## 금지
- 케이크 캔버스나 실시간 동기화 UI를 이 step에서 만들지 마라. 이유: step5의 범위다. `/room/:code`는 이 step에서 "닉네임/코드를 들고 그 경로에 도착하는 것"까지만 책임진다.
