# ts-pattern · es-toolkit

> 📅 2026-12-01 ~ 12-06 · 🏷️ ts-pattern, es-toolkit, lodash, 타입 좁히기, 번들 크기

## 🎯 목적 / 질문

- 분기를 하나 빠뜨렸을 때 컴파일 에러가 나게 하려면? switch와 ts-pattern `match().with().exhaustive()`는 무엇이 다른가?
- es-toolkit은 lodash와 무엇이 다른가? (쓰는 법, 타입, 번들 크기)

공부 위주 실험이다. 앱은 만들지 않고, 작은 예제를 `tsx`로 실행하고 `tsc`로 타입을 검사한다.

## 🛠️ 환경

|            | 버전                       |
| ---------- | -------------------------- |
| Node       | 24.15.0 (`.nvmrc`)         |
| TypeScript | 5.9                        |
| ts-pattern | 5.9                        |
| es-toolkit | 1.53                       |
| lodash     | 4.18 (`lodash`, `lodash-es`) |
| esbuild    | 0.28 (번들 크기 측정용)    |
| tsx        | 4.23 (TS 파일 바로 실행)   |

## ▶️ 실행 방법

```bash
nvm use
npm install
npm run typecheck   # tsc --noEmit
npm run match       # switch vs ts-pattern
npm run toolkit     # lodash vs es-toolkit
npm run size        # 번들 크기 표
```

## 📁 구성

```
ts-pattern-es-toolkit/
├── src/
│   ├── match.ts     # 주문 상태 문구를 switch와 ts-pattern으로 각각 만든다
│   └── toolkit.ts   # groupBy · pick · debounce를 lodash와 es-toolkit으로 각각 쓴다
└── scripts/
    └── size.ts      # esbuild로 minify 번들을 만들어 바이트·gzip 크기를 표로 찍는다
```

## 🔬 해본 것

**ts-pattern (`src/match.ts`)**

1. 주문 상태 4가지(`pending`·`paid`·`shipping`·`canceled`)를 판별 유니온 타입으로 만들고, 상태마다 문구를 돌려주는 함수를 두 번 썼다.
   - `labelBySwitch`: `switch (status.type)`, `default` 없음, 반환 타입 `: string`
   - `labelByMatch`: `match(status).with({ type: ... }, ...)` 4개 + `.exhaustive()`
   - 두 함수 모두 `case`·`.with()` 안에서 `status`가 그 상태 타입으로 좁혀져서 `paidAt`·`trackingNo`·`reason`을 바로 쓸 수 있었다.
2. 상태를 하나 늘렸다: `| { type: 'refunded'; amount: number }`. 함수는 그대로 두고 `npm run typecheck`를 돌렸다.
3. 2번 상태에서 `labelBySwitch`의 반환 타입 `: string`만 지우고 다시 돌렸다.
4. 확인 후 `refunded`는 지웠다.

**es-toolkit (`src/toolkit.ts`)**

5. `groupBy`: 상품 5개를 category별로 묶었다. es-toolkit에도 lodash처럼 `groupBy(products, 'category')`를 먼저 써 봤다.
6. `pick`: 상품 하나에서 `name`, `price`만 꺼냈다. 그다음 두 라이브러리 모두 키를 `'nme'`로 오타 내고 타입 검사와 실행 결과를 봤다.
7. `debounce`: 100ms debounce 함수를 만들고 `for`문으로 5번 바로 불렀다.
   - 대기 시간을 1000ms로 늘려서 다시 불렀다.
   - 대기 시간을 100ms로 되돌리고, 호출을 `setTimeout(run, i * 150)`으로 150ms 간격을 두고 불렀다.
   - es-toolkit `debounce`로도 100ms 함수를 만들어 `for`문으로 5번 바로 불렀다.

**번들 크기 (`scripts/size.ts`)**

8. `lodash` · `lodash-es` · `es-toolkit`에서 같은 import 문(`import { debounce } from '...'`)으로 함수를 가져와 esbuild로 minify 번들을 만들고 크기를 쟀다.

## ✅ 결과 & 배운 점

**분기를 빠뜨렸을 때 (2·3번)**

| | 반환 타입 `: string` 있음 | 반환 타입 없음 |
| --- | --- | --- |
| switch | `TS2366: Function lacks ending return statement and return type does not include 'undefined'` | **에러 없음.** 반환 타입이 `string \| undefined`로 추론되고, `refunded`가 오면 `undefined`를 돌려준다 |
| ts-pattern | `NonExhaustiveError<{ type: "refunded"; amount: number; }>` | 같은 에러 |

