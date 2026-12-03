/**
 * Справочник секций импортов: компиляция glob-паттернов и определение ранга.
 *
 * Порядок проверки (важно!):
 *   1) specials typeOnly  → ранг 1
 *   2) specials style     (*.module.scss / *.css)
 *   3) specials relative  (./x, ../x)
 *   4) совпадение паттернов В ПОРЯДКЕ СЛЕДОВАНИЯ массива
 * Catch-all (`patterns: ['**']`) обязан быть последним элементом массива, иначе он
 * перехватит всё остальное. `rank` участвует только в сортировке: у разных групп может
 * быть одинаковый rank (например fnlibs и misc — 14).
 */

const STYLE_EXT_RE = /\.(module\.)?(scss|sass|css)$/;

/**
 * Glob-паттерн секции в регулярное выражение.
 * `**` — любые символы включая /, `*` — любые символы кроме /, {a,b} — альтернатива.
 * @param {string} pattern паттерн из справочника секций.
 * @returns {RegExp} анкорированное регулярное выражение.
 */
export function patternToRegExp(pattern) {
  let out = '';

  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];

    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        i++;
        if (pattern[i + 1] === '/') {
          i++;
          out += '(?:.*/)?';
        } else {
          out += '[\\s\\S]*';
        }
      } else {
        out += '[^/]*';
      }
      continue;
    }

    if (ch === '{') {
      out += '(?:';
      continue;
    }
    if (ch === '}') {
      out += ')';
      continue;
    }
    if (ch === ',') {
      out += '|';
      continue;
    }

    out += ch.replace(/[.+?^()[\]\\|$/]/g, '\\$&');
  }

  return new RegExp('^' + out + '$');
}

/**
 * Компилирует справочник секций один раз при создании правила.
 * @param {Object[]} groups массив секций (config/import-groups.mjs).
 * @returns {Object[]} те же секции с готовыми regexps.
 */
export function compileGroups(groups) {
  if (!Array.isArray(groups) || groups.length === 0) {
    throw new TypeError('mo-imports: опция "groups" обязана — массив секций из config/import-groups.mjs');
  }

  return groups.map((group) => ({
    ...group,
    regexps: (group.patterns || []).map(patternToRegExp),
  }));
}

/**
 * Относительный ли путь импорта.
 * @param {string} source путь импорта.
 * @returns {boolean} true для ./x, ../x, ., ..
 */
export function isRelativeSource(source) {
  return source === '.' || source === '..' || source.startsWith('./') || source.startsWith('../');
}

/**
 * Секция импорта.
 * @param {Object[]} groups скомпилированный справочник.
 * @param {string} source путь импорта.
 * @param {boolean} isTypeOnly import type без инлайн-спецификаторов.
 * @returns {Object} { rank, name } первой совпавшей секции.
 */
export function groupOf(groups, source, isTypeOnly) {
  const specialOrder = [ 'typeOnly', 'style', 'relative' ];

  for (const kind of specialOrder) {
    for (const group of groups) {
      if (group.match !== kind) continue;
      if (kind === 'typeOnly' && isTypeOnly) return { rank: group.rank, name: group.name };
      if (kind === 'style' && STYLE_EXT_RE.test(source)) return { rank: group.rank, name: group.name };
      if (kind === 'relative' && isRelativeSource(source)) return { rank: group.rank, name: group.name };
    }
  }

  // Спец-предикаторы (typeOnly / style / relative) имеют приоритет над паттернами,
  // но группа может иметь и предикатор, и паттерны (views-local: ./x -> 9 и views/** -> 9),
  // поэтому паттерны проверяются у всех групп в порядке массива.
  for (const group of groups) {
    if (!group.regexps.length) continue;
    if (group.regexps.some((re) => re.test(source))) return { rank: group.rank, name: group.name };
  }

  const last = groups[groups.length - 1];
  return { rank: last.rank, name: last.name };
}
