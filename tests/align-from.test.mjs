import test from 'node:test';

import rule from '../rules/align-from.mjs';
import { alignBlock, runRule } from './helpers.mjs';

const rows = [
  [ 'import API', '\'api\'' ],
  [ 'import { get }', '\'api/x\'' ],
];

test('mo-imports/align-from', () => {
  const multilineAligned = [
    'import API, {',
    '  useGet,',
    alignBlock([[ '}', '\'api/system-settings\'' ]], 24),
    alignBlock([[ 'import { get }', '\'api/x\'' ]], 24),
  ].join('\n');

  runRule('align-from', rule, {
    valid: [
      // одиночный импорт: from уже на канонической колонке
      'import API from \'api\';',
      // выровненный блок с запасом — режим preserve его не трогает
      alignBlock(
        [
          [ 'import type { Metadata }', '\'next\'' ],
          [ 'import { useSession }', '\'helpers/session\'' ],
        ],
        30,
      ),
      // многострочный импорт: колонка считается по закрывающей скобке
      multilineAligned,
      // директива обрывает блок, импорты после неё выровнены
      '\'use client\';\n\n' + alignBlock(rows, 15),
      // side-effect импорты без from не участвуют в выравнивании
      alignBlock([[ 'import API', '\'api\'' ]], 11) + '\nimport \'side-effect\';',
      // блок, где головы длиннее лимита, но from уже на месте (preserve)
      {
        code: alignBlock([[ 'import { aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa }', '\'x\'' ]], 55),
        options: [{ maxLineLength: 40 }],
      },
    ],
    invalid: [
      {
        code: 'import API  from \'api\';\nimport { get } from \'api/x\';',
        output: alignBlock(rows, 15),
        errors: [{ messageId: 'notAligned' }],
      },
      {
        // выровнено, но padding меньше minGap
        code: alignBlock(rows, 15),
        options: [{ minGap: 2 }],
        output: alignBlock(rows, 16),
        errors: [{ messageId: 'columnShift' }],
      },
      {
        // canonical: запас срезается до канонической колонки
        code: alignBlock(
          [
            [ 'import type { Metadata }', '\'next\'' ],
            [ 'import { useSession }', '\'helpers/session\'' ],
          ],
          30,
        ),
        options: [{ align: 'canonical' }],
        output: alignBlock(
          [
            [ 'import type { Metadata }', '\'next\'' ],
            [ 'import { useSession }', '\'helpers/session\'' ],
          ],
          25,
        ),
        errors: [{ messageId: 'columnShift' }],
      },
      {
        // reduce: колонка урезается, но не ниже max(голова) + 1
        code: 'import API   from \'x\';\nimport { get }   from \'y\';',
        options: [{ minGap: 6, maxLineLength: 27 }],
        output: 'import API        from \'x\';\nimport { get }    from \'y\';',
        errors: [{ messageId: 'notAligned' }],
      },
      {
        // skip: переполнение — только предупреждение, фиксов нет
        code: 'import API   from \'x\';\nimport { get }   from \'y\';',
        options: [{ minGap: 6, maxLineLength: 27, onOverflow: 'skip' }],
        output: null,
        errors: [{ messageId: 'overflow' }],
      },
      {
        code:
          'import API, {\n  useGet,\n' +
          alignBlock([[ '}', '\'api/system-settings\'' ]], 30) +
          '\n' +
          alignBlock([[ 'import { get }', '\'api/x\'' ]], 24),
        output:
          'import API, {\n  useGet,\n' +
          alignBlock([[ '}', '\'api/system-settings\'' ]], 15) +
          '\n' +
          alignBlock([[ 'import { get }', '\'api/x\'' ]], 15),
        errors: [{ messageId: 'notAligned' }],
      },
      {
        // CRLF
        code: 'import API  from \'api\';\r\nimport { get } from \'api/x\';',
        output: alignBlock(rows, 15).split('\n').join('\r\n'),
        errors: [{ messageId: 'notAligned' }],
      },
    ],
  });
});