- switch는 **반환 타입을 적고 `default`가 없을 때만** 빠진 분기를 잡는다. 그때도 「끝에 return이 없다」고만 하고, 무엇이 빠졌는지는 알려 주지 않는다.
- 반환 타입을 지우면 컴파일이 통과해서, 화면에 `undefined`가 찍히는 버그가 그대로 배포될 수 있다.
- ts-pattern `.exhaustive()`는 반환 타입과 상관없이 항상 잡고, **빠진 경우(`refunded`)를 이름으로** 알려 준다.
- switch에서도 `default: { const _never: never = status }`를 두면 빠진 분기를 잡을 수 있다. `.exhaustive()`는 이 검사를 라이브러리가 대신 해 주는 셈이다. (이 패턴은 직접 돌려 보지 않았다.)

**lodash vs es-toolkit: 쓰는 법과 타입 (5·6번)**

| | lodash | es-toolkit |
| --- | --- | --- |
| `groupBy` 두 번째 인자 | 문자열 키 `'category'`, 함수 등 여러 모양 | **함수만** `(item) => item.category`. 문자열을 넣으면 `TS2345` |
| `pick` 키 오타 `'nme'` | 타입 검사 통과 | `TS2820: Type '"nme"' is not assignable to type '"category" \| "price" \| "id" \| "name"'. Did you mean '"name"'?` |
| `pick` 오타 실행 결과 | `{ price: 12900 }` | `{ price: 12900 }` |

- 결과 값은 두 라이브러리가 같았다. `groupBy`·`pick` 출력이 그대로 일치했다.
- `pick` 오타는 두 쪽 모두 실행하면 없는 키를 **조용히 버린다.** 차이는 es-toolkit이 키 타입을 `keyof T`로 막아서 오타를 **컴파일할 때** 잡는다는 것이다.
- ts-pattern과 같은 이야기다: 런타임에 조용히 틀리는 것을 컴파일 에러로 당겨 온다.

**debounce (7번)**

| 호출 간격 | 대기 시간 | 실행 횟수 |
| --- | --- | --- |
| 거의 0ms (`for`문으로 바로) | 100ms | 1번 |
| 거의 0ms | 1000ms | 1번 |
| 150ms (`setTimeout(run, i * 150)`) | 100ms | 5번 |

- es-toolkit `debounce`도 같은 조건(바로 5번, 100ms)에서 1번 실행됐다. 쓰는 법(`debounce(함수, 대기 시간)`)도 lodash와 같다.

- debounce는 호출이 올 때마다 타이머를 다시 시작하고, **마지막 호출 뒤로 대기 시간만큼 조용하면** 한 번 실행한다.
- 그래서 대기 시간을 늘려도 횟수는 그대로였다. 바뀌는 건 호출 간격이 대기 시간보다 길어질 때다.
- 예: 검색창에서 타이핑을 멈췄을 때만 API를 부른다. `throttle`은 「대기 시간마다 최대 한 번」이라 연달아 불러도 여러 번 실행된다.

**번들 크기 (8번)** minify, 괄호 안은 gzip

| 가져온 함수 | lodash | lodash-es | es-toolkit |
| --- | --- | --- | --- |
| debounce | 72.1 KB (26.2 KB) | 2.8 KB (1.4 KB) | 0.5 KB (0.3 KB) |
| groupBy | 72.1 KB (26.2 KB) | 16.8 KB (6.5 KB) | 0.1 KB (0.1 KB) |
| pick | 72.1 KB (26.2 KB) | 9.3 KB (3.8 KB) | 0.1 KB (0.1 KB) |
| debounce, groupBy, pick | 72.1 KB (26.3 KB) | 20.1 KB (7.8 KB) | 0.7 KB (0.4 KB) |

- **lodash는 무엇을 가져와도 72.1 KB.** CommonJS라 번들러가 안 쓰는 함수를 버리지 못한다(트리 셰이킹 불가). 이름 하나만 import해도 라이브러리 전체가 딸려 온다.
- **lodash-es는 ESM이라 줄지만 groupBy가 16.8 KB.** lodash `groupBy`는 함수·문자열·객체·배열을 다 받는다. 그 유연함을 처리하는 내부 코드가 같이 딸려 온다. 5번의 「문자열 키를 받나」 차이가 그대로 크기 차이다.
- **es-toolkit은 0.1~0.5 KB.** ESM이고, 함수마다 한 가지 방식만 받아서 딸려 오는 코드가 거의 없다. 세 함수를 합쳐도 gzip 0.4 KB로, lodash의 약 1/65이다.
- es-toolkit에는 lodash와 같은 방식(문자열 키 등)을 받는 `es-toolkit/compat`도 있다(설치된 패키지에 `compat/array/groupBy`가 있는 것까지 확인). 기존 lodash 코드를 옮길 때 쓰는 호환판이다. compat의 크기는 재 보지 않았다.

## 🔗 참고 링크

- [ts-pattern](https://github.com/gvergnaud/ts-pattern)
- [es-toolkit](https://es-toolkit.dev/)
- [es-toolkit 호환성 (compat)](https://es-toolkit.dev/compatibility.html)
- [lodash](https://lodash.com/docs/)
