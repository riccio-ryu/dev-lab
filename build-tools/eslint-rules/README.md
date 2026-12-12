# ESLint 룰

> 📅 2026-12-11 ~ 12-12 · 🏷️ ESLint, flat config, 커스텀 룰, AST, RuleTester, Oxlint, Biome, Prettier, GitHub Actions

## 🎯 목적 / 질문

- ESLint · Oxlint · Biome · Prettier는 각각 무엇을 하나? 같은 코드에 돌리면 무엇을 잡고, 얼마나 걸리나?
- 팀 규칙을 강제하려면? 설정만으로 되는 경우(`no-restricted-imports`)와 커스텀 룰을 만들어야 하는 경우는 어떻게 다른가?
- 커스텀 룰은 어떻게 만들고, 어떻게 테스트하나?

팀 규칙은 「금액 표시는 `formatPrice`로」를 골랐다. `` `${price}원` ``이나 `price + '원'`처럼 금액 문자열을 직접 만들면 에러를 낸다. (`formatPrice`는 [pnpm-turborepo-vitest](../pnpm-turborepo-vitest)의 `@lab/utils`에서 복사했다.)

## 🛠️ 환경

| | 버전 |
| --- | --- |
| Node | 24.15.0 (`.nvmrc`) |
| ESLint | **9.39** (10이 최신이지만 jsx-a11y · eslint-plugin-import가 아직 `^9`까지만 지원) |
| typescript-eslint | 8.x |
| 플러그인 | react-hooks 7 · jsx-a11y 6 · import 2 (+ eslint-import-resolver-typescript 4) |
| Oxlint | 1.97 |
| Biome | 2.6 |
| Prettier | 3.10 |
| Vitest | 5.x (RuleTester 실행) |

## ▶️ 실행 방법

```bash
nvm use
npm install
npm run typecheck     # tsc --noEmit
npm run lint          # 규칙을 지킨 코드만 (CI와 같음, examples/bad 제외) → 에러 0
npm test              # 커스텀 룰 RuleTester 12개
npm run lint:bad      # 일부러 어긴 코드에 ESLint → 에러 10, 경고 3
npm run lint:oxlint   # 같은 코드에 Oxlint
npm run lint:biome    # 같은 코드에 Biome
npm run format:check  # 같은 코드에 Prettier
npm run bench         # 위 도구들 시간 비교 표
```

## 📁 구성

```
eslint-rules/
├── eslint.config.js            # flat config: 추천 룰 + 플러그인 4개 + no-restricted-imports + 로컬 플러그인 lab
├── .oxlintrc.json              # Oxlint: 같은 룰 + jsPlugins로 커스텀 룰
├── biome.json                  # Biome: 기본 룰 + noRestrictedImports + GritQL 플러그인
├── .prettierrc
├── rules/
│   ├── no-raw-price-format.js       # 커스텀 룰 (ESLint · Oxlint 공용)
│   ├── no-raw-price-format.test.js  # RuleTester 테스트 (valid 5, invalid 7)
│   ├── no-raw-price-format.grit     # 같은 규칙을 Biome용 GritQL로 다시 쓴 것
│   └── oxlint-plugin.js             # Oxlint JS 플러그인 진입점 (룰 파일을 그대로 export)
├── src/                        # 규칙을 지킨 코드 (price.ts, ProductCard.tsx)
├── examples/bad/               # 일부러 어긴 코드 (hooks, a11y, imports, price)
└── scripts/bench.ts            # 도구별 실행 시간 측정
```

CI는 [`.github/workflows/eslint-rules.yml`](../../.github/workflows/eslint-rules.yml)이다. 이 폴더가 바뀐 PR에서만 `typecheck → lint → test`를 돌린다.

## 📚 개념 정리

### 도구 역할

| | 정체 | 하는 일 | 바꾸려는 대상 |
| --- | --- | --- | --- |
| **ESLint** | JS로 만든 린터 | 코드 규칙 검사 (+ 일부 자동 수정) | (기준) |
| **Prettier** | JS로 만든 포매터 | 코드 모양(따옴표, 줄바꿈, 들여쓰기) 정리 | (기준) |
| **Oxlint** | Rust 린터 (Oxc 프로젝트) | 검사만 | ESLint |
| **Biome** | Rust 린터 + 포매터 (Rome의 후속) | 검사 + 정리 | ESLint + Prettier 둘 다 |

**린터와 포매터는 다르다.** 린터는 "버그나 팀 규칙 위반"을 찾고, 포매터는 "모양"만 바꾼다. Prettier는 이번 위반 예제에서 lint 위반을 하나도 못 잡았다.

