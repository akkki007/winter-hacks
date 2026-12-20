/**
 * Searching a recipe the way a family talks about it: in English, in
 * romanised Hindi, or in the Devanagari of her own quotes.
 *
 * The steps are in English but her quotes are in Hindi, so "paani" or
 * "water" should both find "पानी". Each typed word becomes a group of
 * alternatives, and an item matches when every group is found somewhere in it.
 */

/** Spellings people type, and the Devanagari the transcript will contain. */
const KITCHEN: ReadonlyArray<readonly [readonly string[], readonly string[]]> = [
  [["salt", "namak"], ["नमक"]],
  [["water", "pani", "paani"], ["पानी"]],
  [["oil", "tel"], ["तेल"]],
  [["ghee"], ["घी"]],
  [["yogurt", "yoghurt", "curd", "dahi"], ["दही"]],
  [["mutton", "meat", "gosht", "gosh"], ["गोश्त", "गोश", "मटन"]],
  [["chicken", "murgh", "murg"], ["चिकन", "मुर्ग"]],
  [["rice", "chawal", "chaawal"], ["चावल"]],
  [["basmati"], ["बासमती"]],
  [["turmeric", "haldi"], ["हल्दी"]],
  [["chilli", "chili", "mirch", "mirchi"], ["मिर्च"]],
  [["cumin", "jeera", "zeera"], ["जीरा"]],
  [["coriander", "dhania", "dhaniya"], ["धनिया"]],
  [["ginger", "adrak"], ["अदरक"]],
  [["garlic", "lehsun", "lahsun"], ["लहसुन"]],
  [["onion", "pyaz", "pyaaz"], ["प्याज"]],
  [["tomato", "tamatar"], ["टमाटर"]],
  [["sugar", "cheeni", "chini", "shakkar"], ["चीनी", "शक्कर"]],
  [["flour", "atta", "aata"], ["आटा"]],
  [["milk", "doodh", "dudh"], ["दूध"]],
  [["butter", "makhan", "makkhan"], ["मक्खन"]],
  [["masala", "spice", "spices"], ["मसाला"]],
  [["ratanjot"], ["रतनजोत"]],
  [["potato", "aloo", "alu"], ["आलू"]],
  [["lentils", "dal", "daal"], ["दाल"]],
  [["cardamom", "elaichi", "ilaichi"], ["इलायची"]],
  [["cinnamon", "dalchini"], ["दालचीनी"]],
  [["mustard", "sarson", "rai"], ["सरसों", "राई"]],
  [["fennel", "saunf"], ["सौंफ"]],
  [["asafoetida", "hing", "heeng"], ["हींग"]],
  [["red", "laal", "lal"], ["लाल"]],
  [["golden", "sunehra"], ["सुनहरा"]],
  [["fry", "roast", "bhuna", "bhun", "bhuno"], ["भुना", "भून", "भुन"]],
  [["cook", "pakao", "pakana"], ["पका"]],
  [["little", "thoda"], ["थोड़ा", "थोडा"]],
  [["plenty", "khoob", "khub"], ["खूब"]],
  [["until", "jab"], ["जब"]],
  [["taste", "swaad", "swad"], ["स्वाद"]],
];

const NUKTA = /\u093C/g;
const DEVANAGARI = /[\u0900-\u097F]/;

/** Fold case, and treat ज़ and ज as the same letter: transcripts disagree on the dot. */
export function fold(text: string): string {
  return text.normalize("NFC").replace(NUKTA, "").toLowerCase();
}

export type Query = {
  /** One group per typed word; each holds that word and its kitchen aliases. */
  groups: string[][];
};

export function parseQuery(raw: string): Query {
  const words = fold(raw).split(/\s+/).filter(Boolean);
  const groups = words.map((word) => {
    const found = new Set<string>([word]);
    for (const [spellings, devanagari] of KITCHEN) {
      // A partial word only expands once it is long enough to mean something:
      // "pan" must not find every step with water in it.
      const hit = spellings.some(
        (spelling) => spelling === word || (word.length >= 4 && spelling.startsWith(word)),
      );
      if (hit) {
        for (const spelling of spellings) found.add(spelling);
        for (const form of devanagari) found.add(fold(form));
      }
    }
    return [...found];
  });
  return { groups };
}

export function isEmpty(query: Query): boolean {
  return query.groups.length === 0;
}

/** True when every typed word, or one of its aliases, appears in these texts. */
export function matches(texts: ReadonlyArray<string | null | undefined>, query: Query): boolean {
  if (isEmpty(query)) return false;
  const haystack = fold(texts.filter(Boolean).join("\n"));
  return query.groups.every((group) => group.some((needle) => haystack.includes(needle)));
}

/** True when this one text holds any of the query's words. */
export function touches(text: string | null | undefined, query: Query): boolean {
  if (!text || isEmpty(query)) return false;
  const haystack = fold(text);
  return query.groups.some((group) => group.some((needle) => haystack.includes(needle)));
}

function escape(char: string): string {
  return char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** A needle as a pattern that also accepts a nukta after any Devanagari letter. */
function pattern(needle: string): string {
  return [...needle]
    .map((char) => (DEVANAGARI.test(char) ? `${escape(char)}\u093C?` : escape(char)))
    .join("");
}

/**
 * A long text cut to start shortly before its first match, at a word
 * boundary, so a one-line result still shows what was found.
 */
export function excerpt(text: string, query: Query, lead = 28): string {
  const source = text.normalize("NFC");
  let at = 0;
  for (const piece of splitMarks(source, query)) {
    if (piece.hit) break;
    at += piece.text.length;
  }
  if (at >= source.length || at <= lead + 8) return source;
  const space = source.indexOf(" ", at - lead);
  const start = space === -1 || space >= at ? at : space + 1;
  return `…${source.slice(start)}`;
}

export type Piece = { text: string; hit: boolean };

/** Split text into runs, marking the runs that match the query. */
export function splitMarks(text: string, query: Query): Piece[] {
  const source = text.normalize("NFC");
  if (isEmpty(query) || !source) return [{ text: source, hit: false }];

  const needles = [...new Set(query.groups.flat())].sort((a, b) => b.length - a.length);
  const finder = new RegExp(needles.map(pattern).join("|"), "giu");

  const pieces: Piece[] = [];
  let last = 0;
  for (const found of source.matchAll(finder)) {
    const at = found.index ?? 0;
    if (!found[0]) continue;
    if (at > last) pieces.push({ text: source.slice(last, at), hit: false });
    pieces.push({ text: found[0], hit: true });
    last = at + found[0].length;
  }
  if (last < source.length) pieces.push({ text: source.slice(last), hit: false });
  return pieces.length ? pieces : [{ text: source, hit: false }];
}
