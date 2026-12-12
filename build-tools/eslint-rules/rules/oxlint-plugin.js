// Oxlint JS 플러그인 진입점. ESLint 플러그인과 같은 모양({ meta, rules })이라 룰 파일을 그대로 쓴다.
import noRawPriceFormat from './no-raw-price-format.js'

export default {
  meta: { name: 'lab' },
  rules: { 'no-raw-price-format': noRawPriceFormat },
}
