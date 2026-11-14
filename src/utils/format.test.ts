import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCurrency } from './format';

test('formatCurrency formats standard and compact values accurately', () => {
  assert.equal(formatCurrency(425000), '$425,000');
  assert.equal(formatCurrency(4850000, true), '$4.85M');
  assert.equal(formatCurrency(94000, true), '$94K');
});
