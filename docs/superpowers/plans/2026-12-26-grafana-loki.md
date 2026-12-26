# Grafana + Loki 실험 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `build-tools/grafana-loki/`의 docker compose 하나로 payment-api(JSON 요청 로그)·Alloy·Loki·Grafana를 띄우고, LogQL·대시보드·알림으로 일부러 만든 장애를 찾아낸다.

**Architecture:** payment-api가 `pino-http`로 요청마다 JSON 한 줄을 stdout에 찍는다. Alloy가 Docker 소켓으로 컨테이너를 찾아 출력을 Loki로 보내며 `service`·`level` 레이블만 붙인다. Grafana는 데이터 소스(UID `loki`)·대시보드·알림 규칙을 이미지에 넣어(provisioning) 다시 띄워도 남는다. 호스트 폴더는 마운트하지 않는다.

**Tech Stack:** Docker Compose(OrbStack), grafana/grafana 13.1.13, grafana/loki 3.7.11, grafana/alloy v1.23.0, postgres:18, Node 24, pino ^10.4, pino-http ^11, tsx.

**Spec:** `docs/superpowers/specs/2026-12-26-grafana-loki-design.md`

## Global Constraints

- 폴더 `build-tools/grafana-loki/`, 브랜치 `feature/build/grafana-loki-01`. payment-api 변경은 `backend/payment-api/`.
- 포트: Grafana 3001(익명 Admin), Loki 3100, payment-api 4000(컨테이너 안 3000). Postgres는 호스트에 열지 않는다.
- 호스트 폴더 바인드 마운트 금지(Docker 소켓만 예외). Loki·Alloy 설정은 compose `configs:` + `content:`, Grafana는 Dockerfile `COPY`.
- Loki 레이블은 `service`, `level`만(Loki가 자동으로 붙이는 `service_name` 제외). `route`·`status`·`code`·`paymentKey`는 로그 본문.
- 로그 필드: `level`(문자열), `time`, `msg`, `method`, `route`(경로 패턴), `status`, `durationMs`, `code`(있으면), `paymentKey`(있으면). `/health`는 기록하지 않는다.
- 등급: 2xx·402 → `info`, 그 밖의 4xx → `warn`, 5xx → `error`.
- payment-api 테스트 중에는 `LOG_LEVEL=silent`. 기존 54개 + 로그 테스트 통과.
- 담당: ✍️ = **사용자**(LogQL 4개 `queries.md`, 대시보드 `grafana/dashboards/payment-api.json`, 알림 `grafana/alerting/rules.yaml`, README 「해본 것」「결과」). 나머지 Claude(README 개념 섹션 포함).
- 커밋은 사용자가 한다(Claude는 메시지·`git add` 대상 제안, 커밋 뒤 `git log -1`로 확인). 공개 저장소: 회사 이름·지원 동기 쓰지 않는다.

## Review Focus

1. **Postgres가 준비되기 전에 payment-api가 마이그레이션하면** 컨테이너가 죽고 재시작을 반복한다 → `depends_on: condition: service_healthy`. → Task 2 확인 `payment-api healthy on first up`.
2. **레이블에 값이 계속 늘어나는 필드가 들어가는 것**(route, paymentKey) → Loki 인덱스가 커진다. → Task 2 확인: `/loki/api/v1/labels`에 `service`, `level`(, `service_name`)만.
3. **JSON이 아닌 줄**(npm 출력, 크래시 스택)이 섞이면 `| json`이 `__error__`를 붙인다 → 서버 시작 메시지까지 로거로, 컨테이너는 `npm` 없이 `node`/`tsx`로 직접 실행. → Task 2 확인: 최근 로그 중 `__error__!=""` 0건.
4. **화면에서만 만든 대시보드·알림은 컨테이너를 지우면 사라진다** → 내보낸 파일을 이미지에 넣는다. → Task 5 확인: `docker compose down` → `up --build` 뒤 그대로.
5. **테스트 출력이 JSON 로그로 뒤덮이는 것** → 테스트에서 `silent`. → Task 1 테스트 실행 출력에 `"level":` 없음.

---

## File Structure

```
backend/payment-api/
├── Dockerfile · .dockerignore                 (새로)
├── src/logger.ts                              (새로) createLogger(level?, destination?)
├── src/app.ts                                 (수정) pino-http, AppDeps.logger
├── src/payments/routes.ts · src/http/errors.ts (수정) res.locals.code
├── src/server.ts                              (수정) 시작 메시지 로거로
└── test/logging.test.ts                       (새로)
build-tools/grafana-loki/
├── docker-compose.yml                         # db · payment-api · loki · alloy · grafana (+ configs)
├── grafana/Dockerfile                         # FROM grafana:13.1.13, COPY provisioning/·dashboards/·alerting/
├── grafana/provisioning/datasources/loki.yaml # uid: loki
├── grafana/provisioning/dashboards/dashboards.yaml
├── grafana/dashboards/payment-api.json        (✍️ Task 5, 그 전엔 .gitkeep)
├── grafana/alerting/rules.yaml                (✍️ Task 5)
├── scripts/traffic.ts · package.json · tsconfig.json · .nvmrc
├── queries.md                                 (✍️ Task 4)
└── README.md
```

