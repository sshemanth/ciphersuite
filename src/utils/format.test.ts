import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCurrency,
  setActiveCurrency,
  getActiveCurrency,
  getCurrencySymbol,
  WORLD_CURRENCIES,
} from './format';

test('formatCurrency formats standard and compact values accurately', () => {
  setActiveCurrency('USD');
  assert.equal(formatCurrency(425000), '$425,000');
  assert.equal(formatCurrency(4850000, true), '$4.85M');
  assert.equal(formatCurrency(94000, true), '$94K');
});

test('WORLD_CURRENCIES and active currency management', () => {
  assert.ok(WORLD_CURRENCIES.length >= 15);
  assert.equal(getCurrencySymbol('USD'), '$');
  assert.equal(getCurrencySymbol('INR'), '₹');
  assert.equal(getCurrencySymbol('EUR'), '€');
  assert.equal(getCurrencySymbol('GBP'), '£');
  assert.equal(getCurrencySymbol('AED'), 'AED ');

  setActiveCurrency('EUR');
  assert.equal(getActiveCurrency(), 'EUR');
  assert.equal(getCurrencySymbol(), '€');
  assert.equal(formatCurrency(1200000, true), '€1.2M');

  setActiveCurrency('INR');
  assert.equal(getActiveCurrency(), 'INR');
  assert.equal(getCurrencySymbol(), '₹');
  assert.equal(formatCurrency(5000000, true), '₹5M');

  // Reset back to USD
  setActiveCurrency('USD');
  assert.equal(getActiveCurrency(), 'USD');
});
