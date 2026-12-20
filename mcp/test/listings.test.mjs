import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detail, nextAppointment, openVisits, summarize, withReason } from '../src/listings.ts';

const ad = (over = {}) => ({
  id: 'immoweb-1', source: 'immoweb', title: 'Studio', transaction: 'for-rent', price: 850, priceHistory: [{ date: '2026-12-01', price: 900 }, { date: '2026-12-10', price: 850 }],
  firstSeenAt: '2026-12-01T08:00:00Z', removedAt: null, status: 'peutetre', ownerNote: null, url: 'u', ...over,
});
const visit = (stage, ...at) => ({ stage, checklist: [{ label: 'Bruit', done: true }], appointments: at.map((a, i) => ({ id: `${i}`, at: a, notes: null })), history: [{ stage, date: '2026-12-18T10:00:00Z' }] });
const now = new Date(2026, 11, 20, 14, 0);

test("a reason replaces Claude's last one and keeps the owner's note", () => {
  assert.equal(withReason('Appeler lundi\n[Claude] ancien', 'nouveau'), 'Appeler lundi\n[Claude] nouveau');
  assert.equal(withReason(null, '[Claude] déjà préfixé'), '[Claude] déjà préfixé');
  assert.equal(withReason('', 'sur\ndeux lignes'), '[Claude] sur deux lignes');
});

test('rent + charges leaves the estimates out, and says when charges are a guess', () => {
  const part = (label, amount, estimated) => ({ label, amount, estimated });
  const stated = summarize(ad({ trueCost: { total: 1050, estimated: 120, parts: [part('Loyer', 850, false), part('Charges (lues dans le texte)', 80, false), part('Eau', 120, true)] } }));
  assert.deepEqual([stated.rentPlusCharges, stated.trueCost, stated.chargesUnknown], [930, 1050, undefined]);
  const unknown = summarize(ad({ trueCost: { total: 900, estimated: 50, parts: [part('Loyer', 850, false), part('Charges (non indiquées)', 50, true)] } }));
  assert.deepEqual([unknown.rentPlusCharges, unknown.chargesUnknown], [850, true]);
});

test('other prices come from ads still online', () => {
  const s = summarize(ad({ groupHistory: [ad({ id: 'a', price: 820 }), ad({ id: 'b', price: 700, removedAt: '2026-12-02' })] }));
  assert.equal(s.otherPrices, '820');
  assert.equal(s.firstPrice, 900);
});

test('the next appointment is the soonest to come; a date alone lasts all day', () => {
  assert.equal(nextAppointment(ad({ visit: visit('contacte', '2026-12-20T09:00', '2026-12-22T18:30', '2026-12-21T10:00') }), now), '2026-12-21T10:00');
  assert.equal(nextAppointment(ad({ visit: visit('contacte', '2026-12-20') }), now), '2026-12-20');
  assert.equal(nextAppointment(ad({ visit: visit('contacte', '2026-12-19', null) }), now), undefined);
});

test('open visits only, the soonest first', () => {
  const ids = openVisits([ad({ id: 'none' }), ad({ id: 'undated', visit: visit('a_contacter') }), ad({ id: 'over', visit: visit('refuse') }), ad({ id: 'soon', visit: visit('dossier', '2026-12-21T10:00') })], now).map((l) => l.id);
  assert.deepEqual(ids, ['soon', 'undated']);
});

test('an ad without text is told apart from one not read yet', () => {
  assert.match(detail(ad({ description: null })).description, /^No text/);
  assert.match(detail(ad()).description, /^Not read yet/);
});

test('a description at the limit is flagged as cut', () => {
  assert.equal(detail(ad({ description: 'x'.repeat(2000) })).descriptionCut, true);
  assert.equal(detail(ad({ description: 'court' })).descriptionCut, undefined);
});
