import { RuleTester } from 'eslint';
import tsParser from '@typescript-eslint/parser';

export const languageOptions = {
  parser: tsParser,
  ecmaVersion: 2023,
  sourceType: 'module',
};

/**
 * Мини-конструктор блока импортов, выровненного по колонке from.
 * Нужен, чтобы в тестах не считать пробелы руками.
 * @param {Array<[string, string]>} rows пары [голова, источник].
 * @param {number} col колонка, с которой начинается from.
 * @returns {string} текст блока.
 */
export function alignBlock(rows, col) {
  return rows
  .map(([ head, source ]) => head + ' '.repeat(Math.max(1, col - head.length)) + 'from ' + source + ';')
  .join('\n');
}

/**
 * Прогон RuleTester для одного правила.
 * @param {string} name имя правила.
 * @param {Object} rule реализация правила.
 * @param {Object} tests { valid, invalid }.
 * @param {Object} [settings] настройки ESLint (rules/languageOptions).
 */
export function runRule(name, rule, tests, settings = {}) {
  const ruleTester = new RuleTester({
    languageOptions,
    ...settings,
  });

  ruleTester.run(name, rule, tests);
}

/**
 * Настройки правил mo-imports для тестов: компактный, но реальный справочник секций.
 */
export const testGroups = [
  {
    rank: 1, name: 'types', match: 'typeOnly', patterns: [],
  },
  { rank: 2, name: 'react', patterns: [ 'react' ] },
  { rank: 5, name: 'rsuite', patterns: [ 'rsuite', 'rsuite/**' ] },
  { rank: 6, name: 'ui', patterns: [ 'UI', 'UI/**' ] },
  { rank: 7, name: 'view', patterns: [ 'components/View', 'components/View/**' ] },
  { rank: 8, name: 'components', patterns: [ 'components', 'components/**' ] },
  { rank: 9, name: 'views', patterns: [ 'views', 'views/**', '.', '..', './**', '../**' ] },
  { rank: 12, name: 'helpers', patterns: [ 'helpers', 'helpers/**' ] },
  { rank: 14, name: 'fnlibs', patterns: [ 'lodash', 'lodash/**', 'date-fns', 'date-fns/**' ] },
  { rank: 16, name: 'constants', patterns: [ 'constants', 'constants/**' ] },
  { rank: 17, name: 'api', patterns: [ 'api', 'api/**' ] },
  {
    rank: 18, name: 'styles', match: 'style', patterns: [],
  },
  { rank: 14, name: 'misc', patterns: [ '**' ] },
];
