// Just enough CSS to know how an EPUB styles its text: which rules apply to an element, in what order.

/** The parts of a DOM element that selectors look at. */
export interface StyledElement {
  nodeName: string;
  parentNode?: unknown;
  getAttribute?(name: string): string | null;
}

type Declarations = Map<string, string>;

interface Compound {
  tag?: string;
  id?: string;
  classes: string[];
}

interface Rule {
  /** The element itself, then what must surround it, innermost first. */
  compounds: Compound[];
  /** `direct[i]`: compounds[i + 1] must be the parent, not just an ancestor. */
  direct: boolean[];
  specificity: number;
  normal: Declarations;
  important: Declarations;
}

const localName = (el: StyledElement) => el.nodeName.toLowerCase().replace(/^.*:/, '');

/** True for rules meant for an ordinary screen (not print, and not one Kindle generation). */
export function appliesToScreen(media: string | null | undefined): boolean {
  if (!media?.trim()) return true;
  return media.split(',').some((query) => /^\s*(only\s+)?(all|screen)\s*$/i.test(query));
}

export function parseDeclarations(css: string): { normal: Declarations; important: Declarations } {
  const normal: Declarations = new Map();
  const important: Declarations = new Map();
  for (const part of css.split(';')) {
    const colon = part.indexOf(':');
    if (colon < 1) continue;
    const name = part.slice(0, colon).trim().toLowerCase();
    const raw = part.slice(colon + 1).trim().toLowerCase();
    const value = raw.replace(/\s*!\s*important$/, '');
    if (value) (value === raw ? normal : important).set(name, value);
  }
  return { normal, important };
}