## Shared Interfaces

```ts
// backend/payment-api/src/logger.ts
export function createLogger(level = process.env.LOG_LEVEL ?? 'info', destination?: NodeJS.WritableStream): pino.Logger
// 등급 문자열: formatters.level → { level: label }

// backend/payment-api/src/app.ts
export type AppDeps = { pool: Pool; card?: CardNetwork; logger?: pino.Logger }
// 라우트·errorHandler는 응답 직전에 res.locals.code = <에러 코드>를 넣는다(있을 때만)
```

---

### Task 1: payment-api 요청 로그와 Dockerfile (Claude)

**Files:** 위 `backend/payment-api` 목록. `package.json`에 pino·pino-http, `test` 스크립트 env `LOG_LEVEL=silent`(vitest config의 `env`로).

- `pino-http` 옵션: `customLogLevel(req, res, err)` → 규칙대로 / `autoLogging.ignore` → `/health` / `customProps` → `route: req.route ? req.baseUrl + req.route.path : req.path`, `code: res.locals.code`, `paymentKey: req.params.paymentKey ?? req.body?.paymentKey` / `serializers`로 `req`·`res` 객체는 빼고(필드 평탄화) / `customSuccessMessage` `'request'`. `durationMs`는 `responseTime`을 `customAttributeKeys: { responseTime: 'durationMs' }`로.
- `errorHandler`의 500 `console.error` → `req.log.error({ err }, 'unhandled error')`.

- [ ] **Step 1: 테스트 먼저** (`test/logging.test.ts`, 로그를 메모리 스트림으로 받는 앱)
```ts
it('402 decline → info, route, status, code, durationMs')
it('502 card error → error')
it('409 already approved → warn')
it('400 invalid input → warn with code INVALID_INPUT')
it('GET /health → no log line')
it('every line is JSON with string level')
```
- [ ] **Step 2:** `npm test` → 새 테스트 FAIL.
- [ ] **Step 3:** 구현. `Dockerfile`: `node:24-slim`, `npm ci`, `CMD ["sh","-c","node --import tsx scripts/migrate.ts && node --import tsx src/server.ts"]`(npm 출력 없이), `.dockerignore`에 `node_modules`·`.env`.
- [ ] **Step 4:** `npm test` 전부 통과, 출력에 `"level":` 없음(Review Focus 5). `npm run typecheck`. `docker build -t payment-api-lab backend/payment-api` 성공.
- [ ] **Step 5: Commit** — `feat(payment-api): pino 요청 로그(JSON)와 Dockerfile`

### Task 2: compose 스택·Loki·Alloy·Grafana 데이터 소스 (Claude)

**Files:** `build-tools/grafana-loki/docker-compose.yml`, `grafana/Dockerfile`, `grafana/provisioning/**`, `grafana/dashboards/.gitkeep`, `grafana/alerting/.gitkeep`

