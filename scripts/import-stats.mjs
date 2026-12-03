/**
 * import:stats — снимок состояния импортов в src.
 *
 * Скрипт запускает ESLint с конфигурацией проекта (правила mo-imports уже подключены)
 * и печатает два блока цифр:
 *   1) фактическое состояние импортов в коде (блоки, выравнивание, многострочность);
 *   2) сколько замечаний выдадут правила — то есть что появится в IDE при сохранении файла.
 *
 * Ничего не исправляет и не записывает: фикс живёт только в редакторе (source.fixAll на save).
 * Запуск: npm run import:stats [--json] [директория...]
 */

import { ESLint } from 'eslint';

import { analyseAlignment, collectBlocks, importEntry } from '../lib/block.mjs';
import { compileGroups, groupOf } from '../lib/groups.mjs';
import { importGroups, importLayout } from '../config/import-groups.mjs';

const groups = compileGroups(importGroups);
const flags = process.argv.slice(2);
const asJson = flags.includes('--json');
const dirs = flags.filter((arg) => !arg.startsWith('--'));
const targets = dirs.length ? dirs : [ 'src' ];

/**
 * Снимок по одному файлу.
 * @param {import('eslint').SourceCode} sourceCode разобранный файл.
 * @returns {Object} счётчики по файлу.
 */
function fileStats(sourceCode) {
  const stats = {
    imports: 0,
    blocks: 0,
    uniform: 0,
    canonical: 0,
    drift: 0,
    misaligned: 0,
    multiline: 0,
    singleMultiNamed: 0,
    maxCol: 0,
    maxLine: 0,
    inversions: 0,
    pairs: {},
  };

  for (const block of collectBlocks(sourceCode)) {
    stats.blocks += 1;

    const entries = block.map((node) => importEntry(sourceCode, node)).filter(Boolean);
    stats.imports += block.length;

    for (const node of block) {
      const entry = importEntry(sourceCode, node);
      const named = node.specifiers.filter((specifier) => specifier.type === 'ImportSpecifier').length;
      const multiline = entry ? entry.fromToken.loc.start.line > node.loc.start.line : false;

      if (multiline) stats.multiline += 1;
      else if (named >= importLayout.minNamedSpecifiersForMultiline) stats.singleMultiNamed += 1;

      for (let line = node.loc.start.line; line <= node.loc.end.line; line++) {
        const length = (sourceCode.lines[line - 1] || '').length;
        if (length > stats.maxLine) stats.maxLine = length;
      }
    }

    let maxRank = -1;
    for (const node of block) {
      const source = node.source ? node.source.value : '';
      const isTypeOnly =
        node.importKind === 'type' || /^import\s+type\s/.test(sourceCode.getText(node));
      const { rank } = groupOf(groups, source, isTypeOnly);

      if (rank < maxRank) {
        stats.inversions += 1;
        const key = rank + '->' + maxRank;
        stats.pairs[key] = (stats.pairs[key] || 0) + 1;
      }
      maxRank = Math.max(maxRank, rank);
    }

    const alignment = analyseAlignment(entries, { minGap: importLayout.minGap });
    if (!alignment) continue;

    if (!alignment.uniform) {
      stats.misaligned += 1;
      continue;
    }

    stats.uniform += 1;
    stats.maxCol = Math.max(stats.maxCol, alignment.existing);
    if (alignment.existing === alignment.needed) stats.canonical += 1;
    else stats.drift += 1;
  }

  return stats;
}

const collector = {
  meta: { type: 'problem', schema: [] },
  create: (context) => ({
    'Program:exit': () =>
      context.report({
        loc: { line: 1, column: 0 },
        message: 'STATS:' + JSON.stringify(fileStats(context.sourceCode)),
      }),
  }),
};

const eslint = new ESLint({
  overrideConfig: [
    {
      plugins: { 'mo-stats': { rules: { collect: collector } } },
      rules: { 'mo-stats/collect': 'warn' },
    },
  ],
});

const results = await eslint.lintFiles(targets);

const corpus = {
  filesLinted: results.length,
  filesWithImports: 0,
  filesWithMessages: 0,
  imports: 0,
  blocks: 0,
  uniform: 0,
  canonical: 0,
  drift: 0,
  misaligned: 0,
  multiline: 0,
  singleMultiNamed: 0,
  maxCol: 0,
  maxLine: 0,
  inversions: 0,
};

