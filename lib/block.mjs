/**
 * Разбор блоков импортов для правил eslint-plugin-mo-imports.
 *
 * Блок = идущие подряд ImportDeclaration, которые не разделены пустой строкой и не
 * разделены ни одним не-import оператором (директивы 'use client' / 'use server' блок
 * обрывают и в расчётах не участвуют).
 */

/**
 * Есть ли пустая строка между двумя строками исходника.
 * @param {import('eslint').SourceCode} sourceCode исходный файл.
 * @param {number} fromLine строка предыдущего утверждения.
 * @param {number} toLine строка текущего утверждения.
 * @returns {boolean} true, если между строками есть полностью пустая строка.
 */
function hasBlankLineBetween(sourceCode, fromLine, toLine) {
  for (let line = fromLine + 1; line < toLine; line++) {
    if ((sourceCode.lines[line - 1] || '').trim() === '') return true;
  }

  return false;
}

/**
 * Превращает Program.body в массив блоков: [[ImportDeclaration, ...], [..], ..].
 * @param {import('eslint').SourceCode} sourceCode исходный файл.
 * @returns {import('estree').ImportDeclaration[][]} блоки импортов.
 */
export function collectBlocks(sourceCode) {
  const blocks = [];
  let current = null;
  let prevNode = null;

  for (const node of sourceCode.ast.body) {
    if (node.type !== 'ImportDeclaration') {
      current = null;
      prevNode = null;
      continue;
    }

    const startsBlock =
      current === null ||
      hasBlankLineBetween(sourceCode, prevNode.loc.end.line, node.loc.start.line);

    if (startsBlock) {
      current = [];
      blocks.push(current);
    }

    current.push(node);
    prevNode = node;
  }

  return blocks;
}

/**
 * Описание одного утверждения импорта с точки зрения выравнивания.
 * @param {import('eslint').SourceCode} sourceCode исходный файл.
 * @param {import('estree').ImportDeclaration} node утверждение импорта.
 * @returns {Object|null} { node, fromToken, line, fromCol, contentEnd, sameLine, sourceText }
 *   либо null, если у импорта нет ключевого слова from (side-effect импорт).
 */
export function importEntry(sourceCode, node) {
  if (!node.source) return null;

  // Токен, непосредственно предшествующий источнику: у import type это `from`,
  // у side-effect импорта — ключевое слово import. Тип токена у разных парсеров
  // различается (Keyword у espree, Identifier у @typescript-eslint), поэтому
  // сравниваем только значение.
  const fromToken = sourceCode.getTokenBefore(node.source);
  if (!fromToken || fromToken.value !== 'from') return null;

  const before = sourceCode.getTokenBefore(fromToken);
  if (!before) return null;

  return {
    node,
    fromToken,
    beforeToken: before,
    line: fromToken.loc.start.line,
    fromCol: fromToken.loc.start.column,
    contentEnd: before.loc.end.column,
    sameLine: before.loc.end.line === fromToken.loc.start.line,
    sourceText: sourceCode.getText(node.source),
  };
}

/**
 * Считает целевую колонку `from` для блока.
 * Режим preserve: уже выровненный блок с запасом не трогается.
 * @param {Object[]} entries результаты importEntry (только с sameLine === true).
 * @param {Object} options { minGap, align }.
 * @returns {Object|null} { usable, needed, uniform, existing, target, offenders }
 */
export function analyseAlignment(entries, options = {}) {
  const minGap = options.minGap ?? 1;
  const canonical = options.align === 'canonical';
  const usable = entries.filter((entry) => entry && entry.sameLine);
  if (!usable.length) return null;

  const needed = Math.max.apply(null, usable.map((entry) => entry.contentEnd)) + minGap;
  const columns = new Set(usable.map((entry) => entry.fromCol));
  const uniform = columns.size === 1;
  const existing = uniform ? usable[0].fromCol : null;

  const target = !canonical && uniform && existing >= needed ? existing : needed;
  const offenders = usable.filter((entry) => entry.fromCol !== target);

  return {
    usable, needed, uniform, existing, target, offenders, columns,
  };
}

/**
 * Текст утверждения вместе с завершающим точек с запятой (если он примыкает).
 * @param {import('eslint').SourceCode} sourceCode исходный файл.
 * @param {import('estree').Node} node утверждение.
 * @returns {string} текст утверждения с ;
 */
export function statementText(sourceCode, node) {
  const next = sourceCode.getTokenAfter(node);
  const semicolon = next && next.value === ';' && next.range[0] === node.range[1] ? ';' : '';
  return sourceCode.getText(node) + semicolon;
}

/**
 * Есть ли комментарии внутри диапазона (их нельзя молча переносить/выбрасывать фиксом).
 * @param {import('eslint').SourceCode} sourceCode исходный файл.
 * @param {number} start начало диапазона.
 * @param {number} end конец диапазона.
 * @returns {boolean} true, если внутри диапазона есть комментарий.
 */
export function hasCommentsInside(sourceCode, start, end) {
  return sourceCode.getAllComments().some((comment) => comment.range[0] >= start && comment.range[1] <= end);
}
