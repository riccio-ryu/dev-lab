# Grafana + Loki

> 📅 2026-12-26 ~ 12-27 · 🏷️ Grafana, Loki, LogQL, Grafana Alloy, pino, Docker Compose, 대시보드, 알림, provisioning

## 🎯 목적 / 질문

- 로그·지표·트레이스는 각각 어떤 질문에 답하나?
- 브라우저 에러는 Sentry로, 서버 로그는 Loki로 나누는 이유는?
- 서버 로그를 모아 검색하고, 그 로그로 대시보드와 알림을 만들려면 무엇이 필요한가?
- 장애가 나면 어디부터 보나?

로그를 보내는 앱은 [payment-api](../../backend/payment-api)(가짜 PG사 결제 API)다. 「카드사 장애가 지난 1분에 몇 번?」, 「승인 응답 시간 p95」처럼 의미 있는 질문을 던질 수 있고, 트래픽 스크립트로 카드사 장애를 일부러 만들어 대시보드와 알림으로 찾아낼 수 있다.

## 🛠️ 환경

| | 버전 |
| --- | --- |
| Grafana | 13.1.13 |
| Loki | 3.7.11 (단일 바이너리, 로컬 디스크, tsdb v13) |
| Grafana Alloy | 1.23.0 (로그 수집기, Promtail의 후속) |
| PostgreSQL | 18 (payment-api용) |
| payment-api 로거 | pino 10.4 · pino-http 11 |
| Node | 24.15.0 (`.nvmrc`, 트래픽 스크립트) |
| Docker | OrbStack |

## ▶️ 실행 방법

```bash
docker compose up -d --build     # db, payment-api, loki, alloy, grafana
nvm use && npm install
npm run traffic                  # 초당 약 5건 결제 흐름 (Ctrl+C로 끄면 합계 출력)
npm run traffic -- --incident    # 120초 동안 카드사 장애 30%, 지연 2~3초 30%
docker compose down              # 로그·DB는 볼륨에 남는다 (-v를 붙이면 지운다)
```

- Grafana: http://localhost:3001 (로그인 없이 관리자, 로컬 전용)
  - 대시보드: Dashboards → `dev-lab` → `payment-api`
  - 알림: Alerting → Alert rules → `카드사 장애 (분당 502 > 5)`
  - 직접 검색: Explore → Loki ([queries.md](./queries.md)의 쿼리 4개)
- payment-api: http://localhost:4000

`--incident`는 `--` 없이 `npm run traffic --incident`로 쓰면 npm이 옵션을 가로채서 스크립트에 전달되지 않는다.

## 📁 구성

```
grafana-loki/
├── docker-compose.yml          # 서비스 5개 + Loki·Alloy 설정(configs: content:)
├── grafana/
│   ├── Dockerfile              # 아래 파일을 이미지에 COPY
│   ├── provisioning/
│   │   ├── datasources/loki.yaml     # Loki 데이터 소스 (uid: loki 고정)
│   │   └── dashboards/dashboards.yaml
│   ├── dashboards/payment-api.json   # 화면에서 만들고 내보낸 대시보드
│   └── alerting/rules.yaml           # 화면에서 만들고 내보낸 알림 규칙
├── scripts/traffic.ts          # 결제 생성 → 승인 → 취소 트래픽, --incident
└── queries.md                  # LogQL 4개와 결과
```

payment-api 쪽 변경(`backend/payment-api`): pino 요청 로그, `Dockerfile`, 로그 필드 테스트 7개.

```
payment-api ──stdout(JSON 한 줄)──▶ Docker ──소켓──▶ Alloy ──push──▶ Loki ◀──LogQL── Grafana
                                                    (레이블 붙이기)    (저장)          (검색·대시보드·알림)
```