### Oxlint · Biome은 왜 생겼나

ESLint의 문제 두 가지 때문이다.

1. **느리다.** JS라 기본으로 한 스레드에서 파일을 하나씩 처리한다. Rust 도구는 네이티브 코드에 모든 CPU 코어를 쓴다. 파일 5개에서는 체감이 안 되지만, 파일 수천 개 모노레포에서는 ESLint가 몇 분씩 걸려 CI와 에디터가 느려진다.
2. **설정이 복잡하다.** 이 폴더만 봐도 플러그인 4개, resolver, 오탐 끄기, Prettier가 따로 있다. 실무에서는 둘이 싸우지 않게 `eslint-config-prettier`까지 깐다. Biome은 도구 하나, 설정 하나로 끝내려고 만들어졌다.

### 언제 무엇을 쓰나

| 상황 | 고를 것 | 이유 |
| --- | --- | --- |
| 새 프로젝트를 단순하게 시작 | **Biome** | 설치 하나, 설정 하나로 lint + format. 흔한 룰(훅, 접근성, import 제한)은 기본으로 있다 |
| 이미 ESLint를 쓰는 큰 프로젝트를 빠르게 | **Oxlint를 ESLint 앞에** | 룰 이름이 같아서 옮기기 쉽고, 직접 만든 ESLint 룰도 그대로 돈다. 겹치는 룰은 `eslint-plugin-oxlint`가 ESLint에서 꺼 준다 |
| 타입 정보를 보는 룰, 큰 플러그인 생태계, 커스텀 룰이 필요 | **ESLint 유지** | 예: `no-floating-promises`(await 빠진 Promise)는 TS 타입 검사기를 돌려야 해서 ESLint 쪽이 가장 성숙하다 |

Biome의 약점: ESLint 플러그인을 못 쓰고, 커스텀 룰은 GritQL로 새로 써야 하며 표현력이 약하다. Oxlint의 약점: 포매터가 아니라서 Prettier는 따로 둬야 한다.

### 커스텀 룰 파일의 모양

룰 파일은 ESLint가 정한 `{ meta, create }` 객체 하나다.

| 부분 | 하는 일 | 없으면 |
| --- | --- | --- |
| `meta.messages` | 메시지 목록. 키가 `messageId`, 값이 실제 문구 | `messageId`를 못 씀 |
| `meta.schema` | 사용자가 주는 옵션(`allowIn`)의 모양 검사 | ESLint 9에서는 옵션을 주면 에러 |
| `meta.defaultOptions` | 옵션을 안 줬을 때 기본값 (`allowIn: ['formatPrice']`) | |
| `meta.hasSuggestions` | "이 룰은 고치기 제안을 낸다"는 신고 | `suggest`를 쓰면 에러 |
| `create(context)` | 실제 검사 로직. 방문할 노드 종류를 키로 갖는 객체를 돌려준다 | |

**방문자 패턴(visitor pattern).** ESLint가 코드를 AST(트리)로 바꾸고 모든 노드를 방문하다가, 노드 종류가 `create`가 돌려준 객체의 키(`TemplateLiteral`, `BinaryExpression`)와 같으면 그 함수를 부른다. 트리를 도는 코드는 안 써도 되고 "어떤 노드에 관심 있는지"만 적는다. Babel 플러그인도 같은 방식이다.

**`messageId`를 쓰는 이유.** 룰은 `context.report({ messageId: 'rawPriceFormat' })`로 신고하고, 테스트는 `errors: [{ messageId: 'rawPriceFormat' }]`로 확인한다. 이름은 아무거나 지어도 되고 룰과 테스트가 같은 이름표를 쓰기만 하면 된다.
- 문구를 고쳐도 테스트가 안 깨진다.
- 한 룰이 여러 종류의 에러를 낼 때 구분된다.
- `{{ code }}` 같은 빈칸에 값을 넣어 문구를 만들 수 있다.

**RuleTester.** `ruleTester.run(이름, 룰, { valid, invalid })`. 케이스 하나는 "이 코드를 넣으면 → 이 결과"라는 문장이다. valid는 `code`만, invalid는 `code` + `errors`(몇 개, 어떤 `messageId`, 제안 결과 `output`)를 적는다. ESLint 9에서는 에러에 제안이 붙으면 `suggestions`를 반드시 적어야 하고, 없어야 하면 `suggestions: []`로 "없음"을 확인한다.

## 🔬 해본 것

