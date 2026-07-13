# 빌드 리포트 — 가능충 케이크 (possible-cake)

각 step이 무엇을 했는지 위에서 아래로 읽으면 프로젝트가 자라는 과정이 보인다.

- [완료] **Step 0: server-room-state** — server/src/roomStore.js: createRoom/getRoom/addParticipant/removeParticipant/placePhoto/movePhoto/deletePhoto 7개 함수 + _resetStore/setEmptyRoomTimeoutMs 테스트 헬퍼 export. Map<roomCode, RoomState> 단일 in-memory 저장소. 삭제 타이머는 emptyRoomTimeoutMs 변수로 테스트 override 가능. 소유권 검증(movePhoto/deletePhoto)은 ownerId 단순 비교. HTTP/Socket.IO 없음 — 순수 로직만. 다음 step이 읽을 파일: server/src/roomStore.js, server/src/__tests__/roomStore.test.js. ([리포트](step0-server-room-state.md))
- [완료] **Step 1: server-http-and-socket** — server/src/app.js: createApp() → { app, httpServer, io } 반환. server/src/roomHttpRoutes.js: POST /api/rooms → createRoom() 후 { code } 응답. server/src/roomSocketHandlers.js: registerSocketHandlers(io, socket) — join-room/place-photo/move-photo/delete-photo/disconnect 이벤트 처리. socket.id를 participantId로 사용. move-photo/delete-photo는 roomStore에 위임 후 실제 변경된 경우만 broadcast. serializeRoomState()로 Map → 일반 객체 변환(JSON 직렬화 가능). 다음 step이 읽을 파일: server/src/app.js, server/src/roomHttpRoutes.js, server/src/roomSocketHandlers.js, server/src/__tests__/integration.test.js. ([리포트](step1-server-http-and-socket.md))
- [완료] **Step 2: client-scaffold-and-landing** — client/: Vite + React + TypeScript SPA 초기화. react-router-dom v7 BrowserRouter로 4개 경로 선언(/ /prep /nickname /room/:code). client/src/App.tsx: BrowserRouter+Routes+Route로 라우팅 정의. client/src/pages/LandingPage.tsx: 궁서체 제목 + start 버튼(navigate('/prep')). client/src/pages/PhotoPrepPage|NicknamePage|CakeRoomPage.tsx: 빈 placeholder. client/src/index.css: 흰 배경·검은 텍스트 전역 기본값. npm run build 타입 에러 없이 통과. 다음 step이 읽을 파일: client/src/App.tsx, client/src/pages/LandingPage.tsx, client/src/index.css. ([리포트](step2-client-scaffold-and-landing.md))
- [대기] **Step 3: client-photo-prep** — 
- [대기] **Step 4: client-nickname-and-room-entry** — 
- [대기] **Step 5: client-cake-room** — 
- [대기] **Step 6: client-save-png-gif** — 