- `db`: postgres:18, healthcheck, 볼륨 `pgdata`. `payment-api`: `build: ../../backend/payment-api`, `DATABASE_URL=postgres://payment:payment@db:5432/payment`, `depends_on db healthy`, healthcheck `/health`, `4000:3000`.
- `loki`: 단일 바이너리, `configs` content(filesystem 저장, `auth_enabled: false`, 보관 기간은 기본), 볼륨 `lokidata`, `3100:3100`, healthcheck `/ready`.
- `alloy`: `configs` content — `discovery.docker` → `discovery.relabel`(컨테이너 이름 → `service`, compose 프로젝트의 컨테이너만) → `loki.source.docker` → `loki.process`(`stage.json`으로 `level` 추출 → `stage.labels { level }`) → `loki.write`(http://loki:3100). `/var/run/docker.sock` 마운트.
- `grafana`: `build: ./grafana`, 익명 Admin(`GF_AUTH_ANONYMOUS_ENABLED`, `GF_AUTH_ANONYMOUS_ORG_ROLE=Admin`), `3001:3000`, 볼륨 없음(설정은 이미지에).

- [ ] **Step 1:** `docker compose up -d --build` → 다섯 서비스 running, db·payment-api·loki healthy (Review Focus 1: 첫 `up`에서 payment-api 재시작 0회, `docker compose ps`의 RESTARTS/상태 확인).
- [ ] **Step 2:** `curl -X POST localhost:4000/v1/payments …` 몇 번 → Loki `query_range` API로 `{service="payment-api"}` 결과에 JSON 줄.
- [ ] **Step 3:** `curl localhost:3100/loki/api/v1/labels` → `service`, `level`(, `service_name`)만 (Review Focus 2). `{service="payment-api"} | json | __error__!=""` 0건 (Review Focus 3).
- [ ] **Step 4:** `curl localhost:3001/api/datasources/uid/loki` → 200. 브라우저 Explore에서 로그 보이는지 사용자에게 확인 요청.
- [ ] **Step 5: Commit** — `feat(grafana-loki): compose 스택 (payment-api, Alloy, Loki, Grafana)`

### Task 3: 트래픽 스크립트 (Claude)

**Files:** `scripts/traffic.ts`, `package.json`(`"name": "grafana-loki-lab"`, tsx, `traffic` 스크립트), `tsconfig.json`, `.nvmrc`

- `BASE_URL` 기본 `http://localhost:4000`. 초당 약 5개 「생성 → 승인 → 30% 확률로 부분 취소」. 비율: 거절 5%, 잔액 초과 취소 3%, 같은 키 재요청 3%, 금액 불일치 2%, 지연 500~1500ms 10%.
- `--incident`: `INCIDENT_SECONDS`(기본 60)초 동안 장애 30%, 지연 2~3초 30%, 끝나면 평소로. 10초마다 상태별 개수 출력. `SIGINT`에서 요약 출력 후 종료.

- [ ] **Step 1:** `npm run typecheck`.
- [ ] **Step 2:** `npm run traffic` 20초 → 출력에 200·402·400·409가 섞임. `INCIDENT_SECONDS=15 npm run traffic -- --incident` → 502 증가 출력, Loki에 `status=502` 줄 확인.
- [ ] **Step 3: Commit** — `feat(grafana-loki): 트래픽·장애 재현 스크립트`

### Task 4: LogQL (✍️ 사용자)

**Files:** `queries.md` (Claude가 `???` 뼈대 + 힌트, 사용자가 채우고 Explore 결과 한 줄씩)

- ① 에러 로그만: `{service="payment-api", level="???"}`
- ② 분당 502 개수: `sum(count_over_time({service="payment-api"} | json | status = ??? [1m]))`
- ③ 승인 p95(ms): `quantile_over_time(0.95, {service="payment-api"} | json | route = "???" | unwrap ??? [1m])`
- ④ 에러 코드별 개수(5분): `sum by (???) (count_over_time({service="payment-api"} | json | code != "" [5m]))`

- [ ] **Step 1 (✍️):** 트래픽을 켠 채 Explore에서 4개를 실행해 채운다. **Step 2 (Claude 확인):** 같은 쿼리를 Loki API로 실행해 결과가 비어 있지 않은지.
- [ ] **Step 3: Commit** — `docs(grafana-loki): LogQL 쿼리 4개`

### Task 5: 대시보드·알림 (✍️ 화면, Claude 파일 연결)

- [ ] **Step 1 (✍️):** 대시보드 「payment-api」: 패널 ① 상태별 요청 수(`sum by (status) (count_over_time(... | json [1m]))`, 시계열), ② 승인 p95, ③ 로그 목록(`level != "info"`). 저장 → Share → Export → JSON 파일 → `grafana/dashboards/payment-api.json`. 데이터 소스 UID `loki`인지 확인.
- [ ] **Step 2 (✍️):** 알림 규칙 「카드사 장애」: ②번 쿼리 > 5, 평가 1분마다, pending 1분. 저장 → 내보내기(YAML) → `grafana/alerting/rules.yaml`.
- [ ] **Step 3 (Claude):** `grafana/Dockerfile`·provisioning에 두 파일 연결 → `docker compose up -d --build grafana` → 대시보드·알림이 그대로 있는지(Review Focus 4: `down` 후 `up`). `--incident`로 알림 Pending → Firing → Normal을 같이 확인.
- [ ] **Step 4: Commit** — `feat(grafana-loki): 대시보드와 카드사 장애 알림`

### Task 6: README·로드맵 (Claude 개념 섹션, ✍️ 결과)

- [ ] **Step 1 (Claude):** `build-tools/grafana-loki/README.md`(왜 / 개념: 로그·지표·트레이스, Sentry vs Loki, 레이블 vs 본문, LogQL 두 종류(로그 쿼리·지표 쿼리), 장애 때 보는 순서, Tempo·Mimir·Pyroscope / 실행 방법 / 구성 / 해본 것 ✍️ / 결과 ✍️), 루트 README·ROADMAP 갱신.
- [ ] **Step 2 (✍️):** 「해본 것」「결과 & 배운 점」(원하면 Claude 초안). 스크린샷은 `images/`(개인정보 없음).
- [ ] **Step 3: Commit** — `docs(grafana-loki): 개념 정리·해본 것·배운 점, 로드맵 갱신`
