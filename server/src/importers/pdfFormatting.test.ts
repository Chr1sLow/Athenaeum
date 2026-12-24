import type { Block } from '@athenaeum/shared';
import { describe, expect, it } from 'vitest';
import { type PdfLine, type PdfSpec, makePdf, words, wrap } from '../test/fixtures/pdf.ts';
import { parsePdf } from './pdf.ts';

const blocksOf = async (spec: PdfSpec): Promise<Block[]> =>
  (await parsePdf(await makePdf(spec), 'x.pdf')).chapters.flatMap((c) => c.blocks);
const textOf = (b: Block) => ('text' in b ? b.text : '');
/** A paragraph's lines, with a space above it. */
const para = (text: string, width = 85, first: Partial<Exclude<PdfLine, string>> = {}): PdfLine[] =>
  wrap(text, width).map((t, i) => (i === 0 ? { gapBefore: 10, ...first, text: t } : { ...first, gapBefore: 0, text: t }));
const BODY = [1, 2, 3, 4].map((n) => `${words(34, n)} end.`);
const body = BODY.flatMap((t) => para(t));

describe('parsePdf: type styles', () => {
  it('keeps bold, italic and underlined words', async () => {
    const blocks = await blocksOf({
      pages: [[...body, { gapBefore: 10, text: [{ text: 'Name:', style: 'bold' }, { text: ' the ' }, { text: 'quiet', style: 'italic' }, { text: ' river ' }, { text: 'never', underline: true }, { text: ' sleeps ' }, { text: 'here', style: 'boldItalic' }] }]],
    });
    expect(blocks.at(-1)).toEqual({
      type: 'p',
      text: 'Name: the quiet river never sleeps here',
      html: '<b>Name:</b> the <i>quiet</i> river <u>never</u> sleeps <b><i>here</i></b>',
    });
  });

  it('keeps italics going across a wrapped line and a rejoined word', async () => {
    const blocks = await blocksOf({
      pages: [[...body, { gapBefore: 10, text: [{ text: 'She thought of all the lanterns along the road at dusk and of the long remem-', style: 'italic' }] }, { text: [{ text: 'bered', style: 'italic' }, { text: ' river.' }] }]],
    });
    expect((blocks.at(-1) as { html?: string }).html).toBe(
      '<i>She thought of all the lanterns along the road at dusk and of the long remembered</i> river.',
    );
  });
});

