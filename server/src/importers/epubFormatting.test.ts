import type { Block } from '@athenaeum/shared';
import { describe, expect, it } from 'vitest';
import { type EpubSpec, PNG_1PX, makeEpub } from '../test/fixtures/epub.ts';
import { parseEpub } from './epub.ts';

const chapters = async (spec: EpubSpec) => (await parseEpub(await makeEpub({ title: 'T', ...spec }))).chapters;
/** The blocks of a one-file book. */
const blocksOf = async (body: string, css?: string): Promise<Block[]> =>
  (await chapters({ files: [{ name: 'c1.xhtml', body }], css }))[0]!.blocks;

describe('parseEpub: formatting set by the stylesheet', () => {
  it('keeps italics, bold, underline and superscripts that come from classes', async () => {
    const css = `.a { font-style: italic } .b { font-weight: 700 } .c { font-style: italic; font-weight: bold }
      .d { text-decoration: underline } .e { font-size: 0.7em; vertical-align: super } .f { font-size: 0.8em }`;
    const [p] = await blocksOf(
      '<p><span class="a">One</span> <span class="b">two</span> <span class="c">three</span> <span class="d">four</span><span class="e">5</span> at 6 <span class="f">A.M.</span></p>',
      css,
    );
    expect(p).toEqual({
      type: 'p',
      text: 'One two three four5 at 6 A.M.',
      html: '<i>One</i> <b>two <i>three</i></b> <u>four</u><sup>5</sup> at 6 <small>A.M.</small>',
    });
  });

  it('follows the cascade: specific rules, inline styles, inheritance, and turning italics back off', async () => {
    const css = '.t { font-style: italic } p.plain { font-style: normal } div.letter p { font-style: italic } .r { font-style: normal }';
    const blocks = await blocksOf(
      `<p class="t plain">Plain.</p><div class="letter"><p>Dear <span class="r">Paul</span>.</p></div>
       <p><span style="font-weight: bold">Loud</span> words.</p>`,
      css,
    );
    expect(blocks.map((b) => ('html' in b && b.html) || (b as { text: string }).text)).toEqual([
      'Plain.',
      '<i>Dear</i> Paul<i>.</i>',
      '<b>Loud</b> words.',
    ]);
  });

  it("ignores rules for other devices and text the stylesheet hides", async () => {
    const css = '@media amzn-mobi { p { font-style: italic } } @media print { p { font-weight: bold } } .gone { display: none }';
    expect(await blocksOf('<p>Seen.</p><p class="gone">Unseen.</p>', css)).toEqual([{ type: 'p', text: 'Seen.' }]);
  });

  it('keeps centered and right-aligned lines, including the old align attribute', async () => {
    const css = '.c { text-align: center } .r { text-align: right }';
    const blocks = await blocksOf('<p>Body text here.</p><p class="c">* * *</p><p class="r">—A friend</p><p align="center">Fin</p>', css);
    expect(blocks.map((b) => [(b as { text: string }).text, 'align' in b ? b.align : undefined])).toEqual([
      ['Body text here.', undefined],
      ['* * *', 'center'],
      ['—A friend', 'right'],
      ['Fin', 'center'],
    ]);
  });

  it("measures insets against the book's own margin, so only set-apart text is inset", async () => {
    const css = '.page { margin: 0 5% } .quote { margin-left: 3em } .hang { margin-left: 1em; text-indent: -1em }';
    const body = Array.from({ length: 6 }, (_, i) => `<p>Ordinary paragraph number ${i} of the story.</p>`).join('');
    const blocks = await blocksOf(`<div class="page">${body}<p class="quote">Quoted.</p><p class="hang">Hanging.</p></div>`, css);
    expect(blocks.map((b) => ('inset' in b ? b.inset : undefined))).toEqual([...Array(6).fill(undefined), 2, undefined]);
  });

  it('keeps lines of verse together, and a blank line between paragraphs apart', async () => {
    const css = 'p { margin: 0; text-indent: 1.5em } .verse { margin: 1em 2em } .break { margin-top: 1.5em }';
    const blocks = await blocksOf(
      '<p>One.</p><p>Two.</p><div class="verse"><p>Roses are red</p><p>Violets are blue</p></div><p>Three.</p><p>Four.</p><p class="break">Later.</p><p>Five.</p><p>\u00a0</p><p>Six.</p>',
      css,
    );
    expect(blocks.map((b) => [(b as { text: string }).text, 'space' in b ? b.space : undefined])).toEqual([
      ['One.', undefined],
      ['Two.', undefined],
      ['Roses are red', undefined],
      ['Violets are blue', 'tight'],
      ['Three.', undefined],
      ['Four.', undefined],
      ['Later.', 'wide'],
      ['Five.', undefined],
      ['Six.', 'wide'],
    ]);
  });

  it('keeps a bordered box as one box, however many paragraphs it holds', async () => {
    const blocks = await blocksOf('<p>Before.</p><div class="sys"><p>Level up!</p><p>Strength 12</p></div><p>After.</p>', '.sys { border: 1px solid #000 }');
    const box = blocks.map((b) => ('box' in b ? b.box : undefined));
    expect(box[0]).toBeUndefined();
    expect(box[1]).toBeDefined();
    expect(box[2]).toBe(box[1]);
    expect(box[3]).toBeUndefined();
  });

  it('turns paragraphs set in large type into headings', async () => {
    const blocks = await blocksOf('<p>Plenty of ordinary story text.</p><p class="head">The <i>Second</i> Part</p><p>More of the story.</p>', '.head { font-size: 1.4em; text-align: center }');
    expect(blocks[1]).toEqual({ type: 'h', level: 3, text: 'The Second Part', html: 'The <i>Second</i> Part', align: 'center' });
  });
});

