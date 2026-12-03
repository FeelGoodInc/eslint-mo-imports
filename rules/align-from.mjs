/**
 * mo-imports/align-from — вертикальное выравнивание импортов по слову from.
 *
 * Режим preserve (рабочий режим проекта): если блок уже выровнен и padding не меньше
 * minGap — блок не трогаем. Иначе фиксируем колонку max(конец головы) + minGap.
 * Колонка ограничена длиной строки: column + len(источник в кавычках) + 6 <= maxLineLength.
 */

import { analyseAlignment, collectBlocks, importEntry } from '../lib/block.mjs';

export default {
  meta: {
    type: 'layout',
    docs: {
      description: 'Выравнивать импорты блока по ключевому слову from (колонка from одинакова)',
    },
    fixable: 'code',
    schema: [
      {
        type: 'object',
        properties: {
          align: { enum: [ 'preserve', 'canonical' ] },
          minGap: { type: 'integer', minimum: 1 },
          maxLineLength: { type: 'integer', minimum: 20 },
          onOverflow: { enum: [ 'reduce', 'skip', 'multiline' ] },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      notAligned:
        'Импорты блока не выровнены по from (колонки {{columns}}); нужна колонка {{target}}.',
      columnShift:
        'Блок импортов выровнен по колонке {{existing}}, по правилу нужна колонка {{target}}.',
      overflow:
        'Выравнивание по колонке {{target}} дало бы строку длиннее {{maxLineLength}} символов; блок оставлен как есть.',
    },
  },

  create(context) {
    const options = context.options[0] || {};
    const align = options.align || 'preserve';
    const minGap = options.minGap ?? 1;
    const maxLineLength = options.maxLineLength ?? 130;
    const onOverflow = options.onOverflow || 'reduce';
    const sourceCode = context.sourceCode;

    return {
      'Program:exit': () => {
        for (const block of collectBlocks(sourceCode)) {
          if (block.length === 0) continue;

          const entries = block.map((node) => importEntry(sourceCode, node)).filter(Boolean);
          if (entries.length === 0) continue;

          const stats = analyseAlignment(entries, { minGap, align });
          if (!stats || stats.offenders.length === 0) continue;

          const {
            needed, uniform, existing, offenders, columns,
          } = stats;
          const longestSource = Math.max.apply(null, entries.map((entry) => entry.sourceText.length));
          const hardMin = needed - minGap + 1;
          let finalTarget = stats.target;

          if (finalTarget + longestSource + 6 > maxLineLength) {
            const reduced = maxLineLength - longestSource - 6;
            if (onOverflow === 'reduce' && reduced >= hardMin) {
              finalTarget = reduced;
            } else {
              context.report({
                loc: offenders[0].fromToken.loc,
                messageId: 'overflow',
                data: { target: finalTarget, maxLineLength },
              });
              continue;
            }
          }

          const remaining = offenders.filter((entry) => entry.fromCol !== finalTarget);
          if (remaining.length === 0) continue;

          context.report({
            loc: remaining[0].fromToken.loc,
            messageId: uniform ? 'columnShift' : 'notAligned',
            data: {
              columns: Array.from(columns)
              .sort((a, b) => a - b)
              .join(', '),
              target: finalTarget,
              existing: existing === null ? '' : existing,
            },
            *fix(fixer) {
              for (const entry of remaining) {
                const lineStart = sourceCode.getIndexFromLoc({ line: entry.line, column: 0 });
                const from = lineStart + entry.contentEnd;
                const to = lineStart + entry.fromCol;
                if (to <= from) continue;
                yield fixer.replaceTextRange([ from, to ], ' '.repeat(finalTarget - entry.contentEnd));
              }
            },
          });
        }
      },
    };
  },
};