1. flat config(`eslint.config.js`)에 `@eslint/js` · typescript-eslint 추천 룰을 넣고, `examples/bad/`는 `ignores`로 뺐다. 처음엔 `lint`를 `eslint src rules`로 뒀는데 `rules/`가 비어 있으면 "No files matching the pattern" 에러가 나서 `eslint .` + `ignores`로 바꿨다. `lint:bad`는 `--no-ignore`로 그 폴더만 강제로 검사한다.
2. 위반 예제를 먼저 만들고(`hooks.tsx`, `a11y.tsx`, `imports.ts`) 플러그인 없이 돌렸다. `no-explicit-any` 1건만 잡혔다.
3. react-hooks · jsx-a11y · import 플러그인과 `no-restricted-imports`(lodash 금지)를 붙이고 다시 돌렸다.
4. 커스텀 룰 `no-raw-price-format`을 만들었다. 테스트 12개를 먼저 쓰고(5 passed / 7 failed), 쉬운 것부터 로직을 채우면서 통과 개수를 늘렸다.
   - `price + '원'` (`BinaryExpression`) → 7 passed
   - `` `${price}원` `` (`TemplateLiteral`, `quasis` · `expressions`) → 10 passed
   - `allowIn` 예외 (`sourceCode.getAncestors`) → 12 passed
5. 같은 `examples/bad/`에 Oxlint · Biome · Prettier를 돌렸다. Oxlint에는 룰 파일을 JS 플러그인으로 그대로 넘기고, Biome에는 같은 규칙을 GritQL로 다시 썼다.
6. `scripts/bench.ts`로 도구마다 1번 데우고 5번 재서 중앙값을 냈다.
7. 이 폴더만 검사하는 GitHub Actions workflow를 붙였다.

## ✅ 결과 & 배운 점

### 같은 위반 예제에 도구 4개

| 위반 | ESLint | Oxlint | Biome | Prettier |
| --- | --- | --- | --- | --- |
| 훅을 조건문 안에서 호출 | ✅ | ✅ | ✅ `useHookAtTopLevel` | ❌ |
| useEffect 의존성 빠짐 | ✅ 경고 | ✅ 경고 | ✅ | ❌ |
| alt 없는 img, div onClick (3건) | ✅ | ✅ | ✅ | ❌ |
| lodash import 금지 | ✅ | ✅ | ✅ | ❌ |
| 같은 모듈 두 번 import | ✅ (줄마다 2건) | ✅ (1건) | ❌ 같은 룰 없음 | ❌ |
| `any` | ✅ | ✅ | ✅ | ❌ |
| 커스텀 룰 (`${price}원` 등 4건) | ✅ 4건 | ✅ 4건, **룰 파일 그대로** | △ 2건 (`+ '원'`만) | ❌ |
| **걸린 시간** (중앙값) | **853ms** | 116ms | 60ms | 150ms (포맷만) |

- **Oxlint가 ESLint 룰 파일을 고치지 않고 실행했다.** `rules/oxlint-plugin.js`에서 같은 룰을 export만 했다. Rust 도구로 옮겨도 직접 만든 룰을 버리지 않아도 된다.
- **Biome은 커스텀 룰을 GritQL로 새로 써야 하고 표현력이 약했다.** `price + '원'`은 패턴으로 잡았지만 템플릿 안의 `` `${x}원` ``은 쓰기 어려워서 못 잡았다.
- **도구끼리 규칙이 부딪힌다.** Biome 기본 룰 `useTemplate`은 `price + '원'`을 `` `${price}원` ``으로 바꾸라고 제안한다. 우리 룰은 둘 다 막는다.
- **열 번호가 도구마다 다르다.** `` `총 ${total}원` ``에서 ESLint는 17열, Oxlint는 19열. '총'을 ESLint는 1글자로, Oxlint는 UTF-8 3바이트로 센다.
- **속도는 재는 법에 따라 크게 바뀐다.** 처음 `npx`로 재니 ESLint 1082ms · Oxlint 353ms였다. `npx`가 매번 패키지를 찾는 시간이 섞인 것이라 `node_modules/.bin`을 직접 부르게 바꿨다. 파일이 5개뿐이라 대부분 프로세스 시작 비용이지만 그래도 ESLint가 7~14배 느렸다.
- **Prettier는 포맷만 본다.** `.prettierrc`가 없을 땐 큰따옴표 때문에 3개 파일이 걸렸고, 넣은 뒤엔 0건이었다.

### 팀 규칙: 설정으로 vs 커스텀 룰로