describe('parseEpub: lists', () => {
  it('shows numbers and bullets the way the book does, and none where it hides them', async () => {
    const blocks = await blocksOf(
      '<p>Text.</p><ol start="3"><li>Three</li><li value="7">Seven</li></ol><ul><li><p>Dot</p></li></ul><ul class="bare"><li>Bare</li></ul>',
      '.bare { list-style: none }',
    );
    expect(blocks.slice(1).map((b) => (b as { text: string }).text)).toEqual(['3. Three', '7. Seven', '• Dot', 'Bare']);
    expect(blocks.slice(1, 4).map((b) => ('inset' in b ? b.inset : 0))).toEqual([1, 1, 1]);
  });
});

describe('parseEpub: headings', () => {
  it('keeps a heading the chapter title does not already say', async () => {
    const [chapter] = await chapters({
      files: [{ name: 'c1.xhtml', body: '<h1>1</h1><h2>The Boy<br/>Who Waited</h2><p>Text.</p>' }],
      toc: [{ label: 'Chapter 1', href: 'c1.xhtml' }],
    });
    expect(chapter!.blocks).toEqual([
      { type: 'h', level: 2, text: 'The Boy Who Waited', html: 'The Boy<br>Who Waited' },
      { type: 'p', text: 'Text.' },
    ]);
  });

  it('opens the next chapter with the headings of a part title page', async () => {
    const result = await chapters({
      files: [
        { name: 'part.xhtml', body: '<h1>BOOK ONE</h1><h1>THE ROAD</h1>' },
        { name: 'c1.xhtml', body: '<p>Text.</p>' },
      ],
      toc: [
        { label: 'Book One: The Road', href: 'part.xhtml' },
        { label: 'Chapter 1', href: 'c1.xhtml' },
      ],
    });
    expect(result.map((c) => c.title)).toEqual(['Chapter 1']);
    expect(result[0]!.blocks.map((b) => (b as { text: string }).text)).toEqual(['BOOK ONE', 'THE ROAD', 'Text.']);
  });
});

describe('parseEpub: footnotes', () => {
  const NOTE = { type: 'note', label: '1', text: 'A kind of ghost.', html: 'A <i>kind</i> of ghost.' };

  it('moves notes from a notes file to the chapter that cites them, and drops the emptied file', async () => {
    const result = await chapters({
      files: [
        { name: 'c1.xhtml', body: '<p>A dokkaebi<sup><a href="notes.xhtml#n1" id="r1" epub:type="noteref">1</a></sup>.</p><p>Next.</p>' },
        { name: 'c2.xhtml', body: '<p>Two.</p>' },
        {
          name: 'notes.xhtml',
          body: '<h1>Notes</h1><section><p>Chapter 1</p><ol><li id="n1" epub:type="footnote">A <i>kind</i> of ghost. <a href="c1.xhtml#r1">\u21a9</a></li></ol></section>',
        },
      ],
      toc: [
        { label: 'Chapter 1', href: 'c1.xhtml' },
        { label: 'Chapter 2', href: 'c2.xhtml' },
        { label: 'Notes', href: 'notes.xhtml' },
      ],
    });
    expect(result.map((c) => c.title)).toEqual(['Chapter 1', 'Chapter 2']);
    expect(result[0]!.blocks).toEqual([
      { type: 'p', text: 'A dokkaebi1.', html: 'A dokkaebi<sup>1</sup>.' },
      { type: 'p', text: 'Next.' },
      NOTE,
    ]);
  });

  it('recognizes unmarked notes by the links that join them both ways', async () => {
    const blocks = await blocksOf(
      '<p>A dokkaebi<a id="r1" href="#n1"><sup>[1]</sup></a>.</p><p>Next.</p><p><a id="n1" href="#r1">[1]</a> A <i>kind</i> of ghost.</p>',
    );
    expect(blocks).toEqual([{ type: 'p', text: 'A dokkaebi1.', html: 'A dokkaebi<sup>1</sup>.' }, { type: 'p', text: 'Next.' }, NOTE]);
  });

  it('finds notes kept outside the reading order', async () => {
    const [chapter] = await chapters({
      files: [
        { name: 'c1.xhtml', body: '<p>A dokkaebi<a href="pop.xhtml#n1" epub:type="noteref">1</a>.</p>' },
        { name: 'pop.xhtml', body: '<aside id="n1" epub:type="footnote"><p>1. A <i>kind</i> of ghost.</p></aside>', nonLinear: true },
      ],
    });
    expect(chapter!.blocks[1]).toEqual(NOTE);
  });

  it('does not take numbered chapter links on a contents page for notes', async () => {
    const result = await chapters({
      files: [
        { name: 'toc.xhtml', body: '<p>Contents</p><p><a id="t1" href="c1.xhtml#c1">1</a></p>' },
        { name: 'c1.xhtml', body: '<h2 id="c1"><a href="toc.xhtml#t1">1</a></h2><p>Story.</p>' },
      ],
    });
    expect(result.flatMap((c) => c.blocks).some((b) => b.type === 'note')).toBe(false);
    expect(result[1]!.blocks).toEqual([{ type: 'p', text: 'Story.' }]);
  });
});

it('still reads a picture between formatted paragraphs', async () => {
  const [chapter] = await chapters({
    files: [{ name: 'c1.xhtml', body: '<p>A.</p><p class="c"><img src="a.png" alt=""/></p><p>B.</p>' }],
    images: [{ name: 'a.png', mime: 'image/png', data: PNG_1PX }],
    css: '.c { text-align: center }',
  });
  expect(chapter!.blocks.map((b) => b.type)).toEqual(['p', 'img', 'p']);
});
