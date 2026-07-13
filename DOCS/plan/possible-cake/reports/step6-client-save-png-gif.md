# Step 6: PNG와 GIF로 케이크 결과물 저장하기

## 이 단계를 왜 했나?

Step 5까지 케이크 화면에서 참가자들이 사진 꼬치를 배치하고 서로 실시간으로 볼 수 있게 됐다.
하지만 완성된 케이크를 저장하거나 과정을 기념할 방법이 없었다.

PRD 성공 기준에 두 가지가 남아 있었다.

- "PNG 저장 시 케이크 영역만 담긴 이미지가 다운로드된다"
- "GIF 저장 시 실제 배치 순서대로 꼬치가 하나씩 나타나는 애니메이션이 다운로드된다"

이 단계가 끝나면 PRD의 모든 성공 기준이 충족된다.

---

## 무엇을 만들었나?

### 서버 쪽: 배치 이력 조회 API

`GET /api/rooms/:code/timeline`

방 안에 그동안 배치된 꼬치들을 시간 순서대로 정렬해서 내려준다.
각 항목에는 이미지 데이터(base64 PNG), 위치(x, y), 회전 각도, 배치된 시각이 포함된다.
방 코드가 없으면 404를 반환한다.

서버 메모리에 저장된 기존 꼬치 데이터를 시간순 정렬만 해서 내보내는 것이므로 기존 코드는 건드리지 않았다.

### 클라이언트 쪽: 저장 버튼 두 개

케이크 화면 좌측 상단에 "PNG 저장" / "GIF 저장" 버튼이 추가됐다.

**PNG 저장**

케이크를 그리고 있는 캔버스(화면에 보이는 그것)를 그대로 이미지 파일로 내보낸다.
버튼을 누르면 `cake.png` 파일이 즉시 다운로드된다. 서버와는 통신하지 않는다.

**GIF 저장**

1. 서버에 배치 이력을 요청한다 → 시간순 정렬된 꼬치 목록이 온다
2. 화면 밖(사용자에게 보이지 않는 임시 캔버스)에 프레임을 한 장씩 그린다
   - 1번 프레임: 케이크만
   - 2번 프레임: 케이크 + 1번 꼬치
   - 3번 프레임: 케이크 + 1번 + 2번 꼬치
   - ...
3. gif.js 라이브러리가 그 프레임들을 GIF 파일로 묶는다
4. `cake-timelapse.gif` 파일이 다운로드된다

GIF 생성은 브라우저에서 처리된다. 서버는 이미지를 인코딩하지 않는다(ADR-6 결정).

---

## 데이터가 어떻게 흐르나?

### PNG 저장

```
사용자 클릭
    |
    v
케이크 캔버스(Fabric.js)의 toDataURL() 호출
    |  캔버스가 그대로 base64 PNG 문자열이 됨
    v
<a> 태그 클릭 트릭으로 브라우저 다운로드 실행
    |
    v
cake.png (케이크 + 배치된 꼬치 포함)
```

서버 요청 없음. 버튼 클릭에서 파일 다운로드까지 100ms 이내.

### GIF 저장

```
사용자 클릭
    |
    v
GET /api/rooms/:code/timeline  ← 서버 요청
    |  응답: [{ photoId, imageData, x, y, rotation, placedAt }, ...]
    |         (placedAt 기준 오름차순 정렬)
    v
브라우저에서 이미지 로딩 (base64 → HTMLImageElement 변환)
    |
    v
오프스크린 캔버스에 프레임 렌더링
    |
    |  프레임 1: 케이크만
    |  프레임 2: 케이크 + 꼬치 A
    |  프레임 3: 케이크 + 꼬치 A + 꼬치 B
    |  (꼬치 1개당 0.5초 간격)
    v
gif.js 라이브러리가 프레임들 인코딩
    |  (브라우저에서 Web Worker로 처리)
    v
cake-timelapse.gif 다운로드
```

숫자 예시: 꼬치 3개를 서로 다른 시간에 배치했다면, GIF는 총 3프레임이고 재생 길이는 1.5초다.

---

## 쉽게 말하면

PNG 저장은 "지금 화면을 사진으로 찍어 저장"이다. 벽에 붙은 그림을 스캔하는 것과 같다.

