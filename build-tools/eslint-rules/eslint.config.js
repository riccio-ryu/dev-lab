// ESLint 9 flat config. 배열 순서대로 설정이 합쳐지고, 뒤에 온 것이 앞의 것을 덮어쓴다.
import js from '@eslint/js'
import importPlugin from 'eslint-plugin-import'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import noRawPriceFormat from './rules/no-raw-price-format.js'

const lodashMessage = 'lodash 대신 es-toolkit을 쓰세요. (번들 크기, frontend/ts-pattern-es-toolkit 실험 참고)'

export default tseslint.config(
  // node_modules는 기본으로 무시된다.
  // examples/bad는 일부러 어긴 코드라 npm run lint(CI)에서는 뺀다. 보려면 npm run lint:bad (--no-ignore)
  { ignores: ['examples/bad/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,

  // 플러그인 설정. 각 플러그인이 flat config용 추천 묶음을 내보낸다.
  reactHooks.configs.flat.recommended,
  jsxA11y.flatConfigs.recommended,
  importPlugin.flatConfigs.recommended,
  importPlugin.flatConfigs.typescript,

  // 로컬 플러그인: npm 패키지로 만들지 않고 객체를 바로 넘긴다. 'lab'이 룰 이름 앞에 붙는다.
  {
    plugins: {
      lab: { rules: { 'no-raw-price-format': noRawPriceFormat } },
    },
    rules: {
      'lab/no-raw-price-format': 'error',
    },
  },

  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
    settings: {
      // import 플러그인이 TS 경로(.ts/.tsx, tsconfig paths)를 찾게 한다
      'import/resolver': { typescript: true },
    },
    rules: {
      // 모듈을 찾을 수 있는지는 tsc가 이미 검사한다. 두 번 검사할 필요가 없다.
      'import/no-unresolved': 'off',

      // 팀 규칙을 "설정만으로" 강제하는 방법. 커스텀 룰을 만들 필요가 없다.
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'lodash', message: lodashMessage }],
          patterns: [{ group: ['lodash/*', 'lodash-es', 'lodash-es/*'], message: lodashMessage }],
        },
      ],
    },
  },

  // 설정 파일만 예외. `tseslint.configs`는 typescript-eslint 공식 문서의 쓰는 법인데
  // import/no-named-as-default-member가 "named export로 가져오라"고 경고한다(오탐).
  {
    files: ['eslint.config.js'],
    rules: { 'import/no-named-as-default-member': 'off' },
  },
)
