import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { Linter } from 'eslint';
import tsParser from '@typescript-eslint/parser';

import plugin from '../index.mjs';
import { importGroups, importLayout } from '../config/import-groups.mjs';

const root = path.resolve(import.meta.dirname, '../../../..');
const linter = new Linter({ configType: 'flat' });

const languageOptions = {
  parser: tsParser,
  sourceType: 'module',
  ecmaVersion: 2023,
  parserOptions: { ecmaFeatures: { jsx: true } },
};

const moImportsRules = {
  'mo-imports/order': [ 'warn', { groups: importGroups, newlinesBetween: 0 }],
  'mo-imports/specifier-layout': [
    'warn',
    {
      minNamedSpecifiersForMultiline: importLayout.minNamedSpecifiersForMultiline,
      mode: 'expand',
      trailingComma: 'always-multiline',
      indent: 2,
    },
  ],
  'mo-imports/align-from': [
    'warn',
    {
      align: importLayout.alignMode,
      minGap: importLayout.minGap,
      maxLineLength: importLayout.maxLineLength,
      onOverflow: importLayout.onOverflow,
    },
  ],
};

// Вспомогательное «правило» нужно, чтобы получать список верхнеуровневых утверждений
// из AST, а не разбира исходник регуляркой.
const shapeProbe = {
  meta: { type: 'problem', schema: [] },
  create: (context) => ({
    'Program:exit': (program) => {
      for (const node of program.body) {
        const text = context.sourceCode
        .getText(node)
        .replace(/\s+/g, ' ')
        .replace(/,(\s*\})/g, '$1')
        .trim();
        context.report({ loc: node.loc.start, message: 'STMT:' + node.type + ':' + text });
      }
    },
  }),
};

const probeConfig = {
  plugins: { probe: { rules: { shape: shapeProbe } } },
  languageOptions,
  rules: { 'probe/shape': 'warn' },
};

/**
 * Сообщения только правил mo-imports.
 * @param {string} code текст файла.
 * @returns {import('eslint').LintMessage[]} замечания плагина.
 */
function lintText(code) {
  return linter
  .verify(code, { plugins: { 'mo-imports': plugin }, languageOptions, rules: moImportsRules })
  .filter((message) => message.ruleId?.startsWith('mo-imports'));
}

/**
 * Зафиксировать текст, не записывая его на диск.
 * @param {string} code текст файла.
 * @returns {string} текст после всех прогонов фикса.
 */
function fixText(code) {
  return linter.verifyAndFix(code, {
    plugins: { 'mo-imports': plugin },
    languageOptions,
    rules: moImportsRules,
  }).output;
}

/**
 * Нормализованный набор верхнеуровневых утверждений файла.
 * @param {string} code текст файла.
 * @returns {string[]} отсортированный список «тип:текст».
 */
function statementsOf(code) {
  return linter
  .verify(code, probeConfig)
  .filter((message) => message.message.startsWith('STMT:'))
  .map((message) => message.message)
  .sort();
}

/**
 * Является ли фрагмент только импортами (без ошибок парсинга и прочего кода).
 * @param {string} code фрагмент.
 * @returns {boolean} true, если все верхнеуровневые утверждения — импорты.
 */
function isImportOnly(code) {
  const messages = linter.verify(code, probeConfig);
  if (messages.some((message) => message.fatal)) return false;
  const statements = messages.filter((message) => message.message.startsWith('STMT:'));
  return statements.length > 0 && statements.every((message) => message.message.startsWith('STMT:ImportDeclaration:'));
}

/**
 * Все .ts/.tsx проекта (кроме исходников самого плагина).
 * @param {string} dir директория.
 * @returns {string[]} абсолютные пути файлов.
 */
function collectSourceFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'eslint-plugins') continue;
      out.push(...collectSourceFiles(full));
      continue;
    }
    if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out.sort();
}

test('golden: фикс на реальных файлах сохранён, идемпотентен и не меняет набор импортов', () => {
  const candidates = collectSourceFiles(path.join(root, 'src')).filter(
    (file) => readFileSync(file, 'utf8').includes('import '),
  );
  const step = Math.max(1, Math.floor(candidates.length / 40));
  const files = candidates.filter((_, index) => index % step === 0);
  let totalMessages = 0;

  for (const file of files) {
    const relative = path.relative(root, file);
    const before = readFileSync(file, 'utf8');
    const messages = lintText(before);
    totalMessages += messages.length;

    const after = fixText(before);

    assert.equal(
      linter.verify(after, probeConfig).filter((m) => m.fatal).length,
      0,
      `после фикса файл не парсится: ${relative}`,
    );

    assert.deepEqual(statementsOf(after), statementsOf(before), `набор импортов изменён: ${relative}`);

    const unfixed = lintText(after).filter((message) => message.fix !== undefined);
    assert.equal(unfixed.length, 0, `фикс не сошёлся: ${relative}: ${unfixed.map((m) => m.message).join(' | ')}`);
    assert.equal(fixText(after), after, `фикс не идемпотентен: ${relative}`);

    const longBefore = before.split('\n').filter((line) => line.length > importLayout.maxLineLength).length;
    const longAfter = after.split('\n').filter((line) => line.length > importLayout.maxLineLength).length;
    assert.ok(longAfter <= longBefore, `выравнивание удлиннило строки: ${relative}`);
  }

  assert.ok(files.length >= 20, `выборка golden-файлов слишком маленькая: ${files.length}`);
  assert.ok(totalMessages > 0, 'ни одного замечания на выборке — правила, скорее всего, не подключены');
});

test('golden: примеры импортов из README проходят все три правила без замечаний', () => {
  const readme = readFileSync(path.join(root, 'README.md'), 'utf8');
  const fences = Array.from(readme.matchAll(/```[^\n]*\n([\s\S]*?)```/g)).map((match) => match[1]);
  const importExamples = fences.filter(isImportOnly);

  assert.ok(importExamples.length >= 8, `в README найдено примеров импортов: ${importExamples.length}`);

  for (const [ index, block ] of importExamples.entries()) {
    const messages = lintText(block);
    assert.equal(
      messages.length,
      0,
      `пример импортов №${index + 1} в README нарушает правила: ${messages
      .map((m) => `${m.ruleId}:${m.line} ${m.message}`)
      .join(' | ')}`,
    );
  }
});