const rules = new Map();
const pairs = new Map();
const samples = new Map();

for (const result of results) {
  let fileStatsSeen = null;

  // Исходники самого плагина в статистику приложения не входят
  if (result.filePath.split(/[\\/]/).includes('eslint-plugins')) continue;

  for (const message of result.messages) {
    if (message.ruleId === 'mo-stats/collect') {
      fileStatsSeen = JSON.parse(message.message.slice('STATS:'.length));
      continue;
    }
    if (!message.ruleId || !message.ruleId.startsWith('mo-imports/')) continue;

    const entry = rules.get(message.ruleId) || { messages: 0, files: new Set() };
    entry.messages += 1;
    entry.files.add(result.filePath);
    rules.set(message.ruleId, entry);

    const sampleKey = message.ruleId + '|' + message.message;
    samples.set(sampleKey, (samples.get(sampleKey) || 0) + 1);
  }

  if (fileStatsSeen && fileStatsSeen.imports > 0) {
    corpus.filesWithImports += 1;
    for (const key of [ 'imports', 'blocks', 'uniform', 'canonical', 'drift', 'misaligned', 'multiline', 'singleMultiNamed', 'inversions' ]) {
      corpus[key] += fileStatsSeen[key];
    }
    corpus.maxCol = Math.max(corpus.maxCol, fileStatsSeen.maxCol);
    corpus.maxLine = Math.max(corpus.maxLine, fileStatsSeen.maxLine);

    for (const [ key, count ] of Object.entries(fileStatsSeen.pairs)) {
      pairs.set(key, (pairs.get(key) || 0) + count);
    }
  }

  if (result.messages.some((message) => message.ruleId && message.ruleId.startsWith('mo-imports/'))) {
    corpus.filesWithMessages += 1;
  }
}

corpus.rules = Array.from(rules.entries())
.map(([ ruleId, entry ]) => ({ ruleId, messages: entry.messages, files: entry.files.size }))
.sort((a, b) => b.messages - a.messages);

corpus.topPairs = Array.from(pairs.entries())
.sort((a, b) => b[1] - a[1])
.slice(0, 10)
.map(([ pair, count ]) => ({ pair, count }));

corpus.topMessages = Array.from(samples.entries())
.map(([ key, count ]) => {
  const [ ruleId, message ] = key.split('|');
  return { ruleId, message, count };
})
.sort((a, b) => b.count - a.count)
.slice(0, 10);

if (asJson) {
  console.log(JSON.stringify(corpus, null, 2));
} else {
  const percent = (value, total) => (total ? Math.round((value / total) * 1000) / 10 : 0);

  console.log('Директории:', targets.join(', '));
  console.log('Файлов просмотрено:', corpus.filesLinted, '| с импортами:', corpus.filesWithImports);
  console.log('Файлов, которые получат замечания mo-imports при сохранении:', corpus.filesWithMessages);
  console.log('Импортирующих утверждений:', corpus.imports, '| блоков импортов:', corpus.blocks);
  console.log(
    '  выровненных по from:',
    corpus.uniform,
    `(${percent(corpus.uniform, corpus.blocks)}%)`,
    '| канонических:',
    corpus.canonical,
    '| с запасом (дрейф):',
    corpus.drift,
    '| рассогласованных:',
    corpus.misaligned,
  );
  console.log('  макс. колонка from:', corpus.maxCol, '| макс. длина строки импорта:', corpus.maxLine);
  console.log(
    '  многострочных утверждений:',
    corpus.multiline,
    `(${percent(corpus.multiline, corpus.imports)}%)`,
    '| однострочных с >=2 именованными:',
    corpus.singleMultiNamed,
  );
  console.log('Инверсий порядка секций:', corpus.inversions);
  console.log('Топ инверсий (ранг_нарушителя->ранг_который_раньше):');
  for (const { pair, count } of corpus.topPairs) console.log('  ', pair, count);

  console.log('Замечания правил mo-imports (появятся в IDE при сохранении файла):');
  for (const { ruleId, messages, files } of corpus.rules) {
    console.log('  ' + ruleId + ':', messages, 'сообщений в', files, 'файлах');
  }
}
