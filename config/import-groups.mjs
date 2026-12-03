/**
 * Справочник секций импортов для eslint-plugin-mo-imports (правило `mo-imports/order`).
 *
 * Единственный источник истины: README.md -> «Порядок импортов».
 * Если правила здесь и в README расходятся — правится этот файл, затем README.
 *
 * Семантика паттернов (совпадение со строкой источника импорта как есть, без резолвера):
 *   **   — любая последовательность символов, включая «/»
 *   *    — любая последовательность символов, кроме «/»
 *   {a,b} — альтернатива
 *   !    — префикс «исключить», проверяется раньше совпадений этого же ранга
 *
 * Порядок вычисления ранга. Совпадения проверяются ПО ПОРЯДКУ МАССИВА (не по rank):
 * rank используется только при сортировке, поэтому catch-all обязан быть последним
 * элементом массива, а несколько групп могут иметь один и тот же rank.
 *   1) match: 'typeOnly'  -> ранг 1 для любого `import type ...`, независимо от пути;
 *   2) match: 'style'     -> ранг 18 для *.module.scss / *.css (проверяется раньше
 *      'relative', иначе './x.module.scss' уедет в rank 9);
 *   3) match: 'relative'  -> ранг 9 для ./x и ../x;
 *   4) первое совпадение паттерна в порядке следования в массиве;
 *   5) ничего не совпало -> 'misc', rank 14: по решению заказчика остаток живёт
 *      в одной секции с методами библиотек, отдельного «хвоста» (rank 19) нет.
 *
 * Все группы сортируемые. Замер по src/ (3181 блока импортов): остаток в rank 14 ->
 * 937 блоков с нарушениями (29,5%) и 1346 инверсий; для сравнения остаток в rank 19
 * дал бы 1024 / 1505, а полный отказ сортировать остаток — 697 / 901.
 *
 * Инлайн-типы внутри value-импорта (import X, { type Y } from 'UI/X') секцию НЕ меняют.
 *
 * rank 9 = 'views-local': объединяет views/** и относительные импорты ./x, ../x
 * (README, секция 9: «другие компоненты, например, из папки views и компоненты,
 * которые лежат в той же директории, что и разрабатываемый»).
 *
 * @typedef {Object} ImportGroup
 * @property {number} rank      Порядок секции.
 * @property {string} name      Человекочитаемое имя для сообщений правила.
 * @property {string[]} [patterns] Glob-паттерны путей.
 * @property {'typeOnly'|'relative'|'style'} [match] Спец-предикатор вместо паттернов.
 * @property {string} [note]    Комментарий для ревьюеров/README.
 */

/** @type {ImportGroup[]} */
export const importGroups = [
  {
    rank: 1,
    name: 'types',
    match: 'typeOnly',
    note: 'Любой `import type ...`, независимо от пути (README §1). Покрывает `types/modules/*` и `interfaces`.',
  },
  {
    rank: 2,
    name: 'react',
    patterns: [ 'react', 'react-dom', 'react/**' ],
    note: 'Только core react. react-icons/react-toastify/react-dnd — свои секции.',
  },
  {
    rank: 3,
    name: 'hooks',
    patterns: [ 'hooks', 'hooks/**' ],
  },
  {
    rank: 4,
    name: 'next',
    patterns: [ 'next', 'next/**' ],
  },
  {
    rank: 5,
    name: 'rsuite',
    patterns: [ 'rsuite', 'rsuite/**', '@rsuite/icons', '@rsuite/icons/**' ],
    note: '@rsuite/icons добавлен по факту: 30 импортов, в README не описан.',
  },
  {
    rank: 6,
    name: 'ui',
    patterns: [ 'UI', 'UI/**' ],
  },
  {
    rank: 7,
    name: 'view',
    patterns: [ 'components/View', 'components/View/**' ],
    note: 'Открытый вопрос: 155 мест в src нарушают приоритет 7 над 8 — формулировку README надо уточнить.',
  },
  {
    rank: 8,
    name: 'components',
    patterns: [ 'components/**' ],
  },
  {
    rank: 9,
    name: 'views-local',
    patterns: [ 'views/**' ],
    match: 'relative',
    note: './x и ../x попадают сюда же (README §9).',
  },
  {
    rank: 10,
    name: 'visual',
    patterns: [ 'react-toastify', 'react-spinners', 'highcharts', '@highcharts/react', 'react-device-detect', 'react-dropzone' ],
    note: 'Компонентные/визуальные библиотеки вне rsuite. highcharts/@highcharts — 117 импортов, в README нет.',
  },
  {
    rank: 11,
    name: 'validation',
    patterns: [ 'schema-typed', 'schema-typed/**' ],
  },
  {
    rank: 12,
    name: 'helpers',
    patterns: [ 'helpers', 'helpers/**' ],
  },
  {
    rank: 13,
    name: 'constants',
    patterns: [ 'constants', 'constants/**' ],
  },
  {
    rank: 14,
    name: 'fnlibs',
    patterns: [ 'lodash', 'lodash/**', 'date-fns', 'date-fns/**', 'qs', 'jwt-decode' ],
    note: '«Методы библиотек» (README §14). Голые `lodash`/`date-fns` добавлены по факту: 98 импортов.',
  },
  {
    rank: 15,
    name: 'classnames',
    patterns: [ 'classnames' ],
  },
  {
    rank: 16,
    name: 'icons',
    patterns: [ 'react-icons', 'react-icons/**', 'react-icons-all-files' ],
  },
  {
    rank: 17,
    name: 'api',
    patterns: [ 'api', 'api/**' ],
    note: 'Только value-импорты: методы API и экспанды. Типы ушли в rank 1.',
  },
  {
    rank: 18,
    name: 'styles',
    match: 'style',
    note: '*.module.scss / *.css — всегда последними (README §18).',
  },
  {
    rank: 14,
    name: 'misc',
    patterns: [ '**' ],
    note: 'Catch-all (последний элемент массива!). 1793 импорта (7% от 25812): store/**, @reduxjs/toolkit, react-redux, swr, react-dnd, qs, @yandex/smart-captcha, pdfjs-dist, socket.io-client, nextjs-toploader, @fontsource/*, client-only, react-cool-onclickoutside. По решению заказчика остаток получает ранг 14 (одна секция с методами библиотек), отдельного «хвоста» нет.',
  },
];

/**
 * Правила, которые НЕ являются секциями, но зафиксированы здесь,
 * чтобы плагин и README читались из одного места.
 */
export const importLayout = {
  blockIsContiguous: true,          // пустая строка/не-import оператор обрывают блок
  newlinesBetween: 0,               // пустых строк между импортами блока нет
  minNamedSpecifiersForMultiline: 2, // ≥2 named-спецификаторов -> столбик
  alignMode: 'preserve',            // уже выровненный блок не трогаем
  minGap: 1,                        // минимальный padding перед `from`
  // Предельная ДЛИНА СТРОКИ импорта после выравнивания (совпадает с @stylistic/js/max-len: 130).
  // Колонка from не может превышать maxLineLength - len(источник в кавычках) - 6.
  // Свой лимит нужен, потому что у max-len включён ignoreStrings и импорты он не ловит.
  maxLineLength: 130,
  onOverflow: 'reduce',
  considerComments: false,
  considerDirectives: false,
  extensions: [ '.ts', '.tsx' ],
};

export default importGroups;
