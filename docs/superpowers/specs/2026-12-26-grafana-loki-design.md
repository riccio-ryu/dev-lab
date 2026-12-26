# Grafana + Loki 실험 설계 (12-3)

> 2026-12-26 · 폴더 `build-tools/grafana-loki/` · 인계 문서 12-3 · 브랜치 `feature/build/grafana-loki-01`

## 왜 하나

「모니터링과 알림으로 장애를 빠르게 감지한다」를 Sentry(브라우저 에러) 쪽은 해 봤지만, 서버 로그를 모아 검색하고 대시보드·알림을 만드는 쪽은 해 본 적이 없다(Grafana 대시보드를 조회만 해 봤다). 로그·지표·트레이스가 각각 무엇에 답하는지, 장애가 나면 어디부터 보는지를 직접 해 본 근거로 설명할 수 있어야 한다.

로그를 보내는 앱은 방금 만든 `backend/payment-api`(가짜 PG사 결제 API)를 쓴다. 의미 있는 질문(「카드사 장애가 지난 5분에 몇 번?」, 「승인 응답 시간 p95」)을 던질 수 있고, 장애 상황을 일부러 만들어 대시보드·알림으로 찾아낼 수 있다.

## 목표 / 하지 않을 것

**목표**
- `docker compose up` 하나로 payment-api(+ Postgres), Grafana Alloy, Loki, Grafana를 띄운다.
- payment-api가 요청마다 JSON 로그 한 줄을 찍고, Alloy가 컨테이너 출력을 Loki로 보낸다.
- LogQL로 에러 검색, 분당 502 개수, 승인 응답 시간 p95, 에러 코드별 개수를 구한다.
- 대시보드(패널 2개 + 로그 목록)와 알림 규칙 1개를 만들고, 장애 트래픽을 흘려 알림이 울리는지 본다.
- README에 로그·지표·트레이스, Sentry vs Loki, 장애가 나면 보는 순서를 정리한다. Tempo·Mimir·Pyroscope는 개념만.

**하지 않을 것**
- Prometheus·Tempo·Mimir·Pyroscope 실행. 이번 숫자는 모두 로그에서 계산한다(LogQL 지표 쿼리).
- 실제 알림 전송(메일·슬랙). Grafana 화면에서 알림 상태가 Firing이 되는 것까지.
- 이 폴더용 CI. Docker가 필요하고 검사할 코드가 거의 없다(payment-api의 CI는 그대로 돈다).
- 로그 보관 기간·용량 튜닝, Loki 클러스터 구성.

**실패로 치는 것 (동작해도)**
- 로그가 문자열 한 줄이라 LogQL에서 `| json`으로 필드를 못 꺼내는 것.
- 레이블에 `paymentKey`·`route`처럼 값이 계속 늘어나는 것을 넣어 Loki 인덱스가 커지는 것(레이블은 서비스·레벨 정도만).

## 방식

| 안 | 결과 |
| --- | --- |
| **가. payment-api 로그** | ✅ 사용자 선택. 의미 있는 질문, 장애 상황 재현 |
| 나. 이 폴더 전용 무작위 로그 앱 | 폴더는 독립이지만 숫자가 가짜라 질문이 밋밋하다 |

로그 수집기 (Claude 결정): **Grafana Alloy**. Promtail은 지원이 끝났고 Alloy가 후속이다. Alloy가 Docker 소켓으로 컨테이너를 찾아 출력을 읽는다.

## 정한 것

**버전** (Claude 결정): `grafana/grafana:13.1.13`, `grafana/loki:3.7.11`, `grafana/alloy:v1.23.0`, `postgres:18`. payment-api에 `pino` ^10.4, `pino-http` ^11.

**포트**: Grafana 3001(로그인 없이 익명 Admin, 로컬 전용), Loki 3100, payment-api 4000. Postgres는 호스트에 열지 않는다(payment-api 폴더의 개발 DB 5432와 겹치지 않게).

**macOS 폴더 마운트 피하기** (Claude 결정): 결제 API 실험에서 Desktop 폴더 바인드 마운트가 컨테이너를 멈추게 했다. 그래서 호스트 폴더를 마운트하지 않는다.
- Loki·Alloy 설정: compose의 `configs:` + `content:`(설정 내용을 compose 파일 안에 직접).
- Grafana 데이터 소스·대시보드·알림: 작은 Dockerfile로 `COPY`해 이미지에 넣는다(빌드 컨텍스트는 docker CLI가 읽으므로 권한 문제가 없다).
- Docker 소켓(`/var/run/docker.sock`)은 Desktop 밖이라 마운트해도 된다.

