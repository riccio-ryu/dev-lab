// 같은 일을 lodash와 es-toolkit으로 각각 해 보고, 결과와 쓰는 법이 어떻게 다른지 본다.
import { debounce as lodashDebounce, groupBy as lodashGroupBy, pick as lodashPick } from 'lodash-es'
import { debounce, groupBy, pick } from 'es-toolkit'

const products = [
  { id: 1, name: '무선 이어폰', category: 'audio', price: 12900 },
  { id: 2, name: '노트북', category: 'computer', price: 1290000 },
  { id: 3, name: '태블릿', category: 'computer', price: 699000 },
  { id: 4, name: '키보드', category: 'accessory', price: 89000 },
  { id: 5, name: '마우스', category: 'accessory', price: 39000 },
]

// ✍️ 1. groupBy: category별로 묶는다 (두 라이브러리의 두 번째 인자 모양을 비교)
console.log('lodash groupBy', lodashGroupBy(products, 'category'))
// console.log('es-toolkit groupBy', groupBy(products, 'category')) // ❌ es-toolkit은 문자열 키를 받지 않는다 (ts 2345)
console.log(
  'es-toolkit groupBy',
  groupBy(products, (item) => item.category),
)

// ✍️ 2. pick: 상품 하나에서 name, price만 꺼낸다
console.log('lodash pick', lodashPick(products[0], ['name', 'price']))
console.log('es-toolkit pick', pick(products[0], ['name', 'price']))

// ✍️ 3. debounce: 짧은 간격으로 5번 부르면 몇 번 실행되는지 본다
const runLodash = lodashDebounce(() => console.log('lodash 실행'), 100)
for (let i = 0; i < 5; i++) runLodash()

const runToolkit = debounce(() => console.log('es-toolkit 실행'), 100)
for (let i = 0; i < 5; i++) runToolkit()
