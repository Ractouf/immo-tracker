import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readChargesCover } from '../src/listings/charges.ts';

// Wording taken from real ads. Expected: water, heating, electricity, internet (+ included, - on top, ? not said).
const CASES = [
  ['Les charges comprennent eau, chauffage, électricité, internet, assurance incendie', '++++'],
  ['Le loyer est de 950€ avec toutes les charges qui sont incluses (chauffage, eau, gaz, électricité et buanderie commune)', '+++?'],
  ['Les charges sont de 250EUR par mois pour la TV, internet, forfait chauffage, électricité et eau froide et chaude ainsi que le nettoyage', '++++'],
  ['Loyer : 900 €/mois + 125 € de provisions de charges (eau et gaz)', '++??'],
  ['Loyer: 865€ + 30 € de charges (forfait élecricité des communs + nettoyage)', '????'],
  ['Charges communes de 40 euros comprenant l\'électricité des communs et l\'entretien de la chaudière. Tous les compteurs sont individuels', '---?'],
  ['Charges communes de 35€ qui comprennent l\'entretien et l\'électricité des communs ainsi que l\'entretien de la chaudière', '????'],
  ['Compteurs individuels pour l\'électricité, gaz et eau', '---?'],
  ['Compteurs gaz/électricité : individuels', '?--?'],
  ['Tous les compteurs d’énergies (électrique, gaz, eau) sont individuels', '---?'],
  ['Charges : 75 € / mois (provision pour l\'eau et forfait pour l\'entretien des communs)\n- Charges individuelles : Gaz, électricité, internet et TV à la charge du locataire', '+---'],
  ['Charges : Un montant forfaitaire de 80€ par mois pour les charges communes. (L\'eau, le gaz et l\'électricité sont individuelles et à la charge du locataire)', '---?'],
  ['Charges: 160€ comprenant le chauffage et les charges communes. Les compteurs pour l\'eau et l\'électricité sont individuels', '-+-?'],
  ['100€ de charges communes qui comprennent tout sauf électricité (environ 20€/mois)', '++-?'],
  ['L\'appartement est loué toutes charges comprises, eau, électricité, chauffage et charge commune d\'entretien, seul l\'internet et télédistribution est à la charge du locataire', '+++-'],
  ['1 000 € de loyer + 30 € de charges, soit 1 030 € par mois, hors consommations d’eau et d’électricité', '-?-?'],
  ['Provision mensuelle pour charges : 90 €, comprenant la consommation de gaz\n- Consommations d’eau et d’électricité : à charge du Preneur', '-+-?'],
  ['Charges communes 50 euros/mois chauffage individuel au gaz LIBRE', '?-??'],
  ['Pas de charges communes. Charges privatives. Forfait Charges = 150 euros/mois (comprend gaz, électricité, eau, wi-fi)', '++++'],
  ['Les charges incluent : - Parties communes : eau, électricité, nettoyage', '????'],
  ['Provision de charges : 100€/mois (communs, assurance, entretien de la chaudière individuelle et frais de gérance)', '????'],
  ['Provision mensuelle pour charges : 40,00 €, comprenant l’électricité des parties communes et une provision pour la consommation d’eau privative', '+???'],
  ['Loyer charges comprises : 930 € Charges : 80 € (entretien du jardin, nettoyage des communs)', '????'],
  ['Cuisine équipée, taques électriques, chauffage central au gaz, salle d’eau', '????'],
  ['Immeuble équipé de 3 ascenseurs dont 1 monte-charges, eau de ville', '????'],
  ['Charges of 175 € include ALL charges such as Wifi, insurance, use of the washing machine and a provision on private costs of electricity, heating and water', '++++'],
  ['Utilities advance: €60/month (Covers water, gas, and electricity)', '+++?'],
  ['pas de charges, compteurs individuels pour eau, chauffage et électricité', '---?'],
  ['990 euros TOUT COMPRIS (charges+eau chaude et froide +chauffage)', '++??'],
  ['The apartment includes a well-equipped kitchen with an oven and central heating, a calm living room', '????'],
  ['L’appartement comprend trois chambres et deux salles d’eau', '????'],
  ['Charges : 50 €/mois, comprenant notamment l’électricité et l’entretien des espaces communs', '????'],
  ['Chauffage, électricité et eau individuels', '---?'],
  ['Grande cave individuelle, chauffage central au gaz', '????'],
  ['Charges communes : Assurance incendie, électricité et\nnettoyage des communs, adoucisseur d\'eau', '????'],
  ['Note : Les charges relatives à l\'eau, électricité, chauffage, internet, assurance, etc. sont à charge du locataire', '----'],
  ['High-speed Wi-Fi is included, so you’re always connected', '???+'],
  ['Tout compris : chauffage, eau, électricité, Wi-Fi fibre et TV dans chaque logement', '++++'],
  ['La provision mensuelle s\'élève à 150 €. Elle couvre les consommations privatives de chauffage et d\'eau chaude ainsi que l\'entretien', '?+??'],
  ['Additional charges depend on personal occupancy between 180 € (incl. water, electricity, heating, common charges)', '+++?'],
  ['Provisions charges (eau, électricité, chauffage) : 100euros +30 communs', '+++?'],
];

