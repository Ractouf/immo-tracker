import assert from 'node:assert/strict';
import { test } from 'node:test';
import { immowebFacts } from '../src/sources/immoweb-facts.ts';

test('labels known facts in French, spells out unknown ones, and skips noise', () => {
  const rows = immowebFacts({
    property: {
      type: 'APARTMENT', description: 'long', netHabitableSurface: 50, monthlyCosts: 95, hasLift: true, hasAttic: false,
      location: { latitude: 50.8, floor: 5, street: 'Boulevard de Waterloo' },
      propertyCertificates: { hasSeparateGasMeter: true, oilTankCertificateStatus: 'NOT_SPECIFIED' },
      hasWineCellar: true,
    },
    transaction: { type: 'FOR_RENT', rental: { monthlyRentalCosts: 95 }, certificates: { epcScore: 'B', epcUrl: 'https://x' } },
    publication: { creationDate: '2026-12-08T23:13:57.872Z' },
  });
  assert.deepEqual(rows, [
    { label: 'Surface habitable (m²)', value: '50' },
    { label: 'Charges (€/mois)', value: '95' },
    { label: 'Ascenseur', value: 'Oui' },
    { label: 'Étage', value: '5' },
    { label: 'Rue', value: 'Boulevard de Waterloo' },
    { label: 'Compteur de gaz individuel', value: 'Oui' },
    { label: 'Wine cellar', value: 'Oui' },
    { label: 'PEB', value: 'B' },
    { label: 'Publiée le', value: '2026-12-08' },
  ]);
});
