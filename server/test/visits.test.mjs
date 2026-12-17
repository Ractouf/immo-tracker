import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyVisitPatch, notePoints, startChecklist } from '../src/listings/visits.ts';

const NOW = '2026-12-17T10:00:00.000Z';

test('reads the open points of a note, keeping commas inside parentheses', () => {
  assert.deepEqual(
    notePoints('[Claude] Studio, 825 €. À vérifier : charges, étage (2e dans le texte, 4e dans la fiche), machine à laver et bruit. Flou : PEB.'),
    ['charges', 'étage (2e dans le texte, 4e dans la fiche)', 'machine à laver', 'bruit', 'PEB'],
  );
  assert.deepEqual(notePoints(null), []);
  assert.deepEqual(notePoints('Rien à signaler'), []);
});

test('a checklist has the standard points, plus the note points that add something', () => {
  const labels = startChecklist({ ownerNote: '[Claude] À vérifier : machine à laver, rez-de-chaussée (côté rue = Non), encore libre (annoncé depuis 2025).' }).map((i) => i.label);
  assert.equal(labels.filter((l) => l.includes('machine à laver')).length, 1);
  assert.ok(labels.includes('À vérifier : rez-de-chaussée (côté rue = Non)'));
  assert.ok(labels.includes('À vérifier : encore libre (annoncé depuis 2025)'));
  assert.ok(labels.includes('Garantie locative : montant et forme (compte bloqué, banque)'));
});

test('a first change starts the visit, and stage changes are dated', () => {
  const started = applyVisitPatch(undefined, {}, { ownerNote: null }, NOW);
  assert.equal(started.stage, 'a_contacter');
  assert.ok(started.checklist.length >= 10);
  assert.deepEqual(started.history, [{ stage: 'a_contacter', date: NOW }]);

  const booked = applyVisitPatch(started, { stage: 'visite_prevue', at: '2026-12-21T18:30' }, { ownerNote: null }, '2026-12-18T09:00:00.000Z');
  assert.equal(booked.at, '2026-12-21T18:30');
  assert.deepEqual(booked.history.map((h) => h.stage), ['a_contacter', 'visite_prevue']);
  assert.equal(applyVisitPatch(booked, { stage: 'visite_prevue' }, { ownerNote: null }, NOW).history.length, 2);
});

test('bad values are dropped, and null clears the visit', () => {
  const visit = applyVisitPatch(undefined, { stage: 'nope', at: 'demain', notes: '  ', checklist: [{ label: ' Cave ', done: true, note: ' sèche ' }, { label: '' }, 3] }, { ownerNote: null }, NOW);
  assert.equal(visit.stage, 'a_contacter');
  assert.equal(visit.at, null);
  assert.equal(visit.notes, null);
  assert.deepEqual(visit.checklist, [{ label: 'Cave', done: true, note: 'sèche' }]);
  assert.equal(applyVisitPatch(visit, null, { ownerNote: null }, NOW), null);
});