**payment-api 변경** (Claude, `backend/payment-api`)
- `Dockerfile` 추가(Node 24, `npm ci`, 시작 시 `db:migrate` 후 서버 실행).
- `pino-http`로 요청마다 JSON 로그: `level`, `time`, `msg`, `method`, `route`(`/v1/payments/:paymentKey/cancel`처럼 경로 패턴), `status`, `durationMs`, `code`(에러 코드, 있으면), `paymentKey`(있으면). 테스트 중에는 로그를 끈다(`LOG_LEVEL=silent`). `/health`는 요청 로그에서 뺀다. 서버 시작 메시지도 로거로 찍어 모든 줄이 JSON이 되게 한다.
- `level` 정하는 규칙 (Claude 결정): **2xx와 402(카드 거절, 정상적인 업무 결과) → `info`**, **그 밖의 4xx(입력 오류, 409 충돌·처리 중, 422, 404) → `warn`**, **5xx(502 카드사 장애, 500) → `error`**. 같은 키 재요청으로 저장된 응답을 돌려준 경우는 그 응답의 상태 코드를 따른다. 그래서 「에러 로그만」은 `level="error"`로 5xx만 나온다.
- 500 에러의 `console.error`는 로거로 바꾼다.
- 기존 테스트 54개는 그대로 통과해야 한다. 요청 로그 필드는 테스트 1개로 고정한다.

**레이블 vs 로그 본문**: Alloy가 붙이는 레이블은 `service`(컨테이너 이름에서), `level`(JSON에서 뽑음) 두 개뿐. `route`·`status`·`code`는 로그 본문에 두고 LogQL `| json`으로 꺼낸다.

**트래픽 스크립트** (Claude, `build-tools/grafana-loki/scripts/traffic.ts`, `npm run traffic`)
- 초당 약 5요청으로 「결제 생성 → 승인 → 가끔 취소」를 계속 보낸다. 섞는 비율: 카드 거절 5%, 잔액 초과 취소 3%, 같은 키 재요청 3%, 금액 불일치 2%, 카드 지연(500~1500ms) 10%.
- `--incident`: 60초 동안 카드사 장애(`X-Fake-Card: fail`) 30%, 지연 2~3초 30%로 올린 뒤 평소로 돌아간다.
- `Ctrl+C`로 끈다. 매 10초 보낸 수·상태별 개수를 출력한다.
- 별도 package.json(tsx만, `fetch` 사용).

**✍️ 사용자가 하는 것**
1. LogQL 4개를 Grafana Explore에서 써 보고 `queries.md`에 결과와 함께 적는다: ① 에러 로그만, ② 분당 502 개수, ③ 승인 API 응답 시간 p95, ④ 에러 코드별 개수(최근 5분).
2. 대시보드: 패널 2개(상태별 요청 수 시계열, 승인 p95) + 로그 목록 1개를 화면에서 만들고 JSON으로 내보내 `grafana/dashboards/payment-api.json`에 저장.
3. 알림 규칙: 「1분 동안 502가 5개 넘으면」. 화면에서 만들고 내보내기(YAML)로 `grafana/alerting/rules.yaml`에 저장. `--incident`로 Firing을 확인.
4. README 「해본 것」「결과 & 배운 점」(원하면 Claude 초안).

Claude는 대시보드·알림 자리를 비워 둔 채로 데이터 소스만 넣은 Grafana를 먼저 띄우고, 사용자가 화면에서 만든 것을 파일로 저장하면 이미지에 넣어 다시 띄웠을 때 그대로 나오는지 확인한다.

## 누가 무엇을

| 항목 | 담당 |
| --- | --- |
| compose(5개 서비스), Loki·Alloy 설정, Grafana 이미지·데이터 소스(UID 고정), payment-api Dockerfile·로거, 트래픽 스크립트, README 구성과 **개념 정리 섹션 전체**(로그·지표·트레이스, Sentry vs Loki, 장애 때 보는 순서, Tempo·Mimir·Pyroscope) | Claude |
| LogQL 4개, 대시보드, 알림 규칙, README 「해본 것」「결과」 | ✍️ 사용자 |

LogQL은 커머스 주문서 때처럼 `???` 빈칸 + 「이것들을 다 써 보세요」 목록으로 안내한다.

## 확인 방법

- `docker compose up -d --build` → 다섯 컨테이너 healthy/running. `curl localhost:4000/health` 200.
- `npm run traffic` 1분 뒤 Grafana Explore에서 `{service="payment-api"}` 로그가 보이고 `| json`으로 `status`·`route`·`durationMs`가 필드로 나온다.
- `npm run traffic -- --incident` 중 분당 502 패널이 치솟고, 알림 규칙이 Pending → Firing → (장애가 끝나면) Normal.
- `docker compose down` 후 다시 `up` 해도 대시보드·알림이 그대로 있다(이미지에 들어 있어서).
- payment-api 테스트 54개 + 로그 필드 테스트 1개 통과.

## 빌더에게 맡기는 것

- Alloy 설정 문법 세부(discovery·relabel·loki.process 단계), Loki 단일 바이너리 설정값.
- 트래픽 스크립트 출력 모양.
