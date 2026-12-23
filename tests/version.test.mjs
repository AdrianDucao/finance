import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changelog } from '../versions.js';
test('CHANGELOG.md matches versions.js (npm run changelog)', () => assert.equal(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'), changelog()));
