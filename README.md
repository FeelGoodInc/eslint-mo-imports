# eslint-plugin-mo-imports

Плагины правил форматирования импортов мо-фронта. Спецификация и обоснование правил —
[docs/import-plugin-spec.md](docs/import-plugin-spec.md), справочник секций —
[config/import-groups.mjs](config/import-groups.mjs). Плагин лежит в `src/eslint-plugins/mo-imports`.

Плагин написан под конкретный регламент проекта: правки применяются **только когда
разработчик сам сохраняет файл** (WebStorm «Run eslint --fix on save», VSCode
`source.fixAll.eslint`). Пакетного реформата `eslint . --fix` нет ни в скриптах, ни в CI.

## Состав

| Правило | Что делает | Фикс |
|---|---|---|
| `mo-imports/order` | Секции импортов по порядку README (ранг неубывающий внутри блока) | да, перестановка всего блока |
| `mo-imports/specifier-layout` | ≥2 именованных спецификаторов — в столбик | да |
| `mo-imports/align-from` | Колонка `from` одинакова во всём блоке | да |

Порядок применения: `order` → `specifier-layout` → `align-from`. Конвергенция рассчитана
на два прогона ESLint (лимит — 10); тест `convergence.test.mjs` это проверяет.

## Подключение

`eslint.config.mjs` уже подключает плагин и читает справочник секций из
`src/eslint-plugins/mo-imports/config/import-groups.mjs`, поэтому IDE с `fixAll на save`
подхватывает правила без дополнительных настроек. Опции правил берутся из `importLayout`,
чтобы конфиг и документ читались из одного места.

Для исходников самого плагина (`src/eslint-plugins/mo-imports/**`) правила про импорты выключены:
там служебные импорты (`node:*`, `eslint`, `./lib/..`), они подчиняются другой конвенции.

## Опции

```js
"mo-imports/order": ["warn", {
  groups: importGroups,          // обязательно: справочник секций
  newlinesBetween: 0,            // 0 | 1 | "ignore"
}],
"mo-imports/specifier-layout": ["warn", {
  minNamedSpecifiersForMultiline: 2,   // >=2 -> столбик; collapse нет
  mode: "expand",
  trailingComma: "always-multiline",   // синхронно с @stylistic/js/comma-dangle
  indent: 2,
}],
"mo-imports/align-from": ["warn", {
  align: "preserve",             // "preserve" | "canonical"
  minGap: 1,
  maxLineLength: 130,            // лимит длины строки импорта
  onOverflow: "reduce",          // "reduce" | "skip" | "multiline"
}],
```

Связь колонки и длины строки: `длина = колонка_from + len(источник в кавычках) + 6`,
поэтому предельная колонка = `maxLineLength − len(источник) − 6`. Собственный лимит нужен
потому, что у `@stylistic/js/max-len` включён `ignoreStrings` и импорты он не ловит.

## Граничные случаи

* Директивы `'use client'` / `'use server'` блок обрывают и в расчётах не участвуют.
* Пустая строка между импортами — начало нового блока: сравнение через границу не проводится.
* Комментарий внутри блока фикс `order` не применяется (сообщение без автоправки),
  комментарий внутри фигурных скобок фикс `specifier-layout` не применяется.
* Side-effect импорты (`import './theme.css';`) в выравнивании не участвуют, но в порядке секций участвуют.
* `import type` секция 1 независимо от пути; инлайн-тип (`{ type X }`) секцию не меняет.
* Относительные пути секция 9; `*.module.scss` / `*.css` секция 18, даже если путь относительный.
* Остаток (всё, что не попало ни в одну секцию) ранг 14 вместе с методами библиотек.

## Проверки

```bash
npm run test:plugins     # RuleTester по трём правилам + golden-тесты по реальному src и README
npm run import:stats     # снимок состояния импортов и количество замечаний (ничего не правит)
npm run import:stats -- --json   # машиночитаемый вывод
```

Golden-тесты проверяют три свойства на выборке реальных файлов:
набор импортов не меняется, фикс идемпотелен (повторный прогон ничего не меняет),
выравнивание не создаёт строк длиннее `maxLineLength`.
