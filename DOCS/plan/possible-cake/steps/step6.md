# Step 6: client-save-png-gif

## 읽을 파일
- DOCS/plan/possible-cake/PRD.md (전체 플로우 5번, 성공 기준 PNG/GIF 항목)
- DOCS/plan/possible-cake/ADR.md (ADR-6: GIF 타임랩스 생성 방식, ADR-7: PNG 캡처 방식)
- DOCS/plan/possible-cake/architecture.md ("데이터 흐름" 5번)
- client/src/components/CakeCanvas.tsx (step5 산출물 — 이 캔버스를 그대로 export 대상으로 쓴다)
- server/src/roomSocketHandlers.js, server/src/roomStore.js (step0/step1 산출물 — placedAt 타임스탬프가 이미 기록되어 있음을 활용한다)

## 배경
케이크 화면(step5)까지 완성되어 실시간으로 꼬치를 배치할 수 있다. 마지막으로 결과물을 남기는 PNG/GIF 저장 기능을 추가한다. 이 step이 끝나면 PRD의 모든 성공 기준이 충족된다.

## 작업

gif.js를 client 의존성에 추가한다.

서버에 배치 이력 조회 API를 하나 추가한다. `server/src/roomHttpRoutes.js`에:
```
GET /api/rooms/:code/timeline
  → roomStore.getRoom(code)의 placedPhotos를 placedAt 오름차순으로 정렬한 배열을 응답
    (없는 방이면 404)
```
(이 라우트 추가만 server 쪽 변경이며, roomStore.js의 기존 함수는 건드리지 않는다 — 이미 있는 getRoom을 그대로 사용.)

`client/src/components/SaveButtons.tsx` (좌측 상단, `CakeRoomPage`에 배치):
- **PNG 저장 버튼**: `CakeCanvas`의 Fabric.js 캔버스를 `canvas.toDataURL('image/png')`로 export하여 다운로드(케이크와 배치된 꼬치만 포함된 캔버스이므로 별도 크롭 불필요 — ADR-7 참고). 서버 통신 없음.
- **GIF 저장 버튼**: `GET /api/rooms/:code/timeline` 호출 → 받은 배치 이력(이미 시간순 정렬됨)을 순서대로 하나씩 누적해서 오프스크린 캔버스에 그리고, 프레임마다 gif.js에 추가 → 인코딩 완료 후 다운로드. 꼬치당 고정 프레임 간격(0.5초 제안 — PRD/ADR에 정확한 수치가 없으므로 이 값을 사용하고 report에 기록한다)으로 재생되게 한다.

`client/src/lib/gifExport.ts` — gif.js 관련 로직(프레임 순차 렌더링 + 인코딩)을 이 파일에 모은다.

## AC
- `cd client && npm run build` 성공.
- `cd server && npm test` 통과 (timeline 라우트에 대한 최소 통합 테스트 추가: 꼬치 2개를 다른 시각에 배치한 방에 대해 timeline을 조회하면 배치 순서대로 정렬되어 응답하는지 확인).
- 수동 확인: 케이크에 꼬치 2~3개를 서로 다른 시점에 배치한 뒤 PNG 저장 클릭 → 케이크와 꼬치만 담긴 이미지 파일이 다운로드되는지 확인. GIF 저장 클릭 → 꼬치가 배치했던 순서대로 하나씩 나타나는 애니메이션 파일이 다운로드되는지 확인. 이 결과를 report에 기록한다.

## 금지
- roomStore.js의 기존 함수 시그니처나 RoomState 스키마를 바꾸지 마라. 이유: step0~5가 이미 이를 전제로 테스트/구현되어 있다. timeline 조회는 기존 placedPhotos를 읽기만 하면 충분하다.
- 서버에서 GIF를 직접 인코딩하지 마라. 이유: ADR-6에서 클라이언트 측 생성으로 결정했다(서버 부하 최소화 목적).
