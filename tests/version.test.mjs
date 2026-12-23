import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('the app shows the version at the top of the changelog', () => assert.equal(read('app.js').match(/const VERSION = '([\d.]+)'/)?.[1], read('CHANGELOG.md').match(/^## ([\d.]+) /m)[1]));