**호스트 폴더는 마운트하지 않는다.** 결제 API 실험에서 macOS가 Desktop 폴더 접근을 막아 컨테이너가 멈춘 적이 있다. Loki·Alloy 설정은 compose 파일 안에(`configs:` + `content:`), Grafana 설정·대시보드·알림은 `COPY`로 이미지에 넣었다. Docker 소켓은 Desktop 밖이라 괜찮다.

## 📚 개념 정리

### 로그 · 지표 · 트레이스

| | 무엇 | 답하는 질문 | 이번 실험 | 대표 도구 |
| --- | --- | --- | --- | --- |
| **로그** | 일이 생길 때마다 남기는 한 줄 (텍스트·JSON) | 「**무슨 일**이 있었나? 이 결제는 왜 실패했나?」 | ✅ payment-api 요청 로그 | Loki, Elasticsearch |
| **지표** | 시간에 따라 바뀌는 숫자 (요청 수, 응답 시간, CPU) | 「**얼마나**? 평소보다 많나? 언제부터?」 | △ 로그에서 계산 (`count_over_time`) | Prometheus, Mimir |
| **트레이스** | 요청 하나가 여러 서비스를 지나간 경로와 구간별 시간 | 「**어디서** 느렸나? 어느 서비스 탓인가?」 | ❌ 개념만 | Tempo, Jaeger |

- 지표는 싸고 빠르다. 숫자만 모으니 오래 보관하고 알림 걸기 좋다. 대신 「왜」는 모른다.
- 로그는 자세하다. 대신 양이 많아 비싸고, 숫자로 보려면 매번 세야 한다.
- 이번에는 Prometheus 없이 **로그에서 지표를 계산**했다(LogQL 지표 쿼리). 작은 서비스는 이걸로 충분하지만, 요청이 많아지면 매번 로그를 세는 게 느리고 비싸서 앱이 지표를 따로 내보내는 게(Prometheus) 보통이다.

### Sentry vs Loki

| | Sentry | Loki |
| --- | --- | --- |
| 모으는 것 | **에러(예외)** 하나하나: 스택 트레이스, 브라우저·사용자 정보, 직전 행동(breadcrumb) | **모든 로그 줄**: 정상 요청까지 |
| 묶는 방식 | 같은 에러를 **이슈**로 묶고 몇 명이 겪었는지 센다 | 묶지 않는다. 레이블로 고르고 LogQL로 센다 |
| 잘하는 것 | 「이 에러는 코드 어디서, 어떤 사용자에게?」, 소스맵으로 원래 코드 줄 | 「지난 1분에 502가 몇 번?」, 정상 요청의 응답 시간, 에러 전후의 흐름 |
| 이번 실험에서 맡긴 곳 | 브라우저(FE) 에러 ([sentry 실험](../../frontend/sentry)) | 서버 요청 로그 |

**나누는 이유.** 브라우저 에러는 사용자 기기에서 나서 서버 로그에 안 남는다. Sentry가 SDK로 직접 모아 스택 트레이스까지 보여 준다. Sentry도 서버에서 쓰고, 처리 못 한 5xx 예외는 서버 SDK가 잡는다. 하지만 카드 거절(402)은 예외가 아니라 정상적인 업무 결과라 Sentry에 안 간다. 그리고 Sentry는 에러를 하나씩 묶어 보여 줄 뿐, 「전체 요청 중 몇 %가 실패했나」, 「분당 몇 번」, 「정상 요청의 응답 시간」은 모른다. 이건 **정상 요청까지 모든 요청 로그**가 있어야 셀 수 있고, 그게 Loki의 일이다.

### 레이블 vs 로그 본문

Loki는 로그 내용 전체를 색인하지 않고 **레이블만 색인**한다. 그래서 싸다. 레이블 값 조합 하나가 「스트림」 하나가 된다.

| 레이블 (Alloy가 붙임) | 본문에 둔 것 (`\| json`으로 꺼냄) |
| --- | --- |
| `service` (compose 서비스 이름), `level` | `method`, `route`, `status`, `durationMs`, `code`, `paymentKey` |

