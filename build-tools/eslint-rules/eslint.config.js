// ESLint 9 flat config. 배열 순서대로 설정이 합쳐지고, 뒤에 온 것이 앞의 것을 덮어쓴다.
import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  // node_modules는 기본으로 무시된다.
  // examples/bad는 일부러 어긴 코드라 npm run lint(CI)에서는 뺀다. 보려면 npm run lint:bad (--no-ignore)
  { ignores: ['examples/bad/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
  },
)
