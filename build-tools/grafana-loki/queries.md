# LogQL 쿼리 4개 ✍️

Grafana(http://localhost:3001) → **Explore** → 데이터 소스 **Loki** → 오른쪽 **Code** 탭에 쓰고 `Shift + Enter`.
쓰기 전에 다른 터미널에서 `npm run traffic`을 켜 둔다. 시간 범위는 **Last 15 minutes**.

LogQL은 두 단계로 읽는다.

```
{service="payment-api"}          ← ① 로그 고르기: 레이블로 어느 로그 묶음인지 (빠르다)
  | json                         ← ② 본문 풀기: JSON 필드(status, route, durationMs …)를 꺼낸다
  | status = 502                 ← ③ 거르기: 꺼낸 필드로 조건
```

`count_over_time(... [1m])`처럼 감싸면 「1분 동안 몇 줄」 같은 **숫자(지표)**가 되고, 그래프로 그릴 수 있다.

---

## ① 에러 로그만 보기

레이블 `level`로 고른다. 5xx만 `error`로 찍히게 정해 두었다.

```logql
{service="payment-api", level="error"}
```

## 결과 (몇 줄이 나왔고, 어떤 status·code였나):

- 평소 트래픽에서는 0줄. 장애 1분(10:31~10:32) 동안 약 80줄
- 전부 status 502, code CARD_UNAVAILABLE (카드사 장애). 카드 거절(402)은 info라서 여기 안 나온다

## ② 분당 502 개수

```logql
sum(count_over_time({service="payment-api"} | json | status = 502 [1m]))
```

## 평소에는 몇 개? `npm run traffic -- --incident` 중에는 몇 개까지 올라갔나:

- 평소 0 → 장애 중 최고 분당 73 → 장애가 끝나고 1분 안에 다시 0
- 그래프가 「언제 시작해서, 얼마나 심했고, 언제 끝났나」를 한눈에 보여 준다

## ③ 승인 API 응답 시간 p95 (ms)

`unwrap`은 「이 필드의 숫자 값을 쓴다」는 뜻이다. p95는 가장 느린 5%가 시작되는 값.

끝의 `by (route)`가 없으면 `| json`이 꺼낸 필드(paymentKey 등)마다 따로 계산해서 결제 한 건마다 줄이 하나씩 생긴다.
시간 범위가 길면 Loki가 「maximum number of series (500) reached」 에러를 낸다. `by (route)`로 경로별 하나로 묶는다.

```logql
quantile_over_time(0.95, {service="payment-api"} | json | route = "/v1/payments/confirm" | unwrap durationMs [1m]) by (route)
```

## 평소 / 장애 중(2~3초 지연) 값:

- 평소 약 700~1,070ms → 장애 중 약 2,700ms

- 처음에는 by (route) 없이 써서 「maximum number of series (500)」 에러가 났다. | json이 꺼낸 paymentKey마다 선이 하나씩 생겼기 때문

## ④ 에러 코드별 개수 (최근 5분)

`code`가 있는 줄만 모아 code별로 센다. **Table** 보기로 바꾸면 보기 쉽다.

```logql
sum by (code) (count_over_time({service="payment-api"} | json | code != "" [5m]))
```

## 가장 많은 코드 3개:

- 최근 15분: CARD_DECLINED 178 · CANCEL_AMOUNT_EXCEEDED 135 · PAYMENT_MISMATCH 83

- 장애의 CARD_UNAVAILABLE(약 80)은 3위 안에 못 들었다. 평소 조금씩 나는 에러가 15분 쌓이면 1분짜리 장애보다 많다 → 합계보다 분당 그래프(②)로 봐야 장애가 보인다