- `paymentKey`를 레이블로 넣으면 결제 한 건마다 스트림이 하나씩 생겨 인덱스가 계속 커진다. 값의 종류가 적은 것만 레이블로 둔다.
- 이번 쿼리 ③에서 같은 문제를 다른 모양으로 만났다. 지표 쿼리에서 `| json`이 꺼낸 필드도 결과의 레이블이 돼서, `by (route)`로 묶지 않으면 paymentKey마다 선이 하나씩 생겨 「maximum number of series (500)」 에러가 났다.
- Loki가 `service_name`(서비스 이름)과 `detected_level`(구조화 메타데이터)을 스스로 붙이기도 한다.

### LogQL 두 종류

| | 모양 | 결과 | 쓰는 곳 |
| --- | --- | --- | --- |
| **로그 쿼리** | `{service="payment-api", level="error"}` | 로그 줄 목록 | Explore, 대시보드 로그 패널 |
| **지표 쿼리** | `sum(count_over_time({...} \| json \| status = 502 [1m]))` | 시간별 숫자 | 그래프, 알림 |

읽는 순서: `{레이블}`로 스트림 고르기(빠름) → `| json`으로 본문 풀기 → `| status = 502`로 거르기 → `count_over_time(...[1m])`이나 `quantile_over_time(0.95, ... | unwrap durationMs [1m])`로 숫자 만들기.

### 대시보드·알림을 파일로 (provisioning)

Grafana 화면에서 만든 대시보드·알림은 Grafana 내부 DB에만 있다. 이 compose는 Grafana에 볼륨이 없어서 컨테이너를 다시 만들면 사라진다. 그래서 화면에서 만들고 → JSON·YAML로 내보내서 → `grafana/` 아래 파일로 두고 → 이미지에 넣었다. Grafana가 뜰 때 이 파일을 읽어 다시 만든다(provisioning). 이렇게 만든 규칙은 「파일에서 왔다」(provenance: file)고 표시되고 화면에서 고칠 수 없다. 고치려면 파일을 바꾼다.

- 데이터 소스 UID를 `loki`로 고정했다. 대시보드·알림 파일은 데이터 소스를 UID로 가리키므로, UID가 매번 바뀌면 다시 띄웠을 때 연결이 끊긴다.
- 대시보드는 「Share dashboard with another instance」를 끄고 내보냈다. 켜면 데이터 소스가 `${DS_LOKI}` 변수로 바뀌어 provisioning에서 그대로 못 쓴다.

### 장애가 나면 보는 순서

1. **알림이 울린다** (지표): 「분당 502 > 5」가 1분 넘게 이어짐 → Firing.
2. **대시보드로 크기와 시점을 본다** (지표): 언제 시작했나? 502만 늘었나, 응답 시간(p95)도 같이 올랐나? 다른 상태 코드는 평소대로인가?
3. **로그로 원인을 좁힌다** (로그): `level!="info"` 로그 패널이나 `| json | status = 502`로 실제 줄을 열어 `code`(CARD_UNAVAILABLE), `route`(/confirm만?)를 본다. 우리 서버 문제인지 카드사(외부) 문제인지 가른다.
4. **느린 구간을 찾는다** (트레이스, 이번엔 없음): 서비스가 여럿이면 요청 하나가 어느 서비스·DB·외부 호출에서 시간을 썼는지 본다.
5. **사용자 쪽 영향** (Sentry): 결제 실패 화면에서 브라우저 에러가 함께 늘었나?

### Tempo · Mimir · Pyroscope (개념만)

Grafana Labs의 「LGTM」 스택은 Loki(로그) · Grafana(화면) · Tempo(트레이스) · Mimir(지표)다.

