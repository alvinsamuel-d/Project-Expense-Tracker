import test from 'node:test';
import assert from 'node:assert/strict';
import { iconFor } from './categoryIcons.js';

test('icons follow the category name, and never a pet', () => {
  assert.equal(iconFor('Food & Dining').icon, '🍽️');
  assert.equal(iconFor('Salary').icon, '💼');
  assert.equal(iconFor('Shopping').icon, '🛒');
  assert.equal(iconFor('Zzz').icon, 'Z');
  for (const n of ['Pets', 'Pet', 'Dog']) assert.ok(!/🐶|🐱|🐾|🐕/.test(iconFor(n).icon));
});