describe('parsePdf: layout', () => {
  it('keeps a wrapped, indented message whole and marks it as inset', async () => {
    const message = `${words(24, 5)} end.`;
    const blocks = await blocksOf({ pages: [[...body, ...para(message, 70, { indent: 27 }), ...para(BODY[0]!)]] });
    expect(blocks.map(textOf)).toEqual([...BODY, message, BODY[0]]);
    expect(blocks.map((b) => ('inset' in b ? b.inset : undefined))).toEqual([undefined, undefined, undefined, undefined, 2, undefined]);
  });

  it('keeps a wrapped, centered paragraph whole and marks it as centered', async () => {
    const notice = `${words(30, 6)} end.`;
    const blocks = await blocksOf({ pages: [[...body, ...para(notice, 85, { align: 'center' }), { text: '* * *', align: 'center', gapBefore: 10 }, ...para(BODY[1]!)]] });
    expect(blocks.map(textOf)).toEqual([...BODY, notice, '* * *', BODY[1]]);
    expect(blocks.map((b) => ('align' in b ? b.align : undefined))).toEqual([undefined, undefined, undefined, undefined, 'center', 'center', undefined]);
  });

  it('marks a line set against the right margin', async () => {
    const blocks = await blocksOf({ pages: [[...body, { text: 'A friend', align: 'right', gapBefore: 10 }]] });
    expect(blocks.at(-1)).toEqual({ type: 'p', text: 'A friend', align: 'right' });
  });

  it('keeps lines that were broken on purpose apart, set close together', async () => {
    const blocks = await blocksOf({ pages: [[...body, { text: 'Name: Kim', gapBefore: 10 }, 'Age: 28', 'Level: one hundred', ...para(BODY[0]!)]] });
    expect(blocks.slice(4)).toEqual([
      { type: 'p', text: 'Name: Kim' },
      { type: 'p', text: 'Age: 28', space: 'tight' },
      { type: 'p', text: 'Level: one hundred', space: 'tight' },
      { type: 'p', text: BODY[0] },
    ]);
  });

  it('does not take first-line indents for inset text', async () => {
    const texts = [...BODY, 'A short one.', ...BODY];
    const lines = texts.flatMap((t) => wrap(t, 85).map((text, i): PdfLine => ({ text, indent: i === 0 ? 24 : 0 })));
    expect(await blocksOf({ pages: [lines] })).toEqual(texts.map((text) => ({ type: 'p', text })));
  });

  it("measures each page from its own margin when left and right pages differ", async () => {
    const shifted = body.map((l) => ({ ...(l as Exclude<PdfLine, string>), indent: 30 }));
    const blocks = await blocksOf({ pages: [body, shifted, body, shifted] });
    expect(blocks.map(textOf)).toEqual([...BODY, ...BODY, ...BODY, ...BODY]);
    expect(blocks.some((b) => 'inset' in b)).toBe(false);
  });

  it('keeps the paragraphs inside a drawn box together', async () => {
    const inBox: PdfLine[] = [{ text: 'Status Window', align: 'center', gapBefore: 24 }, ...para('Strength: twelve')];
    const blocks = await blocksOf({
      pages: [[...body, ...inBox, { text: 'After the box.', gapBefore: 24 }]],
      boxes: [{ page: 0, from: body.length, to: body.length + inBox.length - 1 }],
    });
    const box = blocks.slice(-4).map((b) => ('box' in b ? b.box : undefined));
    expect(blocks.slice(-3).map(textOf)).toEqual(['Status Window', 'Strength: twelve', 'After the box.']);
    expect(box[0]).toBeUndefined();
    expect(box[1]).toBeDefined();
    expect(box[2]).toBe(box[1]);
    expect(box[3]).toBeUndefined();
    expect(blocks.at(-3)).toMatchObject({ align: 'center' });
  });

  it('tells the two sides of a boxed chat apart', async () => {
    const chat: PdfLine[] = [{ text: 'Are you there?', gapBefore: 24 }, { text: 'I am.', align: 'right', gapBefore: 10 }];
    const lone: PdfLine[] = [{ text: 'Good.', align: 'right', gapBefore: 40 }];
    const blocks = await blocksOf({
      pages: [[...body, ...chat, ...lone]],
      boxes: [
        { page: 0, from: body.length, to: body.length + 1 },
        { page: 0, from: body.length + 2, to: body.length + 2 },
      ],
    });
    expect(blocks.slice(-3).map((b) => ('align' in b ? b.align : undefined))).toEqual([undefined, 'right', 'right']);
  });
});

describe('parsePdf: notes', () => {
  it("does not repeat a note's number when its text follows with no space", async () => {
    const note: PdfLine = { text: [{ text: '9', size: 5.5, rise: 3.5 }, { text: 'A horn.' }], size: 9, at: { x: 72, y: 80 } };
    const blocks = await blocksOf({ pages: [[...body, { text: [{ text: 'A nagak' }, { text: '9', size: 7, rise: 4 }], gapBefore: 10 }, note]] });
    expect(blocks.at(-1)).toEqual({ type: 'note', label: '9', text: 'A horn.' });
  });

  it('continues a footnote that runs onto the next page, below its rule', async () => {
    const foot = (text: string, label?: string): PdfLine => ({
      text: label ? [{ text: label, size: 5.5, rise: 3.5 }, { text: ` ${text}` }] : text,
      size: 9,
      at: { x: 72, y: 80 },
    });
    const rule: PdfLine = { text: [{ text: '                                        ', size: 9, underline: true }], at: { x: 72, y: 100 } };
    const first = `${words(24, 2)} the`;
    const blocks = await blocksOf({
      pages: [
        [...body, ...wrap(first, 85).map((text, i) => ({ text, gapBefore: i ? 0 : 10 })), { text: [{ text: 'and lantern' }, { text: '7', size: 7, rise: 4 }, { text: ' stone walked silver under the quiet morning she remembered river the' }] }, rule, foot('We thank every one of our', '7')],
        ['lanterns went out.', ...body, rule, foot('readers.')],
      ],
    });
    expect(blocks.filter((b) => b.type === 'note').map(textOf)).toEqual(['We thank every one of our readers.']);
    expect(blocks.map(textOf).some((t) => t.endsWith('river the lanterns went out.'))).toBe(true);
  });
});
