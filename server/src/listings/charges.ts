import type { ChargesCover } from './listing.model';

type Utility = 'water' | 'heating' | 'electricity' | 'internet';
type Mode = 'included' | 'separate' | null;

const MAX_TEXT = 400;
/** A utility further than this from the last charge word or utility isn't part of that list. */
const MAX_GAP = 90;

// Sites have no field for this, so it is read from the description. Words are matched without accents, in lower case.
const COMMON = String.raw`(?:des |dans les |pour les |de la |les )(?:(?:parties?|espaces?|zones?) )?commun\w*`;
/** Wording that mentions a utility without being about yours: the building's lights, boiler upkeep, kitchen gear. */
const NOISE = [
  new RegExp(String.raw`\b(?:nettoyage|entretien|eclairage)s?,? (?:et |& )?(?:de )?(?:l ?['’] ?)?ele\w*cite ${COMMON}`, 'g'),
  new RegExp(String.raw`\bele\w*cite,? (?:et |& )?(?:de )?(?:l ?['’] ?)?(?:(?:nettoyage|entretien|eclairage) )?${COMMON}`, 'g'),
  new RegExp(String.raw`\b(?:eau|chauffage) ${COMMON}`, 'g'),
  /\bentretien (?:annuel )?(?:de |du )?(?:la |l['’])?(?:chaudiere|chauffage)(?: individuelle?)?(?: (?:au |a )?gaz)?/g,
  /\b(?:taques?|plaques?|cuisiniere|cuisine|four|volets?|velos?|voitures?|bornes?)(?: \w+)? (?:electriques?|(?:au |a )?gaz)\b/g,
  /\bchauffe-eau\b|\badoucisseur d['’]eau\b|\b(?:salle|point|piece|plan|arrivee)s? d['’]eau\b|\bcharges de chauffage\b/g,
  // Hot water alone usually comes with the heating: it says nothing about the water bill.
  /\beau chaude(?! ?(?:et|\/|,|&|-)? ?(?:(?:de )?l['’])?(?:eau )?froide)/g,
];

const TOKENS = new RegExp(
  [
    // Says nothing about what is covered.
    String.raw`(?<neutral>hors charges|(?:pas|aucune?s?|sans) (?:de |des )?(?:frais de )?charges?(?: communes?)?|charges? non comprises?|charges? (?:ne sont |n['’]est )?pas comprises?|compteurs? de passage|(?<!charges |frais )\b(?:parties )?communs? ?[:(]|parties communes ?[:(])`,
    String.raw`(?<separateBefore>\bhors\b|\bsauf\b|\bexcept\b|\bexcluding\b|\bhormis\b|compteurs?|\bmeters?\b|charges? (?:privatives?|individuelles?|personnelles?)|ne compren\w+ pas|non compris\w*|not includ\w+|niet inbegrepen)`,
    String.raw`(?<separateAfter>(?:sont |est |: ?)?(?:a (?:la |votre )?charge (?:du|de la|de l['’]|des|exclusive) ?\w+|individuel\w*|separee?s?\b|en sus\b|en supplement|payable|upon invoic\w+|on invoice))`,
    String.raw`(?<includedAfter>(?:is |are |sont |est )?(?:compris\w*|inclus\w*|included|inbegrepen)\b(?! ?:))`,
    String.raw`(?<includedBefore>(?<!monte[- ])\bcharges\b|\bcharge (?:commune|forfaitaire|mensuelle)s?|\bprovisions?\b|\bforfait\w*|\bcompren\w+|\bcouvr\w+|\bcovers?\b|\bincluding\b|\bincludes?\b|\binclus ?:|\bcompris ?:|\bincl\b|\by compris\b|\badvance\b|\bavances?\b|\bkosten\b)`,
    String.raw`(?<boundary>\bseule?s?\b|\bmais\b|\bonly\b)`,
    String.raw`(?<water>\beaux?\b|\bwater\b)`,
    String.raw`(?<heating>\bchauffage\b|\bchaudiere\b|\bgaz\b|\bheating\b|\bgas\b|\bverwarming\b)`,
    String.raw`(?<electricity>\bele\w*cites?\b|\belectri(?:que|city)\b|\belektriciteit\b)`,
    String.raw`(?<internet>\binternet\b|\bwi-?fi\b)`,
  ].join('|'),
  'g',
);
/** The sentence is about what you pay, so "comprend…" / "includes…" lists costs and not rooms or equipment. */
const ABOUT_COSTS = /(?<!monte[- ])\bcharges?\b|\bprovisions?\b|\bforfait|\bfrais\b|\bloyer\b|\brent\b|\butilit|\bfees?\b|\bprix\b|\bprice\b|\btout compris\b|\bcouvr|\bconsommations? privatives?/;
/** Worth quoting under the answer. */
const QUOTABLE = /(?<!monte[- ])\bcharges\b|\bcharge (?:commune|forfaitaire|mensuelle|du|de la)|\bprovisions?\b|\bforfait|\bcompteurs?\b|\butilit|\bmonthly costs\b|\btout compris\b|\bconsommations? privatives?/;
const MAX_QUOTE = 180;
const UTILITIES: Utility[] = ['water', 'heating', 'electricity', 'internet'];

const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** One sentence or bullet each; a line ending with ":" keeps the bullets that follow it. */
function sentences(description: string): string[] {
  return description
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/:\s*\n\s*[-*•]?/g, ': ')
    // Hard-wrapped text: a line starting in lower case continues the one before.
    .replace(/\n\s*(?=[a-zà-ÿ])/g, ' ')
    .replace(/\b(etc|incl)\.+/gi, '$1')
    .split(/\n|[;•]|(?<!\d)[.!?](?=\s|$)|(?<=\d)\.(?=\s+[A-ZÀ-Ý])/)
    .map((s) => s.replace(/\s+/g, ' ').replace(/^[\s\-*–]+/, '').trim())
    .filter(Boolean);
}

/** Long run-on sentences are cut to the part about charges. */
function quoteOf(sentence: string): string {
  if (sentence.length <= MAX_QUOTE) return sentence;
  const at = Math.max(0, plain(sentence).search(QUOTABLE));
  const start = at > 40 ? sentence.indexOf(' ', at - 40) + 1 : 0;
  return `${start ? '…' : ''}${sentence.slice(start, start + MAX_QUOTE)}${sentence.length > start + MAX_QUOTE ? '…' : ''}`;
}

export function readChargesCover(description: unknown): ChargesCover {
  const found: Record<Utility, Set<Mode>> = { water: new Set(), heating: new Set(), electricity: new Set(), internet: new Set() };
  const quotes = new Set<string>();

  for (const sentence of sentences(typeof description === 'string' ? description : '')) {
    const text = NOISE.reduce((t, noise) => t.replace(noise, ' '), plain(sentence));
    let mode: Mode = null;
    let last = 0;
    let allBut = false;
    const aboutCosts = ABOUT_COSTS.test(text);
    let relevant = QUOTABLE.test(text);
    // The utilities listed since the last charge word: what follows can still change their meaning ("eau et gaz : individuels").
    let group: { utility: Utility; mode: Mode }[] = [];
    const close = () => {
      for (const item of group) {
        if (!item.mode) continue;
        found[item.utility].add(item.mode);
        relevant = true;
      }
      group = [];
    };

    for (const match of text.matchAll(TOKENS)) {
      const groups = match.groups!;
      const utility = UTILITIES.find((u) => groups[u] !== undefined);
      if (utility) {
        // "chaudière" and "électrique" only count next to a meter or "individuel": alone they describe the equipment.
        const equipment = /^(chaudiere|electrique)$/.test(match[0]);
        const near = match.index - last <= MAX_GAP;
        group.push({ utility, mode: near && !(equipment && mode !== 'separate') ? mode : null });
        if (near) last = match.index + match[0].length;
        continue;
      }
      if (groups.separateAfter !== undefined || groups.includedAfter !== undefined) {
        const after: Mode = groups.separateAfter !== undefined ? 'separate' : 'included';
        // "sont individuels", ": à charge du…" speaks of the whole list; a bare "individuel" of the word before it.
        const whole = after === 'included' ? !group.some((i) => i.mode) : /^(sont|est|:|a |payable|upon|on )|els$|elles$/.test(match[0]);
        const near = group.length > 0 && match.index - last <= MAX_GAP;
        if (near) for (const item of whole ? group : group.slice(-1)) if (after === 'separate' || item.mode === null) item.mode = after;
        // "toutes charges comprises, eau, …" and "chauffage individuel au gaz" go on; "cave individuelle" starts nothing.
        if (after === 'included' ? aboutCosts : near && match[0].includes('individuel')) {
          mode = after;
          last = match.index + match[0].length;
        }
        continue;
      }
      if (groups.separateBefore !== undefined && /^(sauf|except|hormis)$/.test(match[0]) && /\b(tout|toutes|all|everything)\b/.test(text.slice(0, match.index))) allBut = true;
      if (groups.includedBefore !== undefined && !aboutCosts) continue;
      close();
      mode = groups.includedBefore !== undefined ? 'included' : groups.separateBefore !== undefined ? 'separate' : null;
      last = match.index + match[0].length;
    }
    // "Tous les compteurs sont individuels", with none named.
    if (!group.length && /tous (?:les|ses) compteurs (?:sont )?(?:individuel|separe|privatif)/.test(text)) {
      for (const utility of ['water', 'heating', 'electricity'] as const) found[utility].add('separate');
    }
    close();
    // "Tout compris sauf l'électricité".
    if (allBut) for (const utility of ['water', 'heating', 'electricity'] as const) if (!found[utility].has('separate')) found[utility].add('included');
    if (relevant) quotes.add(quoteOf(sentence));
  }

  // A provision for water next to "compteurs individuels" is still paid through the charges: included wins.
  const answer = (utility: Utility) => (found[utility].has('included') ? true : found[utility].has('separate') ? false : null);
  const quote = [...quotes].join(' · ');
  return {
    waterIncluded: answer('water'),
    heatingIncluded: answer('heating'),
    electricityIncluded: answer('electricity'),
    internetIncluded: answer('internet'),
    chargesText: quote ? (quote.length > MAX_TEXT ? `${quote.slice(0, MAX_TEXT)}…` : quote) : null,
  };
}

