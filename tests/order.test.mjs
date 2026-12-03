import test from 'node:test';

import rule from '../rules/order.mjs';
import { runRule, testGroups } from './helpers.mjs';

const options = [{ groups: testGroups }];

test('mo-imports/order', () => {
  runRule('order', rule, {
    valid: [
      {
        code: [
          'import type { X } from \'api/x\';',
          'import { useEffect } from \'react\';',
          'import { Button } from \'rsuite\';',
          'import { Card } from \'UI/Card\';',
          'import { Block } from \'components/View/Block\';',
          'import { Filters } from \'components/Filters\';',
          'import { Page } from \'views/Page\';',
          'import { local } from \'./local\';',
          'import { format } from \'date-fns/format\';',
          'import swr from \'swr\';',
          'import { CONST } from \'constants/x\';',
          'import { get } from \'api/x\';',
          'import styles from \'./x.module.scss\';',
        ].join('\n'),
        options,
      },
      {
        // порядок внутри одной секции не проверяется
        code: [ 'import { zz } from \'api/zz\';', 'import { aa } from \'api/aa\';' ].join('\n'),
        options,
      },
      {
        // пустая строка = разные блоки, сравнения через границу нет
        code: [ 'import type { X } from \'api/x\';', '', 'import { get } from \'api/x\';' ].join('\n'),
        options,
      },
      {
        // директива не входит в блок
        code: [ '\'use client\';', '', 'import { get } from \'api/x\';' ].join('\n'),
        options,
      },
    ],
    invalid: [
      {
        // секция 7 раньше секции 8
        code: [
          'import { Filters } from \'components/Filters\';',
          'import { Block } from \'components/View/Block\';',
        ].join('\n'),
        output: [
          'import { Block } from \'components/View/Block\';',
          'import { Filters } from \'components/Filters\';',
        ].join('\n'),
        options,
        errors: [{ messageId: 'outOfOrder' }],
      },
      {
        // остаток (catch-all) имеет ранг 14, а не 19: он раньше api (17)
        code: [ 'import { get } from \'api/x\';', 'import swr from \'swr\';' ].join('\n'),
        output: [ 'import swr from \'swr\';', 'import { get } from \'api/x\';' ].join('\n'),
        options,
        errors: [{ messageId: 'outOfOrder' }],
      },
      {
        // цепочка нарушений: один фикс на весь блок, остальные только предупреждения
        code: [
          'import { Page } from \'views/Page\';',
          'import { Button } from \'rsuite\';',
          'import { useEffect } from \'react\';',
          'import type { X } from \'api/x\';',
        ].join('\n'),
        output: [
          'import type { X } from \'api/x\';',
          'import { useEffect } from \'react\';',
          'import { Button } from \'rsuite\';',
          'import { Page } from \'views/Page\';',
        ].join('\n'),
        options,
        errors: [
          { messageId: 'outOfOrder' },
          { messageId: 'outOfOrderNoFix' },
          { messageId: 'outOfOrderNoFix' },
        ],
      },
      {
        // стили (special style) всегда последними, даже относительный путь
        code: [
          'import styles from \'./x.module.scss\';',
          'import { Button } from \'rsuite\';',
        ].join('\n'),
        output: [
          'import { Button } from \'rsuite\';',
          'import styles from \'./x.module.scss\';',
        ].join('\n'),
        options,
        errors: [{ messageId: 'outOfOrder' }],
      },
      {
        // import type — секция 1 независимо от пути
        code: [ 'import { get } from \'api/x\';', 'import type { X } from \'api/x\';' ].join('\n'),
        output: [ 'import type { X } from \'api/x\';', 'import { get } from \'api/x\';' ].join('\n'),
        options,
        errors: [{ messageId: 'outOfOrder' }],
      },
      {
        // многострочный импорт переносится целиком
        code: [ 'import API, {', '  useGet,', '} from \'api/system-settings\';', 'import { Button } from \'rsuite\';' ].join('\n'),
        output: [ 'import { Button } from \'rsuite\';', 'import API, {', '  useGet,', '} from \'api/system-settings\';' ].join('\n'),
        options,
        errors: [{ messageId: 'outOfOrder' }],
      },
      {
        // блок с комментарием внутри не переставляется автоматически
        code: [
          'import { Page } from \'views/Page\';',
          '// комментарий, который держит импорт на месте',
          'import { Button } from \'rsuite\';',
        ].join('\n'),
        output: null,
        options,
        errors: [{ messageId: 'outOfOrderNoFix' }],
      },
    ],
  });
});
