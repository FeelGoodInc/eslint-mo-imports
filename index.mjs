/**
 * eslint-plugin-mo-imports — правила форматирования импортов мо-фронта.
 *
 * Порядок применения важен: order → specifier-layout → align-from.
 * ESLint применяет фиксы правил в одном прогоне только если их диапазоны не пересекаются,
 * поэтому конвергенция рассчитана на 2 прогона (максимум ESLint — 10).
 */

import alignFrom from './rules/align-from.mjs';
import order from './rules/order.mjs';
import specifierLayout from './rules/specifier-layout.mjs';

export const meta = {
  name: 'eslint-plugin-mo-imports',
  version: '0.1.0',
};

export const moImportsPlugin = {
  meta,
  rules: {
    order,
    'specifier-layout': specifierLayout,
    'align-from': alignFrom,
  },
};

export default moImportsPlugin;
