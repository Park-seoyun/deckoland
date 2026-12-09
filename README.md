# 덱코랜드

Phaser 4.2 + Cloudflare Workers(Durable Objects, SQLite) 기반의 공유 스페이스 게임. 방 코드마다 Durable Object 하나가 마을 상태를 정산하고, 클라이언트는 위치·채팅만 주고받습니다.

## 설계와 개발 지침

- [게임 설계](docs/GAME-DESIGN.md): 집중·산책·텃밭·꾸미기의 균형
- [조작·HUD 기준](docs/GAME-UX.md): 입력, 카메라, 화면 검수
- [멀티플레이 설계](docs/MULTIPLAYER.md): 방, 동기화, 오프라인 정산과 복귀
- [개발 지침](AGENTS.md): 변경 규칙과 검증 방법

## 요구 사항

- Bun 1.4 (패키지, 빌드, 테스트 러너). 버전은 `.bun-version`에 고정되어 있고 CI도 같은 파일을 읽습니다.
- Node 24 — Wrangler와 Playwright는 Node CLI입니다. `bunx wrangler …`, `bunx playwright …`로 실행하면 Node에서 돕니다.
- TypeScript 7 (Go 네이티브 `tsc`) — 타입 검사(`--noEmit`)에만 씁니다. 번들링은 Bun(클라이언트), Wrangler(워커), Playwright(테스트)가 각자 합니다.
- [Tiled](https://www.mapeditor.org/) — 마을 지도 편집용(없어도 실행 가능)

## 명령

```bash
bun install                 # 의존성 설치 (bun.lock)
bun run check               # Biome 린트·포맷 + 클라이언트/서버 tsc
bun test                    # 단위 테스트 + 로컬 Wrangler 대상 Durable Object 통합 테스트
bun run test:unit           # 단위 테스트만
bunx playwright install chromium   # 브라우저 테스트 최초 1회
bun run test:e2e            # 브라우저 회귀 테스트 (입력·렌더링·공유 공간·오프라인 파일)
bun run build               # dist/ (Worker 정적 에셋) + 덱코랜드 - 플레이.html (오프라인 단일 파일)
bun run dev                 # 로컬 Wrangler dev + 클라이언트 자동 리빌드, 기본 http://127.0.0.1:8787 (`--port`로 변경)
bunx wrangler deploy        # 배포 (아직 운영 계정에 배포하지 않았습니다)
```

`bun run dev` 옵션: `--port`, `--host`, 환경변수 `DECKO_DO_LOCAL_DIR`(저장 경로, 기본 `.wrangler/village-dev`), `DECKO_INSPECTOR_PORT`, `DECKO_WRANGLER_CONFIG_DIR`.

## 구조

```
src/client/   브라우저 게임 (Phaser 장면, DOM HUD, 2D 오버레이, 날씨, 네트워크)
src/server/   Worker 진입점, VillageSpace Durable Object, 규칙, SQLite 저장·마이그레이션
src/shared/   클라이언트·서버가 같이 쓰는 프로토콜(zod), 콘텐츠 수치, 맵 스키마
maps/village.json   Tiled 지도: 이미지 레이어 + 오브젝트 레이어(물, 충돌, 깊이, 집, 방, 텃밭, 장소, NPC)
scripts/      build.ts (두 빌드 타깃), dev.ts
tests/unit/   규칙·프로토콜·맵·날씨·길찾기 (legacy-reference.ts는 프로토타입 좌표 기반 고정 오라클)
tests/integration/  실제 wrangler dev 프로세스를 띄워 DO를 검증 (재시작, 토큰 복귀, 경쟁 조건 포함)
tests/e2e/    Playwright 브라우저 테스트
```

### 맵 편집

`maps/village.json`을 Tiled에서 열어 편집합니다. 게임이 읽는 레이어와 오브젝트 이름은 `src/shared/map.ts`의 스키마가 정의하고, `tests/unit/map.test.ts`가 검증합니다. 이미지 레이어의 `image` 경로는 Tiled 미리보기용이고, 실제 에셋은 `src/client/render/atlas.ts`가 번들에 포함합니다.

### 렌더러

`Phaser.AUTO`로 웹글(WebGL2)을 먼저 쓰고, WebGL이 없는 환경에서는 Canvas로 물러납니다. 두 경로 모두 `bun run test:e2e`가 검증합니다(WebGL 끈 브라우저로 Canvas 폴백 테스트). 같은 장면을 두 렌더러로 찍으면 스프라이트 외곽선의 필터링 차이(1픽셀, 0.5% 이내)만 다릅니다.

### 두 빌드 타깃

같은 소스에서 두 결과물이 나옵니다. `dist/`는 해시된 파일과 이미지를 그대로 두는 Worker용 번들이고, `덱코랜드 - 플레이.html`은 스크립트·스타일·이미지를 모두 인라인한 오프라인 혼자 플레이용 단일 파일입니다. `__BUILD_TARGET__` 상수로 오프라인 빌드에서는 공간 접속을 시도하지 않습니다.

## 라이선스

번들에 포함되는 서드파티 라이선스 전문은 `licenses/`에 있고, 오프라인 단일 파일 상단에도 고지 문구가 들어갑니다.

## 플레이

- WASD·방향키·땅 탭, 터치 스틱. E 또는 상황 버튼으로 행동합니다.
- 표준 매핑 패드: 왼쪽 스틱/방향 버튼 이동, A 행동, B 닫기/정지, X 인사, Y 꾸미기.
- 공동 텃밭에서 씨앗·수확은 같은 방에 보이고, 코인으로 산 화분·지붕·장식은 서버 재시작 뒤에도 남습니다.
- 집중하면 내 화면은 집 단면으로 줌인되고, 다른 사람은 집 외관과 팻말만 봅니다(내부 좌표는 공유되지 않음).
- 시연 시간: 집중 최대 60초(5초당 +2코인), 작물 14초.
- 방 코드는 제품용 인증이 아니며, 복귀 자격은 브라우저가 기억한 토큰을 사용합니다. 공개 서비스 전에 계정/초대 권한, 백업, 접근 제어, 부하 검증이 필요합니다.

## UI 참고

[동숲](https://www.nintendo.com/en-gb/Games/Nintendo-Switch-games/Animal-Crossing-New-Horizons-1438623.html#Overview)의 접힌 메뉴와 세계에 드러나는 시간, [스타듀 밸리](https://www.stardewvalley.net/stardew-valley-1-6-update-full-changelog/)의 분리된 시간·재화·도구, [팔리아](https://palia.com/news/patch-180)의 상황별 말풍선을 참고했습니다. HUD는 날씨 레이어 밖에 두고 채팅은 접히며, 플레이어의 변경은 먼저 세계에서 보입니다.