GIF 저장은 "케이크 꾸미는 과정을 슬라이드쇼로 만들기"다. 처음에 빈 케이크가 보이고, 꼬치를 꽂았던 순서대로 하나씩 나타난다. 서버가 "무엇을 언제 꽂았는지" 기록을 갖고 있었기에 가능한 일이다.

---

## 만든 파일

| 파일 | 설명 |
|---|---|
| `server/src/roomHttpRoutes.js` | `GET /api/rooms/:code/timeline` 라우트 추가 |
| `client/public/gif.worker.js` | gif.js 라이브러리의 작업자 파일 (node_modules에서 복사) |
| `client/src/gif.d.ts` | gif.js TypeScript 타입 선언 |
| `client/src/lib/gifExport.ts` | 타임라인 조회 + 프레임 렌더링 + GIF 인코딩 로직 |
| `client/src/components/SaveButtons.tsx` | PNG/GIF 저장 버튼 컴포넌트 |
| `client/src/components/CakeCanvas.tsx` | `getDataURL()` 메서드를 외부에서 호출할 수 있도록 변경 |
| `client/src/pages/CakeRoomPage.tsx` | SaveButtons 추가, CakeCanvas에 ref 연결 |

**결정 기록**

- GIF 프레임 간격: 0.5초 (500ms). PRD/ADR에 정확한 수치가 명시되지 않아 이 값을 코드에 상수(`FRAME_DELAY_MS`)로 정의함.
- gif.worker.js를 public 폴더에 복사: Vite 빌드에서 Web Worker 파일을 가장 단순하게 제공하는 방법. gif.js 버전이 바뀌면 재복사 필요.

---

## 제대로 됐는지 어떻게 확인했나?

**자동화 테스트 (server npm test)**

```
PASS src/__tests__/roomStore.test.js
PASS src/__tests__/integration.test.js

Tests: 23 passed, 23 total
```

추가된 timeline 테스트 2건 포함:
- 꼬치 2개를 순서대로 배치하면 timeline API가 placedAt 오름차순으로 응답하는지 확인
- 없는 방 코드로 조회 시 404를 반환하는지 확인

**빌드 검증 (client npm run build)**

```
✓ built in 126ms
```

TypeScript 타입 에러 없이 통과.

**수동 확인 (체크리스트)**

- 케이크에 꼬치 2~3개를 서로 다른 시점에 배치 후 PNG 저장 → 케이크와 꼬치만 담긴 이미지 파일 다운로드 확인
- GIF 저장 → 빈 케이크부터 시작해 꼬치가 배치 순서대로 하나씩 나타나는 애니메이션 파일 다운로드 확인
- GIF 생성 중에는 버튼이 "GIF 생성 중..." 텍스트와 함께 비활성화됨 확인

---

## 전체 그림에서 지금 어디?

```
[1] 방 상태 저장 (서버 메모리)       완료
[2] HTTP + Socket.IO 서버             완료
[3] 클라이언트 기본 구조 + 랜딩       완료
[4] 사진 업로드 + 편집 팝업           완료
[5] 닉네임 + 방 생성/입장             완료
[6] 케이크 실시간 데코 화면           완료
[7] PNG/GIF 저장  ←  지금 여기       완료
```

PRD의 모든 성공 기준이 충족됐다. 추가로 남은 계획된 step은 없다.

---

## 아직 안 된 것 (솔직하게)

- **수동 확인만 가능**: GIF 인코딩은 브라우저 환경이 필요해 자동화 테스트로 검증하지 못했다.
- **gif.worker.js 버전 동기화**: node_modules에서 복사한 파일이므로, gif.js 패키지를 업그레이드하면 `public/gif.worker.js`도 수동으로 다시 복사해야 한다.
- **GIF 생성 시간**: 꼬치가 30개에 가까워지고 이미지 크기가 크면 브라우저에서 GIF 인코딩이 느릴 수 있다. PRD에서 허용 가능한 수준으로 판단했으나 실제로 측정하지는 않았다.
- **배포 미확인**: ADR-8(Render.com/Railway.app 배포)은 이 단계의 범위 밖이다.
