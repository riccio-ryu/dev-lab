# ESLint 룰 실험 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `build-tools/eslint-rules/`에서 ESLint flat config, 플러그인 4개, `no-restricted-imports`, 커스텀 룰 `no-raw-price-format`(RuleTester 테스트 포함)을 만들고, Biome·Oxlint·Prettier와 비교하고, 이 폴더만 검사하는 CI를 붙인다.

**Architecture:** npm 독립 폴더. 규칙을 지키는 코드는 `src/`, 일부러 어긴 코드는 `examples/bad/`, 커스텀 룰은 `rules/`(JS ESM)에 둔다. 룰은 `eslint.config.js`에서 로컬 플러그인 `lab`으로 연결한다. CI는 `examples/bad/`를 뺀 lint + typecheck + RuleTester만 돌린다.

**Tech Stack:** Node 24, npm, TypeScript ~5.9.3, ESLint 9.39.x, typescript-eslint 8, eslint-plugin-react-hooks 7, eslint-plugin-jsx-a11y 6, eslint-plugin-import 2 + eslint-import-resolver-typescript 4, Vitest 5, Biome 2, Oxlint 1, Prettier 3, React 19(타입 검사용).

**Spec:** `docs/superpowers/specs/2026-12-11-eslint-rules-design.md`

## Global Constraints

- 폴더: `build-tools/eslint-rules/`. 브랜치: `feature/build/eslint-rules-01`.
- ESLint는 **9**로 고정한다(`^9.39.5`). 10은 jsx-a11y·eslint-plugin-import의 peer 범위(`^9`) 밖이다.
- `package.json`: `"private": true`, `"type": "module"`, `"engines": { "node": ">=24" }`, `.nvmrc`는 `24`. (10장 다른 실험과 같은 모양)
- 룰 이름 `no-raw-price-format`, 플러그인 이름 `lab` → 설정에서 `lab/no-raw-price-format`.
- 룰 옵션 `{ allowIn: string[] }`, 기본값 `['formatPrice']`.
- 메시지 id `rawPriceFormat`, 제안(suggestion) id `useFormatPrice`. 자동 수정(`fixable`)은 두지 않는다.
- 담당: ✍️ 표시 단계는 **사용자**가 쓴다(룰 `create` 로직, RuleTester 케이스, README 「해본 것」「결과 & 배운 점」). 나머지는 Claude.
- 커밋은 사용자가 직접 한다. Claude는 커밋 메시지와 `git add` 대상만 제안한다.
- 새 workflow의 job 이름은 `check`로 짓지 않는다. main 보호 규칙의 필수 체크 이름(`check`)과 겹친다.

## Review Focus

1. **문자열 이어 붙이기 안의 금액** `'가격: ' + price + '원'`: AST가 `('가격: ' + price) + '원'`이라서 왼쪽 전체를 `formatPrice(...)`로 감싸면 틀린 코드가 된다. 신고는 하되 제안은 주지 않아야 한다. → Task 3 invalid 케이스 6.
2. **`formatPrice` 밖에서 같은 이름의 변수**: `allowIn`은 "감싸는 함수 이름"만 본다. `const formatPrice = (n) => n + '원'`(화살표 함수)도 예외로 인정되어야 한다. → Task 3 valid 케이스 4.
3. **식이 여러 개인 템플릿** `` `${a}원 + ${b}원` ``: 두 번 신고되어야 한다. → Task 3 invalid 케이스 5.
4. **`원`이 식 뒤가 아닌 경우** `` `${count}개 / 1,000원` ``: 식 바로 뒤가 `원`이 아니므로 잡지 않는다. → Task 3 valid 케이스 3.
5. **CI가 일부러 어긴 예제 때문에 깨지는 경우**: `npm run lint`(`eslint .`)가 `examples/bad/`를 검사하면 CI가 항상 빨간불이 된다. → Task 1 Step 4에서 `ignores`로 `examples/bad/`가 빠졌는지 확인.

---

### Task 1: 폴더 뼈대와 기본 lint (Claude)

**Files:**
- Create: `build-tools/eslint-rules/package.json`, `.nvmrc`, `.gitignore`, `tsconfig.json`, `eslint.config.js`
- Create: `build-tools/eslint-rules/src/price.ts` (`pnpm-turborepo-vitest/packages/utils/src/price.ts`의 `formatPrice`만 복사)
- Create: `build-tools/eslint-rules/src/ProductCard.tsx` (규칙을 지키는 예제: `formatPrice`로 가격 표시, `<img alt>`, `<button>`)