| | 무엇 | 언제 |
| --- | --- | --- |
| **Tempo** | 트레이스 저장소. 앱이 OpenTelemetry로 구간(span)을 보낸다 | 서비스가 여럿이라 「어디서 느린지」 로그만으로 못 찾을 때. 로그에 trace ID를 넣으면 Grafana에서 로그 ↔ 트레이스를 오갈 수 있다 |
| **Mimir** | Prometheus 지표를 오래, 많이 저장하는 저장소 (Prometheus 호환) | Prometheus 한 대로 감당이 안 될 때, 여러 클러스터의 지표를 한곳에 |
| **Pyroscope** | 연속 프로파일링: 함수별로 CPU·메모리를 얼마나 썼나 | 「느린 구간」을 찾은 뒤 그 안에서 어떤 함수가 시간을 먹는지 볼 때 |

## 🔬 해본 것

1. payment-api에 pino-http를 붙여 요청마다 JSON 한 줄을 찍게 했다. 필드는 `method`, `route`(경로 패턴), `status`, `durationMs`, `code`, `paymentKey`. 레벨은 2xx와 402(카드 거절, 정상 업무 결과)는 `info`, 그 밖의 4xx는 `warn`, 5xx는 `error`. `/health`는 뺐다. 로그 필드 테스트 7개를 먼저 쓰고 구현했다(기존 테스트 54개 + 7개 통과).
2. compose로 db · payment-api · Loki · Alloy · Grafana를 띄웠다. Alloy는 Docker 소켓으로 이 프로젝트의 컨테이너만 찾아 출력을 읽고, JSON의 `level`만 레이블로 뽑아 Loki로 보낸다.
3. 트래픽 스크립트(`scripts/traffic.ts`)로 결제 생성 → 승인 → 취소를 초당 약 5건 보냈다. 카드 거절 5%, 지연 10%, 금액 불일치 2%, 같은 키 재요청 3%, 잔액 초과 취소 3%를 섞었다. `--incident`는 60초 동안 카드사 장애 30%, 지연 2~3초 30%.
4. Explore에서 LogQL 4개(에러 로그, 분당 502, 승인 p95, 에러 코드별 개수)를 써 보고 결과를 [queries.md](./queries.md)에 적었다.
5. 대시보드(상태별 요청 수, 승인 p95, warn·error 로그 목록)를 화면에서 만들고 JSON으로 내보냈다.
6. 알림 규칙 「카드사 장애 (분당 502 > 5)」를 만들고 YAML로 내보냈다(평가 1분마다, 1분 넘게 이어지면 Firing).
7. 두 파일을 이미지에 넣고 Grafana를 다시 만들고, `docker compose down` → `up` 해서 그대로 나오는지 봤다. 그다음 `--incident`를 흘려 알림 상태가 바뀌는 걸 15초마다 기록했다.

## ✅ 결과 & 배운 점

### 장애를 만들어 찾아내기

| | 평소 | `--incident` 중 |
| --- | --- | --- |
| `level="error"` 로그 | 0줄 | 1분 동안 약 80줄 (전부 502 · CARD_UNAVAILABLE) |
| 분당 502 | 0 | 최고 73 |
| 승인 응답 시간 p95 | 약 700~1,070ms | 약 2,700ms |

알림 상태 (15초마다 기록):

```
12:14:30  Normal
12:15:00  Pending      ← 분당 502가 5를 넘음
12:16:00  Firing       ← 1분(pending period) 동안 계속 넘음
12:17:01  Recovering   ← 장애는 끝났지만 keepFiringFor 1분
12:18:01  Normal
```

- **장애 시작부터 Firing까지 약 1분 30초.** 평가 주기(1m) + 대기(1m) 때문이다. 대기를 0으로 하면 빨리 울리지만 한 번 튄 값에도 울린다. 빨리 알기와 헛알림 사이에서 고르는 값이다.
- **합계만 보면 장애가 묻힌다.** 최근 15분 에러 코드 순위는 CARD_DECLINED 178 · CANCEL_AMOUNT_EXCEEDED 135 · PAYMENT_MISMATCH 83이었고, 장애의 CARD_UNAVAILABLE(약 80)은 3위 안에 못 들었다. 평소 조금씩 나는 에러가 쌓이면 1분짜리 장애보다 많다. 장애는 분당 그래프로 봐야 보인다.
- **레벨을 어떻게 정하느냐가 「에러 로그만」의 뜻을 정한다.** 카드 거절(402)을 `error`로 찍었다면 평소에도 에러 로그가 분당 수십 줄이라 진짜 장애가 섞였을 것이다.