- **import를 막는 규칙**은 `no-restricted-imports` 설정만으로 된다. 메시지에 이유까지 적을 수 있다(`lodash 대신 es-toolkit을 쓰세요`).
- **코드 모양을 봐야 하는 규칙**(금액 문자열을 직접 만들지 마라)은 설정으로 안 되고 AST를 읽는 커스텀 룰이 필요하다.
- flat config에서는 커스텀 룰을 npm 패키지로 만들 필요 없이 `plugins: { lab: { rules: {...} } }`로 객체를 바로 넘기면 된다.

### 커스텀 룰에서 정한 것

- **`fix`가 아니라 `suggestion`.** `` `${price}원` ``을 `formatPrice(price)`로 바꾸면 출력이 달라진다(쉼표가 생기고 반올림한다). 결과가 바뀌는 수정은 `--fix`로 자동 적용하면 안 된다. 실제로 `price.toLocaleString() + '원'`의 제안은 `formatPrice(price.toLocaleString())`, 즉 문자열을 숫자 함수에 넣는 틀린 코드다. 그래서 사람이 보고 고르는 제안으로 뒀다.
- **제안을 주지 않는 경우.** `'가격: ' + price + '원'`은 AST가 `('가격: ' + price) + '원'`이라 왼쪽을 통째로 감싸면 `formatPrice('가격: ' + price)`가 된다. 신고만 하고 제안은 뺐다.
- **`formatPrice` 자신은 예외.** 이 함수가 `+ '원'`을 쓰므로 옵션 `allowIn`(기본 `['formatPrice']`)으로 뺐다. 예외를 끄면(invalid 7) 제안 결과가 `return formatPrice(n)`, 즉 자기 자신을 부르는 코드가 된다.
- **예외 범위는 룰을 만드는 사람이 정한다.** 가장 가까운 함수 이름만 본다. 그래서 `formatPrice` 안의 콜백 `[1].map(() => n + '원')`은 예외가 아니라 잡힌다(가장 가까운 함수가 이름 없는 화살표 함수). 이름 없는 함수 선언(`export default function () {}`)은 건너뛰고 바깥 함수를 계속 찾게 썼다.
- **오탐이 있다.** `` `${n}원짜리` ``처럼 금액이 아닌 경우도 잡힌다. 식 바로 뒤의 글자가 '원'으로 시작하는지만 보기 때문이다. 팀에서 쓴다면 `// eslint-disable-next-line`이나 더 좁은 조건이 필요하다.

### 그 밖에

- **`import/no-unresolved`는 껐다.** 모듈이 있는지는 tsc가 이미 검사한다. 켜 두면 설치하지 않은 lodash 때문에 엉뚱한 에러가 섞인다.
- **플러그인 오탐은 파일 하나에서만 끈다.** `tseslint.configs`에 `import/no-named-as-default-member` 경고가 떴다. 공식 문서의 쓰는 법이라 `files: ['eslint.config.js']`로 범위를 정해 그 파일에서만 껐다.
- **에디터의 저장 시 자동 수정이 위반 예제를 고쳐 버렸다.** `imports.ts`의 react import 두 줄이 커밋 전에 한 줄로 합쳐져서 `no-duplicates` 예제가 동작하지 않았다. Oxlint 결과에서 그 룰이 빠진 걸 보고 알았다. 예제를 되돌리고 파일에 주의 주석을 남겼다.
- **CI는 필수 체크가 아니라서 `paths`로 바로 걸렀다.** 필수 체크(`check`)에 `paths`를 걸면 다른 폴더만 고친 PR에서 체크가 안 떠서 머지가 막힌다(pnpm-turborepo-vitest workflow는 그래서 `changes` job으로 우회한다). job 이름도 `check`와 겹치지 않게 `lint`로 지었다.

## 🔗 참고 링크

- [ESLint: Custom Rules](https://eslint.org/docs/latest/extend/custom-rules)
- [ESLint: RuleTester](https://eslint.org/docs/latest/integrate/nodejs-api#ruletester)
- [ESLint: Configuration Files (flat config)](https://eslint.org/docs/latest/use/configure/configuration-files)
- [AST Explorer](https://astexplorer.net)
- [Oxlint](https://oxc.rs/docs/guide/usage/linter.html) · [Oxlint JS Plugins](https://oxc.rs/docs/guide/usage/linter/js-plugins.html)
- [Biome Linter](https://biomejs.dev/linter/) · [Biome Plugins (GritQL)](https://biomejs.dev/linter/plugins/)