**Interfaces:**
- Produces: `formatPrice(amount: number): string` in `src/price.ts`; npm 스크립트 `typecheck`(`tsc --noEmit`), `lint`(`eslint .`, 설정의 `ignores`로 `examples/bad/` 제외), `lint:bad`(`eslint --no-ignore examples/bad`), `test`(`vitest run`).

- [ ] **Step 1:** `package.json`을 만든다. 의존성은 Tech Stack의 것. `react`는 dependencies, 나머지는 devDependencies(`@types/react`, `@types/node`, `globals`, `@eslint/js@^9.39.5`, `eslint@^9.39.5` 포함). `npm install`.
- [ ] **Step 2:** `tsconfig.json`: `strict`, `jsx: "react-jsx"`, `module/moduleResolution: "nodenext"`, `noEmit`, `include: ["src", "examples"]`.
- [ ] **Step 3:** `eslint.config.js`: `@eslint/js` recommended + `typescript-eslint` recommended, `globals.browser`/`globals.node`. 이 단계에서는 플러그인 없이.
- [ ] **Step 4:** 확인
  - Run: `npm run typecheck && npm run lint`
  - Expected: 둘 다 에러 0. `npm run lint` 출력에 `examples/` 경로가 나오지 않는다(Review Focus 5).
- [ ] **Step 5: Commit 제안** `chore(eslint-rules): 실험 뼈대 (flat config 기본, formatPrice 복사)`

### Task 2: 플러그인 4개 + `no-restricted-imports` + 위반 예제 (Claude)

**Files:**
- Modify: `build-tools/eslint-rules/eslint.config.js`
- Create: `examples/bad/hooks.tsx`, `examples/bad/a11y.tsx`, `examples/bad/imports.ts`

**Interfaces:**
- Consumes: Task 1의 `eslint.config.js`
- Produces: `lint:bad`가 아래 룰 id를 전부 보고하는 상태.

- [ ] **Step 1:** 위반 예제를 먼저 만든다. 파일마다 맨 위 주석으로 "어떤 룰에 걸리라고 넣었는지" 적는다.
  - `hooks.tsx`: `if` 안의 `useState` → `react-hooks/rules-of-hooks`, 의존성 빠진 `useEffect` → `react-hooks/exhaustive-deps`
  - `a11y.tsx`: `alt` 없는 `<img>` → `jsx-a11y/alt-text`, `onClick`만 있는 `<div>` → `jsx-a11y/click-events-have-key-events`, `jsx-a11y/no-static-element-interactions`
  - `imports.ts`: `import { debounce } from 'lodash'` → `no-restricted-imports`, 같은 모듈 두 번 import → `import/no-duplicates`, `any` → `@typescript-eslint/no-explicit-any`
- [ ] **Step 2:** Run `npm run lint:bad`. Expected: 위 룰 중 `no-explicit-any`만 나오고 나머지는 안 나온다(아직 설정 전).
- [ ] **Step 3:** 설정 추가
  - `reactHooks.configs.flat.recommended` (v7의 flat 이름이 다르면 `node_modules/eslint-plugin-react-hooks` README대로)
  - `jsxA11y.flatConfigs.recommended`
  - `importPlugin.flatConfigs.recommended` + `importPlugin.flatConfigs.typescript`, `settings['import/resolver'].typescript: true`, `import/no-unresolved: 'off'`(모듈 해석은 tsc가 맡는다. lodash는 설치하지 않으므로 켜 두면 엉뚱한 에러가 섞인다)
  - `no-restricted-imports`: `paths: [{ name: 'lodash', message: 'es-toolkit을 쓰세요 (번들 크기, ts-pattern-es-toolkit 실험 참고)' }]`, `patterns: [{ group: ['lodash/*'], message: 같은 문구 }]`
- [ ] **Step 4:** Run `npm run lint:bad`. Expected: Step 1의 룰 id가 **전부** 나온다. Run `npm run lint`. Expected: 에러 0.
- [ ] **Step 5: Commit 제안** `feat(eslint-rules): react-hooks·jsx-a11y·import 플러그인과 no-restricted-imports, 위반 예제`

### Task 3: 커스텀 룰 `no-raw-price-format` (뼈대 Claude, 로직·테스트 ✍️ 사용자)

