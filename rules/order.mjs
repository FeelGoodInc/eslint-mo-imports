/**
 * mo-imports/order — порядок секций импортов по README.
 *
 * Ранг секции берётся из справочника config/import-groups.mjs этой же папки (его
 * передаёт eslint.config.mjs опцией groups). Внутри одной секции порядок не проверяется и
 * не меняется (withinGroup: unsorted). Фикс переписывает весь блок импортов сразу,
 * поэтому он идемпотентен и не «разгоняет» блок по частям.
 */

import { collectBlocks, hasCommentsInside, statementText } from '../lib/block.mjs';
import { compileGroups, groupOf } from '../lib/groups.mjs';

/**
 * Фикс всего блока: стабильная сортировка утверждений по рангу секции.
 * @param {import('eslint').Rule.RuleFixer} fixer фиксер ESLint.
 * @param {import('eslint').SourceCode} sourceCode исходный файл.
 * @param {Object[]} items утверждения блока с рангами.
 * @param {number|string} newlinesBetween 0 | 1 | 'ignore'.
 * @param {number} blockStart старт первого утверждения.
 * @param {number} blockEnd конец последнего утверждения.
 * @returns {import('eslint').Rule.Fix} замена блока.
 */
function buildBlockFix(fixer, sourceCode, items, newlinesBetween, blockStart, blockEnd) {
  const ordered = items
  .map((item, index) => ({ item, index }))
  .sort((a, b) => a.item.rank - b.item.rank || a.index - b.index);

  const separator = newlinesBetween === 1 ? '\n\n' : '\n';
  const text = ordered.map(({ item }) => statementText(sourceCode, item.node)).join(separator);

  return fixer.replaceTextRange([ blockStart, blockEnd ], text);
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description: 'Сортировать импорты по секциям README (rank неубывающий внутри блока)',
    },
    fixable: 'code',
    schema: [
      {
        type: 'object',
        properties: {
          groups: {
            type: 'array',
            items: { type: 'object' },
            minItems: 1,
            description: 'Справочник секций: import { importGroups } from ./src/eslint-plugins/mo-imports/config/import-groups.mjs',
          },
          newlinesBetween: { enum: [ 0, 1, 'ignore' ] },
        },
        required: [ 'groups' ],
        additionalProperties: false,
      },
    ],
    messages: {
      outOfOrder:
        'Импорт {{source}} (секция {{rank}} «{{name}}») идёт раньше секции {{prevRank}} «{{prevName}}».',
      outOfOrderNoFix:
        'Импорт {{source}} (секция {{rank}} «{{name}}») идёт раньше секции {{prevRank}} «{{prevName}}»; блок с комментариями автоматически не переставляется.',
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const groups = compileGroups(options.groups);
    const newlinesBetween = options.newlinesBetween ?? 0;
    const sourceCode = context.sourceCode;

    return {
      'Program:exit': () => {
        for (const block of collectBlocks(sourceCode)) {
          if (block.length < 2) continue;

          const items = block.map((node) => {
            const source = node.source ? node.source.value : '';
            const isTypeOnly =
              node.importKind === 'type' || /^import\s+type\s/.test(sourceCode.getText(node));
            const group = groupOf(groups, source, isTypeOnly);
            return { node, source, ...group };
          });

          const blockStart = block[0].range[0];
          const blockEnd = block[block.length - 1].range[1];
          const hasComments = hasCommentsInside(sourceCode, blockStart, blockEnd);

          let maxRank = items[0].rank;
          let fixUsed = false;

          for (let i = 1; i < items.length; i++) {
            const item = items[i];
            if (item.rank >= maxRank) {
              maxRank = item.rank;
              continue;
            }

            const prev = items.find((candidate) => candidate.rank === maxRank);
            const canFix = !hasComments && !fixUsed;
            if (canFix) fixUsed = true;

            context.report({
              node: item.node,
              messageId: canFix ? 'outOfOrder' : 'outOfOrderNoFix',
              data: {
                source: item.source,
                rank: item.rank,
                name: item.name,
                prevRank: prev.rank,
                prevName: prev.name,
              },
              fix: canFix
                ? (fixer) => buildBlockFix(fixer, sourceCode, items, newlinesBetween, blockStart, blockEnd)
                : null,
            });

            maxRank = Math.max(maxRank, item.rank);
          }
        }
      },
    };
  },
};
