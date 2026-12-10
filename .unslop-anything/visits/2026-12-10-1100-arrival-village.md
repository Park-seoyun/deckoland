# Dr. Unslopovich의 진단 — 첫 입장과 마을 HUD

판정: 마을은 제 얼굴이 있다. 다만 낮은 창에서는 대화 닫기 버튼이 화면 밖으로 산책을 나갔다.
스택: Phaser 4.2 Canvas + TypeScript·DOM/CSS, Cloudflare Workers; 데스크톱·모바일 웹 및 오프라인 단일 파일.
범위: Web app with source. 로컬 Chromium에서 첫 방문 → 입장 → 걷기·광장 상호작용, 메뉴·광장 대화 → 읽기·보내기 → 월드 복귀를 확인했다.
Score: 17/24 → 21/24. Task path 3 → 4 · Truth 3 → 4 · Native fit 3 → 3 · States 2 → 3 · Access 2 → 3 · Specificity 4 → 4.
Performance: Not profiled. 초기 화면은 월드 렌더 초기화를 기다린다(`src/client/ui/hud.ts`의 `start.ready()`); 대기 시간은 측정하지 않았다.

## Critical

- 변경 전 `src/client/styles.css:439`: 320×240에서 대화 상단이 y=−36, 닫기 버튼이 y=−25~19였다. 변경 후 각각 y=16, y=25~69이고 입력·보내기도 뷰포트 안에 있다. 기록만 스크롤한다. 같은 조건에서 메뉴와 미니맵의 겹침도 없앴다(메뉴 하단 y=60, 미니맵 상단 y≈62).
- 변경 전 `src/client/styles.css:69`, `src/client/ui/hud.ts:154`: `Esc`로 돌아온 월드 캔버스의 키보드 초점 표시가 없었고, `E`로 광장 대화를 열어도 초점이 캔버스에 남았다. 이제 메뉴든 광장이든 닫기 → 기록 → 입력으로 이어지고, 닫으면 월드의 테두리로 키보드 초점을 확인할 수 있다.

## Noticeable

- 변경 전 `src/client/ui/hud.ts:78`, `:169`, `:276`: 공유 대화가 비면 빈 상자만 보였고, 연결 실패 안내는 대화 밖 월드 알림이었다. 실제 로컬 서버 중단·재시작에서 재연결이 입력 초점을 월드로 옮기는 것도 확인했다. 빈 기록 메시지와 입력 옆 재시도 안내를 표시하고, 연결 복구 뒤 초안과 입력 초점을 유지한다. 복구 뒤 `Enter`로 실제 전송을 확인했다.
- 변경 전 `src/client/ui/arrival.ts:100`, `src/client/index.html:91`: 공백 이름은 제출 후 이유가 표시되지 않았고, 초대 오류는 ‘이전’ 버튼 아래였다. 이름에는 브라우저 검증 메시지가 뜨고, 초대 오류는 해당 입력 바로 아래에 뜬다. 뒤로 갔다 돌아와도 이름은 남는다.

## Worth keeping

- 강과 집이 중심인 첫 화면, 실제 덱코 초상과 종이색 HUD를 유지했다. 로고를 가려도 형태 선택과 마을이 제품을 드러낸다. 다른 생활 게임에 그대로 붙일 화면이 아니다.
- 장식 상자나 강조색을 더하지 않았다. 선택 색은 기존 팔레트에 두고 체크 표시를 더했다. 메뉴·지도·대화 위치와 단축키는 유지했다.
- 탐지기 전후 각 1건: `template-punctuation`은 `src/client/index.html:175`의 설정 단축키 구분점이다. 문맥상 한 줄의 조작 안내에 필요한 구분으로 판단했고 수정하지 않았다. `record.js --check`에서 기존 링크 1, 필드 4, ID 88, 경로 1, 파일 4 모두 유지됐다.

## 확인

- 첫 방문·마을 기본 화면 375/768/1280/1920px, OS light/dark 설정을 캡처했다. 게임의 낮·밤은 별도 상태이며 밤 HUD도 확인했다. 640×400 축소 뷰포트와 320×240 가림을 별도로 확인했다. 전후 캡처의 자동 날씨는 비에서 맑음으로 바뀌었으며, HUD와 입력 영역을 비교했다.
- 전후 캡처: `/tmp/deckoland-treat/arrival-comparison.png`, `/tmp/deckoland-treat/world-comparison.png`, `/tmp/deckoland-treat/{before,after}-chat-320-short.png`. 변경 후 공유 대화 빈 상태와 재연결 안내도 로컬 캡처에 남겼다.
- `bun run check`, `bun test`(36), `bun run test:e2e`(12), `bun run build` 통과. E2E는 로컬 Wrangler 인스펙터 포트 충돌을 피하기 위해 `DECKO_INSPECTOR_PORT=19399`를 지정했다. 무음 Chromium에서 E2E와 브라우저 확인을 실행했다. axe는 확인한 마을·대화 화면에 자동 위반 0건이었으나 Canvas 위 일부 색 대비는 자동 평가 불가였다.

## Not checked

- 실제 브라우저 200% 확대, OS 최대 글자, VoiceOver, 실제 iPhone Safari 소프트 키보드, 물리 패드, 성능 프로파일링은 확인하지 않았다. 새 맥락의 별도 검토 에이전트도 사용하지 않았다.
