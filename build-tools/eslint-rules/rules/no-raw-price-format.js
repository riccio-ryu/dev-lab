// 커스텀 룰: 금액 문자열을 직접 만들지 말고 formatPrice를 쓰게 한다.
//   잡는 것  `${price}원`, `총 ${total}원`, price + '원'
//   예외     allowIn에 적힌 함수 안 (기본값 formatPrice: 이 함수 자신이 + '원'을 쓴다)
//   고치기   fix가 아니라 suggestion. formatPrice로 바꾸면 쉼표·반올림 때문에 결과가 달라진다.
//
// 노드 모양은 https://astexplorer.net (parser: espree)에 코드를 넣어 확인한다.

/** @type {import('eslint').Rule.RuleModule} */
const rule = {
  meta: {
    type: "suggestion",
    hasSuggestions: true,
    docs: {
      description: "금액 문자열을 직접 만들지 말고 formatPrice를 쓴다",
    },
    schema: [
      {
        type: "object",
        properties: {
          allowIn: { type: "array", items: { type: "string" } },
        },
        additionalProperties: false,
      },
    ],
    // 사용자가 옵션을 안 주면 이 값이 context.options에 들어간다 (ESLint 9)
    defaultOptions: [{ allowIn: ["formatPrice"] }],
    messages: {
      rawPriceFormat:
        "금액은 formatPrice로 표시하세요. ('원'을 직접 붙이지 않습니다)",
      useFormatPrice: "formatPrice({{ code }})로 바꾸기",
    },
  },

  create(context) {
    const [{ allowIn }] = context.options;
    const sourceCode = context.sourceCode;

    // TODO 1. 예외 판단 함수
    //   node를 감싸는 가장 가까운 함수의 이름이 allowIn에 있으면 true
    //   - 조상 목록: sourceCode.getAncestors(node) (바깥 → 안쪽 순서)
    //   - FunctionDeclaration → 이름은 .id.name
    //   - ArrowFunctionExpression / FunctionExpression → 부모가 VariableDeclarator면 그 .id.name
    function isAllowed(node) {
      const ancestors = sourceCode.getAncestors(node);

      for (let i = ancestors.length - 1; i >= 0; i--) {
        const a = ancestors[i];

        if (a.type === "FunctionDeclaration" && a.id?.name) {
          return allowIn.includes(a.id.name);
        }

        if (
          a.type === "ArrowFunctionExpression" ||
          a.type === "FunctionExpression"
        ) {
          const parent = ancestors[i - 1];
          if (parent?.type === "VariableDeclarator") {
            return allowIn.includes(parent.id.name);
          }
          return false;
        }
      }

      return false;
    }

    return {
      // TODO 2. 템플릿 리터럴 `${price}원`
      //   node.expressions[i] 바로 뒤의 글자는 node.quasis[i + 1].value.cooked
      //   그 글자가 '원'으로 시작하면 context.report({ node: node.expressions[i], messageId: 'rawPriceFormat', ... })
      //   제안은 템플릿 전체가 정확히 `${x}원`일 때만 (expressions 1개, quasis[0]이 '', quasis[1]이 '원')
      TemplateLiteral(node) {
        if (isAllowed(node)) return;
        const isWholePrice =
          node.expressions.length === 1 &&
          node.quasis[0].value.cooked === "" &&
          node.quasis[1].value.cooked === "원";

        for (let i = 0; i < node.expressions.length; i++) {
          const expr = node.expressions[i];
          const after = node.quasis[i + 1]?.value.cooked || "";

          if (!after.startsWith("원")) continue;

          context.report({
            node: expr,
            messageId: "rawPriceFormat",
            suggest: isWholePrice
              ? [
                  {
                    messageId: "useFormatPrice",
                    data: { code: sourceCode.getText(expr) },
                    fix: (fixer) =>
                      fixer.replaceText(
                        node,
                        `formatPrice(${sourceCode.getText(expr)})`,
                      ),
                  },
                ]
              : [],
          });
        }
      },

      // TODO 3. 문자열 더하기 price + '원'
      //   node.operator가 '+'이고, node.right가 문자열 Literal이고 '원'으로 시작하면 신고
      //   제안은 node.right.value가 정확히 '원'이고, node.left가 + 이항식이 아닐 때만
      BinaryExpression(node) {
        if (isAllowed(node)) return;
        if (
          node.operator === "+" &&
          node.right.type === "Literal" &&
          typeof node.right.value === "string" &&
          node.right.value.startsWith("원")
        ) {
          const canSuggest =
            node.right.value === "원" &&
            !(
              node.left.type === "BinaryExpression" &&
              node.left.operator === "+"
            );
          context.report({
            node: node,
            messageId: "rawPriceFormat",
            suggest: canSuggest
              ? [
                  {
                    messageId: "useFormatPrice",
                    data: { code: sourceCode.getText(node.left) },
                    fix: (fixer) =>
                      fixer.replaceText(
                        node,
                        `formatPrice(${sourceCode.getText(node.left)})`,
                      ),
                  },
                ]
              : [],
          });
        }
      },

      // 제안 쓰는 법 (TODO 2·3 공통)
      //   suggest: [{
      //     messageId: 'useFormatPrice',
      //     data: { code: sourceCode.getText(x) },
      //     fix: (fixer) => fixer.replaceText(바꿀노드, `formatPrice(${sourceCode.getText(x)})`),
      //   }]
    };
  },
};

export default rule;