### 막혔던 것

- **로그가 Loki에 안 들어왔다.** Alloy의 컨테이너 찾기는 기본 1분마다라서, Alloy보다 늦게 뜬 payment-api를 한동안 못 봤다. `refresh_interval = "5s"`와 「payment-api가 healthy가 된 뒤 Alloy 시작」으로 고쳤다.
- **Alloy가 바로 종료됐다.** 「illegal character U+0023 '#'」. Alloy 설정 문법은 주석이 `#`이 아니라 `//`다. compose YAML 안에 들어 있어서 `#`을 쓰기 쉽다.
- **「No logs volume available」 / No data.** Explore 기본 시간 범위가 최근 1시간인데 로그는 19시간 전 것이었다. 대시보드는 저장할 때 시간 범위가 절대 시각으로 들어가서 No data가 나왔고, `now-30m`으로 바꿨다. 데이터가 없을 땐 먼저 시간 범위와 트래픽이 켜져 있는지 본다.
- **쿼리 ③이 500 series 에러.** 위 「레이블 vs 로그 본문」 참고. `by (route)`로 묶었다.
- **Grafana 13 화면이 문서와 달랐다.** 「Add visualization」 버튼 대신 오른쪽 Add 창의 패널 카드로 만든다. 내보내기는 「Export as code」에서 Model을 **Classic**으로 골라야 provisioning에 쓸 수 있는 JSON이 나온다.
- **알림 규칙 내보내기.** 화면 내보내기가 안 돼서 provisioning API(`/api/v1/provisioning/alert-rules/export?format=yaml`)로 받았다. 두 군데를 고쳤다.
  - `noDataState: NoData` → `OK`: 502가 하나도 없으면 쿼리 결과가 비어서 장애가 끝나도 Normal이 아니라 No Data에 머문다.
  - 연락처 지정(`receiver: empty`)을 빼고 기본 알림 정책을 따르게 했다. 이름에 묶이면 다른 Grafana에서 불러올 때 깨질 수 있다.
- **60초 장애는 가끔 Firing까지 못 간다.** Firing에는 1분 간격의 평가 두 번이 모두 「1분 창 안에 502 > 5」여야 한다. 첫 평가가 장애 막바지에 걸리면 두 번째 평가 땐 이미 장애가 끝나서 Pending → Normal로 끝난다(대략 8번에 1번). 위 기록은 60초로 성공한 경우이고, 리뷰에서 이 점을 짚어서 `--incident` 기본값을 120초로 늘렸다.
- **5xx 로그 줄마다 가짜 스택이 붙어 있었다.** pino-http가 5xx 응답이면 「failed with status code 502」라는 Error를 만들어 넣는데, 스택이 로거 내부를 가리켜서 로거가 터진 것처럼 보였다. 요청 줄에서는 빼고(`customErrorObject`) 테스트로 고정했다.

## 🔗 참고 링크

- [Grafana Loki](https://grafana.com/docs/loki/latest/) · [LogQL](https://grafana.com/docs/loki/latest/query/) · [Label best practices](https://grafana.com/docs/loki/latest/get-started/labels/bp-labels/)
- [Grafana Alloy: loki.source.docker](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.docker/)
- [Grafana provisioning](https://grafana.com/docs/grafana/latest/administration/provisioning/) · [Alerting provisioning API](https://grafana.com/docs/grafana/latest/developers/http_api/alerting_provisioning/)
- [pino-http](https://github.com/pinojs/pino-http)
