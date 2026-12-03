import test from 'node:test';

import rule from '../rules/specifier-layout.mjs';
import { runRule } from './helpers.mjs';

test('mo-imports/specifier-layout', () => {
  runRule('specifier-layout', rule, {
    valid: [
      'import API from \'api\';',
      // default + один именованный (пусть и инлайн-тип) — остаётся в одну строку
      'import UISmartList, { type UISmartListProps } from \'UI/SmartList\';',
      'import type { A } from \'types/foo\';',
      'import * as ns from \'api/system-settings\';',
      'import \'./theme.css\';',
      {
        code: 'import { useA, useB } from \'helpers/x\';',
        options: [{ minNamedSpecifiersForMultiline: 3 }],
      },
      'import API, {\n  useGet,\n  usePost,\n} from \'api/system-settings\';',
      'import type {\n  A,\n  B,\n} from \'types/foo\';',
    ],
    invalid: [
      {
        code: 'import API, { useGet, usePost } from \'api/system-settings\';',
        output: 'import API, {\n  useGet,\n  usePost,\n} from \'api/system-settings\';',
        errors: [{ messageId: 'columnar' }],
      },
      {
        code: 'import { Metadata, NextPage } from \'next\';',
        output: 'import {\n  Metadata,\n  NextPage,\n} from \'next\';',
        errors: [{ messageId: 'columnar' }],
      },
      {
        code: 'import type { TechOperatingTime, TechOperatingTimeValue } from \'api/entities/operating-time\';',
        output:
          'import type {\n  TechOperatingTime,\n  TechOperatingTimeValue,\n} from \'api/entities/operating-time\';',
        errors: [{ messageId: 'columnar' }],
      },
      {
        // инлайн-тип сохраняется как есть, второй спецификатор уводит в столбик
        code: 'import UISmartList, { type UISmartListProps, useList } from \'UI/SmartList\';',
        output: 'import UISmartList, {\n  type UISmartListProps,\n  useList,\n} from \'UI/SmartList\';',
        errors: [{ messageId: 'columnar' }],
      },
      {
        // переименования сохраняются
        code: 'import { get as getTyped, post as postTyped } from \'api/x\';',
        output: 'import {\n  get as getTyped,\n  post as postTyped,\n} from \'api/x\';',
        errors: [{ messageId: 'columnar' }],
      },
      {
        code: 'import { useA, useB } from \'helpers/x\';',
        options: [{ trailingComma: 'never' }],
        output: 'import {\n  useA,\n  useB\n} from \'helpers/x\';',
        errors: [{ messageId: 'columnar' }],
      },
      {
        code: 'import { useA, useB } from \'helpers/x\';',
        options: [{ indent: 4 }],
        output: 'import {\n    useA,\n    useB,\n} from \'helpers/x\';',
        errors: [{ messageId: 'columnar' }],
      },
      {
        // комментарии внутри скобок: предложение без автоматической правки
        code: 'import { useA, /* временно */ useB } from \'helpers/x\';',
        output: null,
        errors: [{ messageId: 'comments' }],
      },
    ],
  });
});
