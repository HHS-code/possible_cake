# Step 5: client-cake-room

## 읽을 파일
- DOCS/plan/possible-cake/PRD.md (전체 플로우 5번)
- DOCS/plan/possible-cake/ADR.md (ADR-3: 실시간 동기화)
- DOCS/plan/possible-cake/architecture.md ("컴포넌트 개요" CakeRoomPage 하위, "데이터 흐름" 3, 4번, "정원 초과 처리")
- server/src/roomSocketHandlers.js (step1 산출물 — 이벤트 이름/payload 계약을 그대로 따른다. 바꾸지 않는다)
- client/src/pages/NicknamePage.tsx (step4 산출물 — 여기서 넘어온 닉네임/색상/방코드를 사용한다)
- 사진 목록 전역 상태 (step3 산출물 — 방에 들어온 사용자의 "내 사진 꼬치 목록"의 원본 데이터)

## 배경
지금까지는 방에 "도착하는 것"까지만 만들었다. 이 step에서 실제 실시간 협업의 핵심인 케이크 화면을 만든다. Socket.IO 클라이언트로 서버(step1)와 연결하고, PRD의 성공 기준 — "한쪽이 배치하면 다른 쪽 화면에도 실시간 반영"을 실제로 동작시킨다.

## 작업

Socket.IO 클라이언트 라이브러리를 client 의존성에 추가한다.

`client/src/lib/socket.ts` — Socket.IO 클라이언트 인스턴스를 생성/재사용하는 모듈.

`client/src/pages/CakeRoomPage.tsx` (`/room/:code`, step4의 placeholder를 교체):
- 마운트 시 소켓 연결 후 `join-room { roomCode, nickname, color }` emit
- `join-rejected` 수신 시(정원 초과 등) 에러 메시지를 보여주고 `/nickname`으로 돌아가는 안내를 제공
- `room-state` 수신 시 현재 참가자 목록과 이미 배치된 꼬치들을 초기 렌더링
- `participant-joined`/`participant-left` 수신 시 참가자 목록 갱신
- `photo-placed`/`photo-moved`/`photo-deleted` 수신 시 케이크 위 꼬치 상태 갱신

`client/src/components/ParticipantList.tsx` (좌측): 방 참가자 닉네임을 각자의 색상으로 표시.

`client/src/components/CakeCanvas.tsx` (중앙): Fabric.js 캔버스.
- 3단 케이크를 검정 테두리 + 흰 배경으로 그림(도형으로 직접 그리거나 정적 이미지 사용 — 재량)
- 배치된 꼬치들을 좌표(x, y, rotation)에 맞춰 렌더링
- 본인이 소유한 꼬치만 드래그로 이동 가능(Fabric 객체의 `selectable`을 ownerId 비교로 제어), 이동 시 `move-photo` emit
- 본인 소유 꼬치에는 삭제 버튼/컨텍스트 메뉴를 제공, 클릭 시 `delete-photo` emit
- 다른 사람 꼬치는 보이기만 하고 조작 불가능해야 함

`client/src/components/PhotoTray.tsx` (하단): step3에서 편집 완료된 "내 사진" 목록을 나무젓가락 꽂힌 꼬치 형태로 보여줌(회전된 사진 + 막대 형태 CSS/이미지로 표현 — 재량). 여기서 `CakeCanvas`로 드래그&드롭하면:
- 로컬에 즉시 낙관적으로 케이크 위에 표시
- `place-photo { roomCode, photoId, imageData, x, y, rotation }` emit
- 한 번 배치한 꼬치는 트레이 목록에서 제거(다시 배치할 필요 없으므로)

드래그&드롭 구현은 라이브러리 없이 pointer 이벤트(mousedown/mousemove/mouseup 또는 HTML5 Drag and Drop API) 직접 구현으로 한다(ADR-2 연장선 재량 — 별도 dnd 라이브러리 추가하지 않는다).

## AC
- `cd client && npm run build` 성공.
- 수동 확인(실시간 협업은 자동 테스트로 검증하기 어려우므로): 서버(`npm start`)를 띄운 채 브라우저 탭 2개를 같은 방 코드로 입장시킨다. 탭 A에서 꼬치를 케이크에 배치하면 탭 B 화면에도 나타나는지 확인. 탭 A가 자기 꼬치를 이동/삭제하면 탭 B에도 반영되는지 확인. 탭 B가 탭 A의 꼬치를 옮기려 시도했을 때 움직이지 않는지 확인. 참가자 목록에 두 닉네임이 각자 색상으로 보이는지 확인. 이 결과를 report에 기록한다.
- server의 정원 초과 처리(step0/step1에서 이미 테스트됨)가 클라이언트에서도 에러 메시지로 노출되는지 확인.

## 금지
- PNG/GIF 저장 버튼을 이 step에서 만들지 마라. 이유: step6의 범위다.
- 서버 이벤트 이름이나 payload 스키마를 바꾸지 마라. 이유: step1에서 이미 테스트로 고정된 계약이다. 바꿔야 할 필요를 느끼면 멈추고 report의 "아직 안 된 것"에 이유를 남겨라.