**Files:**
- Create: `rules/no-raw-price-format.js` (Claude: meta + 빈 `create` + TODO 주석)
- Create: `rules/no-raw-price-format.test.js` (Claude: RuleTester 연결 + 빈 `valid`/`invalid` 배열)
- Create: `examples/bad/price.tsx` (Claude)
- Modify: `eslint.config.js` (Claude: `plugins: { lab: { rules: { 'no-raw-price-format': rule } } }`, `'lab/no-raw-price-format': 'error'`)

**Interfaces:**
- Consumes: Task 1 `formatPrice`(예외 확인용), Task 1 `test` 스크립트
- Produces: `export default rule` (`@type {import('eslint').Rule.RuleModule}`), meta는 Global Constraints의 id·옵션과 같다. `meta.type: 'suggestion'`, `meta.hasSuggestions: true`, `meta.schema`는 `allowIn` 문자열 배열 하나.

**룰 동작 (구현 기준)**
- `TemplateLiteral`: `expressions[i]` 바로 뒤 `quasis[i + 1].value.cooked`가 `'원'`으로 시작하면 해당 식(`expressions[i]`) 위치에 신고한다.
- `BinaryExpression`(`+`): `right`가 문자열 `Literal`이고 `'원'`으로 시작하면 신고한다.
- 예외: `context.sourceCode.getAncestors(node)`에서 가장 가까운 함수의 이름이 `allowIn`에 있으면 건너뛴다. 함수 이름은 `FunctionDeclaration.id.name`, 또는 화살표·함수 식이면 부모 `VariableDeclarator.id.name`.
- 제안 `useFormatPrice`는 두 경우에만 준다. 템플릿 전체가 `` `${x}원` ``(식 1개, 앞 quasi `''`, 뒤 quasi 정확히 `'원'`)이면 템플릿 전체를 `formatPrice(x)`로 바꾼다. `x + '원'`(오른쪽 정확히 `'원'`, 왼쪽이 `+` 이항식이 아님)이면 전체를 `formatPrice(x)`로 바꾼다. 나머지는 신고만 한다. 제안은 import를 추가하지 않는다(README 배운 점).

- [ ] **Step 1 (Claude):** 뼈대 3개 파일 + config 연결. RuleTester는 Vitest에 연결: `RuleTester.describe = describe; RuleTester.it = it; RuleTester.itOnly = it.only`. 기본 parser(espree, `ecmaVersion: 'latest'`, `sourceType: 'module'`).
- [ ] **Step 2 (✍️ 사용자): 테스트 케이스를 전부 쓴다.**
  - valid 1: `formatPrice(price)`
  - valid 2: `const unit = '원'`
  - valid 3: `` `${count}개 / 1,000원` ``
  - valid 4: `const formatPrice = (n) => n.toLocaleString() + '원'` (기본 옵션으로 예외)
  - valid 5: `function money(n) { return n + '원' }` with `options: [{ allowIn: ['money'] }]`
  - invalid 1: `` `${price}원` `` → errors 1, suggestion output `formatPrice(price)`
  - invalid 2: `price + '원'` → errors 1, suggestion output `formatPrice(price)`
  - invalid 3: `` `총 ${total}원` `` → errors 1, `suggestions: []`
  - invalid 4: `price.toLocaleString() + '원'` → errors 1, suggestion output `formatPrice(price.toLocaleString())`. 왼쪽이 이항식이 아니라서 제안이 붙지만, 문자열을 `formatPrice`에 넣는 틀린 코드다. 그대로 기대값으로 두고 README에 "제안이 항상 맞지는 않다(그래서 fix가 아니라 suggestion)"를 남긴다.
  - invalid 5: `` `${a}원 + ${b}원` `` → errors 2, 둘 다 `suggestions: []`
  - invalid 6: `'가격: ' + price + '원'` → errors 1, `suggestions: []` (Review Focus 1)
  - invalid 7: `function formatPrice(n) { return n + '원' }` with `options: [{ allowIn: [] }]` → errors 1 (예외를 끄면 잡힌다)
