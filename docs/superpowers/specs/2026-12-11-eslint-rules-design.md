# ESLint 룰 실험 설계 (10-3)

> 2026-12-11 · 폴더 `build-tools/eslint-rules/` · 인계 문서 10-3

## 왜 하나

당근 공고 우대사항 「다양한 lint 룰과 CI 워크플로우를 직접 만들어본 분」. lint 룰을 직접 만든 적이 없다. 도구별 역할을 설명할 수 있고, 팀 규칙을 설정(`no-restricted-imports`)과 커스텀 룰(AST) 두 방식으로 강제해 봤다고 말할 수 있게 한다.

## 목표 / 하지 않을 것

**목표**
- ESLint·Biome·Oxlint·Prettier의 역할을 구분한다. 같은 예제 코드에 돌려서 무엇을 잡는지, 걸리는 시간을 README 표로 남긴다.
- flat config(`eslint.config.js`)에 typescript-eslint, react-hooks, jsx-a11y, import 플러그인을 연결한다. 각 플러그인이 잡는 위반 예제를 하나 이상 둔다.
- `no-restricted-imports`로 팀 규칙 하나를 설정만으로 강제한다(예: `lodash` 대신 `es-toolkit`).
- 커스텀 룰 `no-raw-price-format`을 만들고 RuleTester로 테스트한다. 금액 문자열을 직접 만들면 에러를 내고, `formatPrice`를 쓰게 한다.
- 이 폴더만 검사하는 GitHub Actions workflow를 추가한다.

**하지 않을 것**
- 모노레포(`pnpm-turborepo-vitest`)에 적용하기. 로드맵 「나중에」에 확장 과제로 올린다.
- 룰을 npm 패키지로 배포하기. 공유 설정 패키지(`packages/eslint-config`) 만들기.

## 방식 (사용자가 고름)

| 안 | 내용 | 결과 |
| --- | --- | --- |
| **1. 폴더 안에서만** | `formatPrice` 복사, 위반 예제 파일, 로컬 플러그인, 이 폴더용 CI | ✅ 선택. 반나절~1일, 다른 실험·`check`에 영향 없음 |
| 2. 1 + 모노레포 적용 | web에 같은 룰을 붙이고 실제 위반을 고침 | 모노레포 lint·CI를 건드려 하루 이상 늘어남 → 나중에 |

커스텀 룰 주제는 B(금액은 `formatPrice`로)를 골랐다. A(`console.log` 금지)는 흔하고, C(컴포넌트·파일 이름 일치)는 배울 AST가 적다.

## 커스텀 룰 `no-raw-price-format`

잡을 것
- 템플릿 리터럴에서 식 바로 뒤에 `원`이 오는 경우: `` `${price}원` ``, `` `총 ${total}원` ``
- `+` 연산에서 오른쪽이 `'원'`으로 시작하는 문자열인 경우: `price + '원'`, `price.toLocaleString() + '원'`

애매한 경우와 예외
- `'원'`만 따로 쓰는 경우는 잡지 않는다. `` `${n}원짜리` ``처럼 금액이 아닐 수도 있는 경우는 일단 잡고, 이런 오탐을 README 배운 점에 남긴다.
- `formatPrice` 함수 안: 이 함수가 `+ '원'`을 쓰므로 예외가 필요하다. 룰 옵션 `allowIn: ['formatPrice']`(함수 이름)으로 푼다.

자동 수정
- `fix`가 아니라 `suggestion`으로 준다. `` `${price}원` ``을 `formatPrice(price)`로 바꾸면 결과가 달라지기 때문이다(쉼표가 생기고, 반올림한다). "결과가 바뀌는 수정은 자동으로 하지 않는다"를 배운 점으로 남긴다.

## 정한 것 (Claude)

- **npm + 독립 폴더**, `type: module`, Node 24, TypeScript 5.9. 다른 10장 실험과 같다.
- **ESLint 9(flat config).** 룰은 JS(ESM) 파일 하나로 쓰고, JSDoc `@type {import('eslint').Rule.RuleModule}`으로 타입 힌트를 받는다. TS로 쓰면 빌드 단계가 하나 더 생긴다.
- **로컬 플러그인**: `eslint.config.js`에서 `plugins: { lab: { rules: { 'no-raw-price-format': rule } } }`로 바로 연결한다.
- **RuleTester는 Vitest로 돌린다.** 모노레포 실험에서 쓴 테스트 도구와 같다.
- **예제 파일을 둘로 나눈다.** `src/`는 규칙을 지키는 코드, `examples/bad/`는 일부러 어긴 코드. CI는 `src/`만 lint하고 RuleTester 테스트를 돌린다. `examples/bad/`는 `npm run lint:bad`로 에러를 눈으로 확인하는 용도다.
- **도구 비교**는 `examples/bad/`를 대상으로 `lint:eslint`·`lint:biome`·`lint:oxlint`·`format:check`(Prettier) 스크립트를 두고 시간을 잰다.
- **CI**: `.github/workflows/eslint-rules.yml`, `paths: build-tools/eslint-rules/**`일 때만 돈다. 필수 체크(`check`)에는 넣지 않는다.

## 누가 무엇을

| 항목 | 담당 |
| --- | --- |
| 설정(package.json, eslint.config.js, tsconfig, biome·prettier), `formatPrice` 복사, `src/` 예제, `examples/bad/` 위반 예제, CI workflow, README 구성·환경 | Claude |
| 룰 뼈대 파일(meta, 빈 `create`, TODO 주석) | Claude |
| 룰 로직(`create` 안의 AST 방문 코드), RuleTester 케이스(valid·invalid) 전부, README 「해본 것」「결과 & 배운 점」 | ✍️ 사용자 |

테스트·룰 로직은 "이것들을 다 쓰세요" 목록으로 한 단계씩 안내한다.
