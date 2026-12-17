import assert from 'node:assert/strict';
import { test } from 'node:test';
import { box, compareListings, sameAgency, summarizeConflicts, textSimilarity } from '../src/listings/merge-match.ts';

// Cases from real ads (Brussels rentals, December 2026).
const flat = (over) => ({
  source: 'immoweb', transaction: 'for-rent', postalCode: '1000', price: 700, bedroomCount: 0, netHabitableSurface: 20,
  floor: 5, peb: 'C', street: 'Rue des Commerçants', houseNumber: '55', latitude: 50.8573, longitude: 4.3479, agencyName: 'TREVI Bruxelles - Bruxelles',
  ...over,
});

test('two studios in one building, same agency and price, are different flats', () => {
  const fifth = flat({});
  const first = flat({ source: 'immovlan', floor: 1, netHabitableSurface: 26, houseNumber: '55 1E6' });
  const result = compareListings(fifth, first);
  assert.equal(result.verdict, 'different');
  assert.ok(result.conflicts.some((c) => c.startsWith('Étages différents')));
});

test('the same flat on both sites is merged without asking', () => {
  const web = flat({ street: 'Avenue de Tervueren', houseNumber: '103', postalCode: '1040', price: 890, netHabitableSurface: 41, floor: 3, bedroomCount: 1 });
  const vlan = { ...web, source: 'immovlan', houseNumber: '103 A3.1', bedroomCount: null };
  assert.equal(compareListings(web, vlan).verdict, 'same');
});

test('without the floor on both sides or the same text, it is only a suggestion', () => {
  const web = flat({ floor: null });
  const vlan = flat({ source: 'immovlan', floor: null });
  assert.equal(compareListings(web, vlan).verdict, 'likely');
  assert.equal(compareListings(web, vlan, 0.8).verdict, 'same');
});

test('the same site twice is never merged without asking', () => {
  assert.equal(compareListings(flat({}), flat({})).verdict, 'likely');
});

test('different boxes in the same building are different flats', () => {
  const a = flat({ source: 'immovlan', houseNumber: '19 503', street: 'Quai au Foin', netHabitableSurface: 39 });
  const b = flat({ source: 'immovlan', houseNumber: '19 504', street: 'Quai au Foin', netHabitableSurface: 38 });
  assert.equal(compareListings(a, b).verdict, 'different');
});

test('a postal code that differs along a commune border does not matter at the same address', () => {
  const a = flat({ street: 'Avenue du Maelbeek', houseNumber: '7', postalCode: '1000' });
  const b = flat({ street: 'Avenue du Maelbeek', houseNumber: '7', postalCode: '1040', source: 'immovlan' });
  assert.notEqual(compareListings(a, b).verdict, 'different');
});

test('without a place, look-alike ads are not suggested', () => {
  const a = flat({ street: null, houseNumber: null, latitude: null, longitude: null });
  const b = flat({ source: 'immovlan', street: "Rue de l'Enseignement", houseNumber: '41' });
  assert.equal(compareListings(a, b).verdict, 'different');
});

test('the same street with nothing about the flat itself is not suggested', () => {
  const a = flat({ floor: null, netHabitableSurface: null, bedroomCount: null, agencyName: 'HOUSINGANYWHERE', houseNumber: null, street: 'Rue Saint-Michel' });
  const b = { ...a, source: 'immovlan', price: 710 };
  assert.equal(compareListings(a, b, 0.4).verdict, 'different');
});

test('boxes, agencies and text', () => {
  assert.equal(box('19 503'), '503');
  assert.equal(box('6 bte 19'), '19');
  assert.equal(box('107 107'), null);
  assert.equal(box('6'), null);
  assert.equal(box('760-764'), null);
  assert.equal(box('760-764 3D'), '3D');
  assert.equal(sameAgency('CENTURY 21 Souverain', 'Century 21 - Souverain'), true);
  assert.equal(sameAgency('PRIVATE', 'PRIVATE'), false);
  assert.equal(sameAgency('TREVI Gestea', 'Engel Real Estate'), false);
  const text = 'Beau studio lumineux au cinquième étage avec cuisine équipée, salle de douche et cave, libre de suite';
  assert.ok(textSimilarity(text, text + ' Contact : 02 123 45 67') > 0.6);
  assert.equal(textSimilarity(text, null), null);
});

test('a mixed-up group lists each kind of difference once', () => {
  const pairs = [[{ floor: 5, m2: 20 }, { floor: 1, m2: 26 }], [{ floor: 5, m2: 20 }, { floor: 3, m2: 25 }], [{ floor: 1, m2: 26 }, { floor: 3, m2: 25 }]];
  const conflicts = pairs.flatMap(([x, y]) =>
    compareListings(flat({ floor: x.floor, netHabitableSurface: x.m2 }), flat({ floor: y.floor, netHabitableSurface: y.m2 })).conflicts,
  );
  assert.deepEqual(summarizeConflicts(conflicts), ['Étages différents (1, 3 et 5)', 'Surfaces différentes (20, 25 et 26 m²)']);
});

test('a merged group keeps the strongest choice', async () => {
  const { strongestChoice } = await import('../src/listings/merge-match.ts');
  const none = () => false;
  // The Chaussée de Wavre case: two copies in Non, the newest said Oui.
  const pick = strongestChoice([{ id: 'a', status: 'non', removedAt: '2026-12-17' }, { id: 'b', status: 'non', removedAt: null }, { id: 'c', status: 'oui', removedAt: null }], none);
  assert.equal(pick.id, 'c');
  assert.equal(strongestChoice([{ id: 'a', status: 'peutetre', removedAt: null }, { id: 'b', status: 'non', removedAt: null }], none).id, 'a');
  const visit = strongestChoice([{ id: 'a', status: 'oui', removedAt: null }, { id: 'b', status: 'peutetre', removedAt: null }], (l) => l.id === 'b');
  assert.equal(visit.id, 'b', 'an open visit wins');
});