- [ ] **Step 3:** Run `npm test`. Expected: invalid 케이스 전부 FAIL(아직 `create`가 비어 있음), valid는 PASS.
- [ ] **Step 4 (✍️ 사용자):** `create(context)`를 위 "룰 동작"대로 채운다. 막히면 AST explorer(https://astexplorer.net, parser `espree`)에 케이스 코드를 넣어 노드 모양을 본다. Claude는 노드 이름·속성만 힌트로 주고 코드는 대신 쓰지 않는다.
- [ ] **Step 5:** Run `npm test`. Expected: 12개 전부 PASS.
- [ ] **Step 6:** Run `npm run lint:bad`. Expected: `examples/bad/price.tsx`에서 `lab/no-raw-price-format`이 나온다. Run `npm run lint`. Expected: 에러 0 (`src/price.ts`의 `formatPrice`는 예외로 통과).
- [ ] **Step 7: Commit 제안** `feat(eslint-rules): 커스텀 룰 no-raw-price-format과 RuleTester 테스트`

### Task 4: Biome · Oxlint · Prettier 비교 (Claude)

**Files:**
- Create: `biome.json`, `.prettierrc`, `.prettierignore`, `scripts/bench.ts`
- Modify: `package.json` (스크립트 `lint:biome`, `lint:oxlint`, `format:check`, `bench`; devDependency `tsx`)

**Interfaces:**
- Consumes: `examples/bad/*`, `npm run lint:bad`

- [ ] **Step 1:** 설정과 스크립트. 대상은 모두 `examples/bad`. `biome.json`은 lint·formatter 기본값, `.prettierrc`는 다른 실험과 같은 값.
- [ ] **Step 2:** `scripts/bench.ts`: 4개 명령(`lint:bad`, `lint:biome`, `lint:oxlint`, `format:check`)을 각각 5번 실행하고(`spawnSync`, 실패 종료 코드는 무시) 중앙값 ms를 표로 출력한다. 첫 실행은 버리고 잰다.
- [ ] **Step 3:** Run 각 스크립트 + `npm run bench`. Expected: 4개 모두 실행되고, 어떤 위반을 잡았는지 Claude가 표(도구 × 위반)로 정리한다. 예: Biome·Oxlint가 hooks·a11y를 잡는지, 커스텀 룰은 ESLint만 되는지, Prettier는 lint 위반을 하나도 안 잡는지.
- [ ] **Step 4: Commit 제안** `feat(eslint-rules): Biome·Oxlint·Prettier 비교 스크립트`

### Task 5: CI workflow (Claude)

**Files:**
- Create: `.github/workflows/eslint-rules.yml`

- [ ] **Step 1:** `on: pull_request / push(main)`, 둘 다 `paths: ['build-tools/eslint-rules/**', '.github/workflows/eslint-rules.yml']`(필수 체크가 아니므로 paths로 거른다). job 이름 `lint`, `working-directory: build-tools/eslint-rules`, `actions/checkout@v7`, `actions/setup-node@v7`(`node-version-file: .nvmrc`, `cache: npm`), `npm ci` → `npm run typecheck` → `npm run lint` → `npm test`. `permissions: contents: read`, concurrency는 기존 workflow와 같게.
- [ ] **Step 2:** 로컬에서 같은 순서로 실행. Expected: 모두 통과. (실제 CI는 PR을 열 때 확인)
- [ ] **Step 3: Commit 제안** `ci(eslint-rules): 이 폴더만 lint·typecheck·RuleTester`

### Task 6: README · 로드맵 (Claude, 「해본 것」「결과 & 배운 점」 ✍️ 사용자)

**Files:**
- Create: `build-tools/eslint-rules/README.md` (`_template/README.md` 형식)
- Modify: `ROADMAP.md` (#1 행 폴더명 유지, 「진행 중」으로 옮기고 끝나면 「끝남」으로; 「나중에」에 "ESLint 룰을 모노레포에 적용" 추가), 루트 `README.md` 실험 목록

- [ ] **Step 1 (Claude):** 목적/질문, 환경, 실행 방법, 도구 역할 표, Task 4 비교 표, 참고 링크.
- [ ] **Step 2 (✍️ 사용자):** 「해본 것」「결과 & 배운 점」. 넣을 거리: `fix` 대신 `suggestion`을 쓴 이유, `formatPrice` 예외, 오탐(`` `${n}원짜리` ``), 제안이 틀릴 수 있는 경우(invalid 4), ESLint 10을 안 쓴 이유.
- [ ] **Step 3:** Run `npm run typecheck && npm run lint && npm test`. Expected: 모두 통과.
- [ ] **Step 4: Commit 제안** `docs(eslint-rules): 해본 것·배운 점 정리, 로드맵 갱신`
