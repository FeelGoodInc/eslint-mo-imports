/**
 * mo-imports/specifier-layout — именованные спецификаторы в столбик.
 *
 * Правило заказчика: если именованных спецификаторов больше одного, импорт сразу
 * записывается вертикально. Уже вертикальный блок не трогается (collapse не делаем).
 */

import { hasCommentsInside } from '../lib/block.mjs';

export default {
  meta: {
    type: 'layout',
    docs: {
      description: 'Импорты с несколькими именованными спецификаторами записывать в столбик',
    },
    fixable: 'code',
    schema: [
      {
        type: 'object',
        properties: {
          minNamedSpecifiersForMultiline: { type: 'integer', minimum: 2 },
          mode: { enum: [ 'expand' ] },
          trailingComma: { enum: [ 'always-multiline', 'never' ] },
          indent: { type: 'integer', minimum: 1 },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      columnar:
        'Спецификаторов {{count}}: импорт должен быть записан в столбик (по одному спецификатору на строке).',
      comments:
        'Спецификаторов {{count}}, но внутри фигурных скобок есть комментарии — перенос в столбик только предложен.',
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const min = options.minNamedSpecifiersForMultiline ?? 2;
    const indentSize = options.indent ?? 2;
    const trailingComma = options.trailingComma ?? 'always-multiline';
    const sourceCode = context.sourceCode;

    return {
      ImportDeclaration: (node) => {
        const named = node.specifiers.filter((specifier) => specifier.type === 'ImportSpecifier');
        if (named.length < min) return;
        if (!node.source) return;

        const fromToken = sourceCode.getTokenBefore(node.source);
        if (!fromToken || fromToken.value !== 'from') return;

        // from на следующей строке означает, что спецификаторы уже в столбик
        if (fromToken.loc.start.line > node.loc.start.line) return;

        const braceClose = sourceCode.getTokenBefore(fromToken);
        if (!braceClose || braceClose.value !== '}') return;

        const braceOpen = sourceCode
        .getTokens(node)
        .find((token) => token.value === '{' && token.range[1] <= braceClose.range[0]);
        if (!braceOpen) return;

        const indent = ' '.repeat(indentSize);
        const prefix = sourceCode.text.slice(node.range[0], braceOpen.range[0]);
        const body = named.map((specifier) => indent + sourceCode.getText(specifier)).join(',\n');
        const comma = trailingComma === 'always-multiline' ? ',' : '';
        const text = prefix + '{\n' + body + comma + '\n}';
        const hasComments = hasCommentsInside(sourceCode, braceOpen.range[0], braceClose.range[1]);

        context.report({
          node,
          messageId: hasComments ? 'comments' : 'columnar',
          data: { count: named.length },
          fix: hasComments
            ? null
            : (fixer) => fixer.replaceTextRange([ node.range[0], braceClose.range[1] ], text),
        });
      },
    };
  },
};
