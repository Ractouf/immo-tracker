import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_COST_SETTINGS as S, parseCostSettings, trueCost } from '../src/listings/true-cost.ts';

const flat = (extra = {}) => ({
  transaction: 'for-rent', price: 800, monthlyCharges: 100, peb: 'D', energyConsumption: null, netHabitableSurface: 50, heatingType: 'GAS',
  waterIncluded: null, heatingIncluded: null, electricityIncluded: null, internetIncluded: null, ...extra,
});

test('counts every bill the ad does not say is included', () => {
  const cost = trueCost(flat(), S);
  // Heating: 180 kWh × 50 m² × 0.8 × 0.09 € / 12 = 54 €.
  assert.deepEqual(cost.parts.map((p) => [p.label, p.amount]), [
    ['Loyer', 800], ['Charges', 100], ['Chauffage et eau chaude', 54], ['Électricité', 50], ['Eau', 20], ['Internet', 40],
  ]);
  assert.equal(cost.total, 1064);
  assert.equal(cost.estimated, 164);
});

test('leaves out what the charges cover, and counts what is paid on top', () => {
  const cost = trueCost(flat({ heatingIncluded: true, waterIncluded: true, electricityIncluded: false }), S);
  assert.deepEqual(cost.parts.map((p) => p.label), ['Loyer', 'Charges', 'Électricité', 'Internet']);
  assert.equal(cost.total, 990);
});

test('all-in flat costs its rent, charges and internet only', () => {
  assert.equal(trueCost(flat({ heatingIncluded: true, waterIncluded: true, electricityIncluded: true, internetIncluded: true }), S).total, 900);
});

test('uses the ad energy figure, a PEB class midpoint, or an average flat', () => {
  const heat = (extra) => trueCost(flat(extra), S).parts.find((p) => p.label.startsWith('Chauffage'));
  assert.equal(heat({ energyConsumption: 300 }).amount, 90);
  assert.equal(heat({ peb: 'B' }).amount, 21);
  assert.match(heat({ peb: null }).basis, /PEB inconnu/);
  assert.match(heat({ netHabitableSurface: null }).basis, /40 m² supposés/);
});

test('electric heating is billed per real kWh at the electricity price', () => {
  // 180 × 50 / 2.5 × 0.8 × 0.32 / 12 = 77, against 54 with gas.
  assert.equal(trueCost(flat({ heatingType: 'ELECTRIC' }), S).parts[2].amount, 77);
});

test('unknown charges are estimated, and sales or missing rents get nothing', () => {
  const cost = trueCost(flat({ monthlyCharges: null }), S);
  assert.deepEqual(cost.parts[1], { label: 'Charges (non indiquées)', amount: 50, estimated: true });
  assert.equal(trueCost(flat({ transaction: 'for-sale' }), S), null);
  assert.equal(trueCost(flat({ price: null }), S), null);
});

test('charges missing from the data are read from the ad text', () => {
  const charges = (chargesText) => trueCost(flat({ monthlyCharges: null, chargesText }), S).parts[1];
  assert.deepEqual(charges('Charges of 175 € include ALL charges such as Wifi'), { label: 'Charges (lues dans le texte)', amount: 175, estimated: false });
  assert.equal(charges('Loyer : 775 € charges comprises, dont 70 € de provisions').amount, 0);
  assert.equal(charges(null).label, 'Charges (non indiquées)');
});

test('settings keep only valid numbers', () => {
  assert.deepEqual(parseCostSettings({ waterPerMonth: 25, internetPerMonth: -3, gasPricePerKwh: 'x', extra: 1 }), { ...S, waterPerMonth: 25 });
  assert.deepEqual(parseCostSettings(null), S);
});

test('counts the lowest rent asked by the flat’s ads online', () => {
  const cost = trueCost(flat({ price: 895 }), S, [{ source: 'immovlan', price: 820 }, { source: 'immoweb', price: 900 }]);
  assert.equal(cost.parts[0].label, 'Loyer (annonce la moins chère)');
  assert.equal(cost.parts[0].amount, 820);
  assert.match(cost.parts[0].basis, /Immovlan à 820 €, au lieu de 895/);
  assert.equal(cost.total, 1064 - 800 + 820);
  assert.equal(trueCost(flat(), S, [{ source: 'immoweb', price: 850 }]).parts[0].label, 'Loyer', 'a higher rent elsewhere changes nothing');
});

test('counts the cheaper ad’s own charges, and picks it by rent plus charges', () => {
  // 770 + 130 on one ad, 835 with 95 € charges in the rent on the other: the second is cheaper.
  const shown = flat({ price: 835, monthlyCharges: null, chargesText: '835 € charges comprises', waterIncluded: true });
  const pricier = { source: 'immovlan', price: 770, monthlyCharges: 130, chargesText: null, waterIncluded: null };
  assert.equal(trueCost(shown, S, [pricier]).parts[0].label, 'Loyer');
  const cheaper = { source: 'immovlan', price: 770, monthlyCharges: 40, chargesText: null, heatingIncluded: true };
  const cost = trueCost(shown, S, [cheaper]);
  assert.deepEqual(cost.parts.slice(0, 2).map((p) => [p.label, p.amount]), [['Loyer (annonce la moins chère)', 770], ['Charges', 40]]);
  assert.ok(!cost.parts.some((p) => p.label.startsWith('Chauffage')), 'the cheaper ad says heating is in its charges');
  assert.ok(!cost.parts.some((p) => p.label === 'Eau'), 'what the cheaper ad leaves unsaid comes from the flat');
});

test('charges read from an ad’s text never beat a real figure', () => {
  // Rue Vilain XIIII: 220 € on Immoweb, "Charges : 40 €/mois … Consommations : 180 €/mois" in the Immovlan text.
  const shown = flat({ price: 750, monthlyCharges: 220 });
  const textOnly = { source: 'immovlan', price: 750, monthlyCharges: null, chargesText: 'Charges : 40 €/mois. Consommations : 180 €/mois' };
  assert.equal(trueCost(shown, S, [textOnly]).parts[0].basis, undefined);
});

test('a 0 € charges field the ad text contradicts counts as not given', () => {
  const text = 'Loyer : 995€ + 30€ pour les communs et + provision de 150€/ mois (pour le chauffage et l’eau)';
  assert.deepEqual(trueCost(flat({ monthlyCharges: 0, chargesText: text }), S).parts[1], { label: 'Charges (lues dans le texte)', amount: 180, estimated: false });
  assert.equal(trueCost(flat({ monthlyCharges: 0, chargesText: 'Pas de charges' }), S).parts[1].amount, 0);
});
