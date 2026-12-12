import { RuleTester } from "eslint";
import { describe, it } from "vitest";
import rule from "./no-raw-price-format.js";

// RuleTester는 기본으로 mocha 식 describe/it을 찾는다. Vitest 것을 넘겨준다.
RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

// 기본 parser(espree)로 JS 코드만 검사한다. 룰이 TS 문법에 의존하지 않아서 충분하다.
const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: "latest", sourceType: "module" },
});

ruleTester.run("no-raw-price-format", rule, {
  valid: [
    // ✍️ valid 케이스 5개
    { code: "formatPrice(price);" },
    { code: "const unit = '원'" },
    { code: "`${count}개 / 1,000원`" },
    { code: "const formatPrice = (n) => n.toLocaleString() + '원'" },
    {
      code: "function money(n) {return n + '원'}",
      options: [{ allowIn: ["money"] }],
    },
  ],
  invalid: [
    // ✍️ invalid 케이스 7개
    {
      code: "`${price}원`",
      errors: [
        {
          messageId: "rawPriceFormat",
          suggestions: [
            { messageId: "useFormatPrice", output: "formatPrice(price)" },
          ],
        },
      ],
    },
    {
      code: "price + '원'",
      errors: [
        {
          messageId: "rawPriceFormat",
          suggestions: [
            { messageId: "useFormatPrice", output: "formatPrice(price)" },
          ],
        },
      ],
    },
    {
      code: "`총 ${total}원`",
      errors: [{ messageId: "rawPriceFormat", suggestions: [] }],
    },
    {
      code: "price.toLocaleString() + '원'",
      errors: [
        {
          messageId: "rawPriceFormat",
          suggestions: [
            {
              messageId: "useFormatPrice",
              output: "formatPrice(price.toLocaleString())",
            },
          ],
        },
      ],
    },
    {
      code: "`${a}원 + ${b}원`",
      errors: [
        { messageId: "rawPriceFormat", suggestions: [] },
        { messageId: "rawPriceFormat", suggestions: [] },
      ],
    },
    {
      code: "'가격: ' +  price + '원'",
      errors: [
        {
          messageId: "rawPriceFormat",
          suggestions: [],
        },
      ],
    },
    {
      code: "function formatPrice(n) {return n + '원'}",
      options: [{ allowIn: [] }],
      errors: [
        {
          messageId: "rawPriceFormat",
          suggestions: [
            {
              messageId: "useFormatPrice",
              output: "function formatPrice(n) {return formatPrice(n)}",
            },
          ],
        },
      ],
    },
  ],
});
