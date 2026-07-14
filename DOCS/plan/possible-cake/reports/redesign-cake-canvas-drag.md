# 재설계: 케이크 캔버스 드래그 배치

## 왜 다시 짜나?

`fix-cake-placement-bounds.md`에서 도입한 fabric.js `object:moving` 클램프 방식이 "경계 근처로 끌면 잘리거나 멈춘다"는 증상을 반복적으로 냈다. 여러 방식(마진 클램프, offset 보정, 단순 클램프)을 시도했지만 매번 다른 증상만 나왔다 — fabric.js가 드래그 중 내부적으로 추적하는 포인터-오브젝트 오프셋을, 클램프가 `target.left/top`을 직접 덮어쓰면서 어긋나게 만드는 것이 근본 원인으로 보인다.

패치보다 fabric.js 의존을 걷어내고 드래그 로직을 직접 구현하는 편이 근본 원인을 제거한다.

## 합의된 요구사항

- **범위**: `CakeRoomPage.tsx` + `CakeCanvas.tsx`만. `PhotoEditorModal.tsx`/`imageEditor.ts`의 기존 변경사항은 무관, 손대지 않음.
- **유지할 것**:
  - Socket.IO 이벤트 계약(`place-photo`/`move-photo`/`delete-photo`/`photo-placed`/`photo-moved`/`photo-deleted`) — 서버 코드 불변.
  - `PhotoTray`/`ParticipantList`/`SaveButtons`의 props 인터페이스와 UI — 이 컴포넌트들 불변.
  - `CakeRoomPage`의 삭제 시 트레이 복원 로직(`photoIdToTrayIndexRef`) — 불변.
  - 꿬치 크기(70px 너비) / 회전각(-8도) 고정.
  - 선택 → "선택 꿬치 삭제" 버튼 UI 동작.
  - z-order: `placedAt` 순서(먼저 놓은 게 아래).
- **버릴 것**: fabric.js. 순수 마우스 이벤트(mousedown/mousemove/mouseup) 기반으로 이동 드래그를 재구현.
- **유지할 상호작용**: 트레이 → 케이크 최초 드롭은 기존 HTML5 Drag API(`dragstart`/`dragover`/`drop`) 그대로.
- **배치 영역**: 캔버스(흰 상자) 전체. 케이크 도형 안팎 구분 없이 자유 배치.
- **경계 동작**: 드래그 도중 실시간으로 경계에서 마우스를 따라가다 멈춘다(오버슈트 없음). mouseup 시점 보정이 아니라 매 mousemove마다 클램프.
- **좌표계**: 기존 `BASE_W x BASE_H = 960 x 540` 고정 좌표계와 화면 크기에 따른 zoom 스케일링은 그대로 유지.

## 구현 방향

- fabric.js `fabric.Canvas`/`fabric.Group`을 제거하고, 케이크 도형은 일반 DOM(`div`/`svg`) 또는 `<canvas>` 2D 컨텍스트 직접 그리기로 대체.
- 배치된 꿬치는 절대 위치(`position: absolute`, `left/top` px) DOM 엘리먼트로 렌더링.
- 내 꿬치 이동: 자신의 꿬치 엘리먼트에 `mousedown` → 문서 레벨 `mousemove`로 좌표 추적 및 실시간 클램프 → `mouseup`에서 `onPhotoMoved` 호출.
- 다른 사람 꿬치는 `pointer-events: none` 등으로 이벤트 자체를 받지 않게 해서 조작 불가를 보장(기존 fabric의 `selectable`/`evented` 대체).
- 선택 상태는 React state로 관리(기존 `selectedOwnPhotoId`와 동일한 역할).

## 검증 기준

- `cd client && npm run build` 타입 에러 없이 통과.
- 브라우저 수동 확인:
  - 트레이 꿬치를 케이크 캔버스 안 임의 위치에 드롭 → 정확히 그 위치에 표시.
  - 배치된 꿬치를 캔버스 네 방향 경계까지 끌기 → 잘리거나 멈추지 않고 경계까지 부드럽게 따라가다 정확히 경계에서 멈춤.
  - 두 브라우저 탭으로 배치/이동/삭제 실시간 동기화 확인(기존 step5 AC 재확인).
  - 삭제 시 트레이 목록에 다시 나타남.
  - 다른 사람 꿬치는 클릭/드래그 불가.