/** A selector of tags, classes, ids, descendants and children; null for anything fancier. */
function parseSelector(selector: string): Pick<Rule, 'compounds' | 'direct' | 'specificity'> | null {
  const parts = selector.trim().replace(/\s*>\s*/g, ' > ').split(/\s+/);
  const compounds: Compound[] = [];
  const direct: boolean[] = [];
  let specificity = 0;
  for (const part of parts.reverse()) {
    if (part === '>') {
      direct[compounds.length - 1] = true;
      continue;
    }
    const match = /^(\*|[a-z][\w-]*)?((?:[.#][\w-]+)*)$/i.exec(part);
    if (!part || !match) return null;
    const compound: Compound = { classes: [] };
    if (match[1] && match[1] !== '*') {
      compound.tag = match[1].toLowerCase();
      specificity += 1;
    }
    for (const name of match[2]!.match(/[.#][\w-]+/g) ?? []) {
      if (name[0] === '#') compound.id = name.slice(1);
      else compound.classes.push(name.slice(1));
      specificity += name[0] === '#' ? 10_000 : 100;
    }
    compounds.push(compound);
  }
  return compounds.length ? { compounds, direct, specificity } : null;
}

export function parseCss(css: string): Rule[] {
  const rules: Rule[] = [];
  const read = (text: string) => {
    let at = 0;
    while (at < text.length) {
      const open = text.indexOf('{', at);
      if (open === -1) return;
      // Statements like `@import "x";` end before the next rule begins.
      const prelude = text.slice(at, open).split(';').pop()!.trim();
      let depth = 1;
      let end = open + 1;
      for (; end < text.length && depth; end++) depth += text[end] === '{' ? 1 : text[end] === '}' ? -1 : 0;
      const body = text.slice(open + 1, depth ? end : end - 1);
      at = end;
      if (prelude.startsWith('@')) {
        if (/^@media\b/i.test(prelude) && appliesToScreen(prelude.slice(6))) read(body);
        continue;
      }
      const declarations = parseDeclarations(body);
      for (const selector of prelude.split(',')) {
        const parsed = parseSelector(selector);
        if (parsed) rules.push({ ...parsed, ...declarations });
      }
    }
  };
  read(css.replace(/\/\*[\s\S]*?\*\/|<!--|-->/g, ''));
  return rules;
}

function matchesCompound(el: StyledElement, c: Compound): boolean {
  if (c.tag && c.tag !== localName(el)) return false;
  if (c.id && c.id !== el.getAttribute?.('id')) return false;
  if (!c.classes.length) return true;
  const classes = (el.getAttribute?.('class') ?? '').split(/\s+/);
  return c.classes.every((name) => classes.includes(name));
}

function matches(el: StyledElement, rule: Rule, i = 0): boolean {
  if (!matchesCompound(el, rule.compounds[i]!)) return false;
  if (i === rule.compounds.length - 1) return true;
  let up = el.parentNode as StyledElement | null | undefined;
  while (up?.getAttribute) {
    if (matches(up, rule, i + 1)) return true;
    if (rule.direct[i]) return false;
    up = up.parentNode as StyledElement | null | undefined;
  }
  return false;
}

/** The stylesheets of one document. */
export class Styles {
  private readonly byKey = new Map<string, { rule: Rule; order: number }[]>();

  /** Results by tag, class, id and style, when no rule looks at an element's surroundings. */
  private readonly known: Map<string, Declarations> | null;

  constructor(rules: Rule[]) {
    this.known = rules.every((r) => r.compounds.length === 1) ? new Map() : null;
    rules.forEach((rule, order) => {
      const { tag, id, classes } = rule.compounds[0]!;
      const key = id ? `#${id}` : classes[0] ? `.${classes[0]}` : (tag ?? '*');
      const list = this.byKey.get(key);
      if (list) list.push({ rule, order });
      else this.byKey.set(key, [{ rule, order }]);
    });
  }

  /** What the stylesheets and the style attribute say about an element, winners only. */
  declarations(el: StyledElement): Declarations {
    const same = this.known && [localName(el), ...['class', 'id', 'style'].map((a) => el.getAttribute?.(a) ?? '')].join('\n');
    const seen = same ? this.known!.get(same) : undefined;
    if (seen) return seen;
    const id = el.getAttribute?.('id');
    const keys = ['*', localName(el), ...(el.getAttribute?.('class') ?? '').split(/\s+/).map((c) => `.${c}`), ...(id ? [`#${id}`] : [])];
    const found = [...new Set(keys)]
      .flatMap((key) => this.byKey.get(key) ?? [])
      .filter(({ rule }) => matches(el, rule))
      .sort((a, b) => a.rule.specificity - b.rule.specificity || a.order - b.order)
      .map(({ rule }) => rule);
    const inline = parseDeclarations(el.getAttribute?.('style') ?? '');
    const result: Declarations = new Map();
    for (const set of [...found.map((r) => r.normal), inline.normal, ...found.map((r) => r.important), inline.important]) {
      for (const [name, value] of set) {
        result.delete(name); // so that a later `margin` also comes after an earlier `margin-left`
        result.set(name, value);
      }
    }
    if (same) this.known!.set(same, result);
    return result;
  }
}

const UNITS: Record<string, number> = { px: 1 / 16, pt: 1 / 12, rem: 1, pc: 1, in: 6, cm: 2.36, mm: 0.236 };
/** A percentage of the page's width, for a page about 34 ems wide. */
const EMS_PER_PERCENT = 0.34;

/** A CSS length in ems of the book's root type size; undefined if it isn't one. */
export function toEms(value: string | undefined, fontSize: number): number | undefined {
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(px|pt|rem|pc|in|cm|mm|em|ex|%)?$/.exec(value ?? '');
  if (!match) return undefined;
  const n = Number(match[1]);
  const unit = match[2];
  if (!unit) return n === 0 ? 0 : undefined;
  if (unit === '%') return n * EMS_PER_PERCENT;
  if (unit === 'em') return n * fontSize;
  if (unit === 'ex') return n * fontSize * 0.5;
  return n * UNITS[unit]!;
}