const mark = (v) => (v === null ? '?' : v ? '+' : '-');

for (const [text, expected] of CASES) {
  test(text.slice(0, 90), () => {
    const c = readChargesCover(text);
    assert.equal([c.waterIncluded, c.heatingIncluded, c.electricityIncluded, c.internetIncluded].map(mark).join(''), expected);
  });
}

test('quotes the ad, and survives a missing description', () => {
  assert.equal(readChargesCover('Bel appartement. Charges : 50 € (eau). Libre.').chargesText, 'Charges : 50 € (eau)');
  assert.equal(readChargesCover(undefined).chargesText, null);
  assert.equal(readChargesCover(null).waterIncluded, null);
});

test('reads the charges amount from the text', async () => {
  const { chargesFromText } = await import('../src/listings/true-cost.ts');
  const cases = [
    ['Charges of 175 € include ALL charges such as Wifi', { amount: 175, inRent: false }],
    ['Charges : 75 € / mois (provision pour l\'eau)', { amount: 75, inRent: false }],
    ['Loyer : 900 €/mois + 125 € de provisions de charges (eau et gaz)', { amount: 125, inRent: false }],
    ['La provision de charges de 140€/mois couvre : le chauffage', { amount: 140, inRent: false }],
    ['Charges communes : 87,50 €/mois', { amount: 87.5, inRent: false }],
    ['Loyer : 790 €/mois + 200 €/mois de charges comprenant les communs', { amount: 200, inRent: false }],
    ['Loyer charges comprises : 930 € Loyer hors charges : 850 € Charges : 80 €', { amount: 80, inRent: true }],
    ['Loyer : 775 € charges comprises, dont 70 € de provisions (eau)', { amount: 70, inRent: true }],
    ['990 euros TOUT COMPRIS (charges+eau chaude et froide +chauffage)', { amount: 0, inRent: true }],
    ['Provision de 175 €/mois par chambre, comprenant : le Wi-Fi', null],
    ['Charges : 40 €/mois comprenant un forfait pour les communs · Consommations : 180 €/mois forfaitaires comprenant le chauffage', { amount: 220, inRent: false }],
    ["Loyer mensuel : 750 € Provision pour l'eau : 50 €/mois + 10 €/mois pour les communs Total : 800 €/mois", { amount: 60, inRent: false }],
    ["Charges : provision de 190€ (consommation privée d'eau, d'électricité)", { amount: 190, inRent: false }],
    ['Le loyer de 800€/mois comprend les charges ainsi que les consommations d’eau, de gaz et d’électricité', { amount: 0, inRent: true }],
    ["PROVISION mensuelle pour la consommation d'eau = 20€/mois · Charges privatives : électricité et gaz", { amount: 20, inRent: false }],
    ['Loyer : 995€ + 30€ pour les communs et + provision de 150€/ mois (pour le chauffage et l’eau)', { amount: 180, inRent: false }],
    ["Des charges de 15€ pour l'entretien annuel de la chaudière, 30€ pour le nettoyage des commun et 20€ pour les provisions d'eau · Loyer total", { amount: 65, inRent: false }],
    ['Charges : 50 € pour les communs, 900 € pour le loyer', { amount: 50, inRent: false }],
    ['Charges : 60 € pour les communs et l’eau. Garantie : 1800 €', { amount: 60, inRent: false }],
    ['Faibles provisions', null],
    [null, null],
  ];
  for (const [text, expected] of cases) assert.deepEqual(chargesFromText(text), expected, String(text));
});
