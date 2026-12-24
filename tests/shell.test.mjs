import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('sw.js keeps every style and script the page loads', () => {
  const files = [...read('sw.js').match(/FILES = \[(.*?)\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  const used = [...read('index.html').matchAll(/(?:href|src)="([\w-]+\.(?:css|js))"/g), ...read('app.js').matchAll(/from '\.\/([\w-]+\.js)'/g)].map(m => m[1]);
  assert.ok(used.includes('desk.css'));
  for (const f of used) assert.ok(files.includes(f), f + ' is missing from sw.js');
});
