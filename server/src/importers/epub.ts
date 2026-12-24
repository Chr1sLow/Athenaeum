import type { Block } from '@athenaeum/shared';
import JSZip from 'jszip';
import { DOMParser } from 'linkedom';
import { Styles, appliesToScreen, parseCss } from './css.ts';
import { type DomNode, type RawBlock, domToBlocks, finishBlocks } from './domBlocks.ts';
import { type EpubDoc, type FoundNote, citationsIn, labelOf, mayCite, notesIn } from './epubNotes.ts';
import { ImportError } from './errors.ts';
import { isDecoration } from './imageSize.ts';
import { type Run, runsText, textFields, withoutLabel } from './inline.ts';
import { blockText, collapse, htmlEntitiesToNumeric, makeChapter } from './normalize.ts';
import type { ImportedBook, ImportedChapter, ImportedImage } from './types.ts';

type XmlDoc = ReturnType<DOMParser['parseFromString']>;
type El = { getAttribute(n: string): string | null; textContent: string | null; getElementsByTagName(n: string): ArrayLike<El> };

const NOT_EPUB = "This file doesn't look like an EPUB.";

function parseXml(text: string): XmlDoc {
  return new DOMParser().parseFromString(htmlEntitiesToNumeric(text), 'text/xml');
}

/** Elements by name, with or without a namespace prefix (some OPFs write <opf:item>). */
function tags(root: { getElementsByTagName(n: string): ArrayLike<El> }, name: string, prefixes: string[] = ['opf']): El[] {
  const found = Array.from(root.getElementsByTagName(name));
  for (const p of prefixes) found.push(...Array.from(root.getElementsByTagName(`${p}:${name}`)));
  return found;
}

/** Resolves `href` relative to the file at `base` (both zip paths), dropping any #fragment. */
function resolvePath(base: string, href: string): { path: string; fragment: string | null } {
  const [rawPath = '', fragment = null] = href.split('#') as [string, string?];
  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    /* keep raw */
  }
  const parts = decoded.startsWith('/') ? [] : base.split('/').slice(0, -1);
  for (const seg of decoded.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  return { path: parts.join('/'), fragment: fragment ?? null };
}

function stripHtml(text: string): string {
  const doc = new DOMParser().parseFromString(`<!doctype html><html><body><div>${text}</div></body></html>`, 'text/html');
  return collapse(doc.querySelector('div')?.textContent ?? text);
}

/** Parses a content file; `root` is its body. */
function parseDoc(xhtml: string): { doc: XmlDoc; root: DomNode } {
  const doc = parseXml(xhtml);
  return { doc, root: (doc.getElementsByTagName('body')[0] ?? doc.documentElement) as unknown as DomNode };
}

type ReadFile = (path: string) => Promise<string | null>;

/** Loads the styles of a content file: its linked stylesheets and <style> elements, in order. */
function styleLoader(read: ReadFile): (path: string, doc: XmlDoc) => Promise<Styles> {
  const sheets = new Map<string, ReturnType<typeof parseCss>>();
  const linkedOnly = new Map<string, Styles>();
  return async (path, doc) => {
    const linked: string[] = [];
    for (const link of tags(doc, 'link', [])) {
      const href = link.getAttribute('href');
      if (!href || !/(^|\s)stylesheet(\s|$)/i.test(link.getAttribute('rel') ?? '') || !appliesToScreen(link.getAttribute('media'))) continue;
      const sheet = resolvePath(path, href).path;
      if (!sheets.has(sheet)) sheets.set(sheet, parseCss((await read(sheet)) ?? ''));
      linked.push(sheet);
    }
    const own = tags(doc, 'style', []).filter((s) => appliesToScreen(s.getAttribute('media'))).map((s) => s.textContent ?? '');
    const rules = () => [...linked.flatMap((sheet) => sheets.get(sheet)!), ...own.flatMap(parseCss)];
    if (own.length) return new Styles(rules());
    const key = linked.join('\n');
    const styles = linkedOnly.get(key) ?? new Styles(rules());
    linkedOnly.set(key, styles);
    return styles;
  };
}

/** The book's footnotes: what each says (by link target), and the elements that hold them in a file. */
async function findNotes(spine: string[], read: ReadFile, linkTarget: (docPath: string, href: string) => string | null) {
  const byFile = new Map<string, ReturnType<typeof citationsIn>>();
  for (const path of spine) {
    const text = await read(path);
    if (!text || !mayCite(text)) continue;
    for (const c of citationsIn({ path, root: parseDoc(text).root }, linkTarget)) {
      const file = c.target.slice(0, c.target.lastIndexOf('#'));
      byFile.set(file, [...(byFile.get(file) ?? []), c]);
    }
  }
  const stylesOf = styleLoader(read);
  const content = new Map<string, Run[]>();
  const lookUp = (doc: EpubDoc): FoundNote[] => {
    const citations = byFile.get(doc.path);
    return citations ? notesIn(doc, citations, linkTarget) : [];
  };
  for (const path of byFile.keys()) {
    const text = await read(path);
    if (!text) continue;
    const { doc, root } = parseDoc(text);
    const styles = await stylesOf(path, doc);
    for (const note of lookUp({ path, root })) {
      const parts = domToBlocks(note.el, { styles, resolveImage: () => null, skip: (el) => note.backlinks.has(el) });
      const runs = parts.flatMap((b, i): Run[] => (b.kind === 'text' ? [...(i ? [{ br: true } as const] : []), ...b.runs] : []));
      if (runsText(runs).trim()) content.set(note.target, runs);
    }
  }
  return {
    content,
    elementsIn: (doc: EpubDoc) => new Set(lookUp(doc).filter((n) => content.has(n.target)).map((n) => n.el)),
  };
}

interface ManifestItem {
  path: string;
  mediaType: string;
  properties: string[];
}

interface TocTarget {
  label: string;
  path: string;
  fragment: string | null;
}

export async function parseEpub(data: Buffer): Promise<ImportedBook> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new ImportError("This file isn't a valid EPUB (it couldn't be unzipped).");
  }
  const read = async (path: string) => {
    const file = zip.file(path);
    return file ? file.async('string') : null;
  };

  // 1. Package document
  const container = await read('META-INF/container.xml');
  if (!container) throw new ImportError(NOT_EPUB);
  const opfPath = tags(parseXml(container), 'rootfile', [])[0]?.getAttribute('full-path');
  const opfText = opfPath ? await read(opfPath) : null;
  if (!opfPath || !opfText) throw new ImportError(NOT_EPUB);
  const opf = parseXml(opfText);

  const dc = (name: string) =>
    Array.from(opf.getElementsByTagName(`dc:${name}`) as ArrayLike<El>)
      .map((e) => collapse(e.textContent ?? ''))
      .filter(Boolean);
  const title = dc('title')[0] ?? 'Untitled';
  const author = dc('creator').join(', ') || null;
  const rawDescription = dc('description')[0];
  const description = rawDescription ? stripHtml(rawDescription) || null : null;

  // 2. Manifest and reading order
  const manifest = new Map<string, ManifestItem>();
  const byPath = new Map<string, ManifestItem>();
  for (const item of tags(opf, 'item')) {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    if (!id || !href) continue;
    const entry: ManifestItem = {
      path: resolvePath(opfPath, href).path,
      mediaType: item.getAttribute('media-type') ?? '',
      properties: (item.getAttribute('properties') ?? '').split(/\s+/),
    };
    manifest.set(id, entry);
    byPath.set(entry.path, entry);
  }
  const spineEl = tags(opf, 'spine')[0];
  const spine = tags(opf, 'itemref')
    .filter((ref) => ref.getAttribute('linear') !== 'no')
    .map((ref) => manifest.get(ref.getAttribute('idref') ?? ''))
    .filter((m): m is ManifestItem => !!m && /html|xml/.test(m.mediaType));

  // 3. Cover
  const coverItem =
    [...manifest.values()].find((m) => m.properties.includes('cover-image')) ??
    manifest.get(tags(opf, 'meta').find((m) => m.getAttribute('name') === 'cover')?.getAttribute('content') ?? '') ??
    null;
  const coverData = coverItem?.mediaType.startsWith('image/') ? await zip.file(coverItem.path)?.async('nodebuffer') : undefined;
  let cover = coverItem && coverData ? { mime: coverItem.mediaType, data: coverData } : null;

  // 4. Table of contents (EPUB 3 nav, else EPUB 2 NCX), flattened in reading order
  const toc = await readToc(manifest, spineEl, read);

  // 5. Find the footnotes, so each can be read at the end of the chapter that cites it
  const stylesOf = styleLoader(read);
  const linkTarget = (docPath: string, href: string) => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return null;
    const { path, fragment } = resolvePath(docPath, href);
    return fragment ? `${href.startsWith('#') ? docPath : path}#${fragment}` : null;
  };
  const notes = await findNotes(spine.map((item) => item.path), read, linkTarget);

  // 6. Walk every spine document into one block stream, remembering where files and anchors start
  const raw: RawBlock[] = [];
  const fileStart = new Map<string, number>();
  const anchors = new Map<string, number>();
  const docs: { path: string; start: number; end: number }[] = [];
  const imageKeys = new Map<string, string>(); // zip path → key
  const tocLabels = new Set(toc.map((t) => t.label));
  const cited = new Set<string>();
  let boxes = 0;

  for (const item of spine) {
    const text = await read(item.path);
    if (text === null) continue;
    const { doc, root } = parseDoc(text);
    const moved = notes.elementsIn({ path: item.path, root });
    const localAnchors: [string, number][] = [];
    const blocks = domToBlocks(root, {
      styles: await stylesOf(item.path, doc),
      resolveImage: (src) => {
        const { path } = resolvePath(item.path, src);
        const target = byPath.get(path);
        if (!target?.mediaType.startsWith('image/')) return null;
        let key = imageKeys.get(path);
        if (!key) {
          key = `img${imageKeys.size}`;
          imageKeys.set(path, key);
        }
        return key;
      },
      onAnchor: (id, i) => localAnchors.push([id, i]),
      noteFor: (link) => {
        const target = linkTarget(item.path, link.getAttribute?.('href') ?? '');
        const label = labelOf(link);
        const runs = target ? notes.content.get(target) : undefined;
        if (!target || !label || !runs) return null;
        const first = !cited.has(target);
        cited.add(target);
        return { label, note: first ? { type: 'note', label, ...textFields(withoutLabel(runs, label)) } : null };
      },
      skip: (el) => moved.has(el),
      nextBox: () => ++boxes,
    });

    // Skip pages with nothing to read: empty files, cover wrappers, and a notes page whose notes
    // have all moved, leaving only its heading and the names of the chapters they belong to.
    const coverKey = imageKeys.get(coverItem?.path ?? '');
    const onlyCover = blocks.every((b) => b.kind === 'done' && b.block.type === 'img' && b.block.imageId === coverKey);
    const emptied = moved.size > 0 && blocks.every((b) => b.kind === 'text' && (b.heading || tocLabels.has(collapse(runsText(b.runs)))));
    if (!blocks.length || onlyCover || emptied) continue;

    const start = raw.length;
    fileStart.set(item.path, start);
    for (const [id, i] of localAnchors) anchors.set(`${item.path}#${id}`, start + i);
    for (const b of blocks) raw.push(b);
    docs.push({ path: item.path, start, end: raw.length });
  }
  const stream = finishBlocks(raw);

  // With no declared cover, the first real picture in reading order is the cover.
  cover ??= await firstPicture(zip, imageKeys.keys(), byPath);

  // 7. Cut the stream into chapters
  const boundaries = toc
    .map((t) => ({
      title: t.label,
      at: t.fragment ? (anchors.get(`${t.path}#${t.fragment}`) ?? fileStart.get(t.path)) : fileStart.get(t.path),
    }))
    .filter((b): b is { title: string; at: number } => b.at !== undefined)
    .sort((a, b) => a.at - b.at);

  let sections: { title: string; blocks: Block[] }[] = [];
  if (boundaries.length) {
    const first = boundaries[0]!.at;
    if (first > 0) sections.push({ title: 'Front Matter', blocks: stream.slice(0, first) });
    boundaries.forEach((b, i) => {
      sections.push({ title: b.title, blocks: stream.slice(b.at, boundaries[i + 1]?.at ?? stream.length) });
    });
  } else {
    sections = docs.map((d, i) => {
      const blocks = stream.slice(d.start, d.end);
      const heading = blocks.find((b) => b.type === 'h');
      return { title: heading ? blockText(heading) : `Chapter ${i + 1}`, blocks };
    });
  }
  // A part title page has nothing to read but its headings, so they open the chapter after it.
  const chapters: ImportedChapter[] = [];
  let partTitle: Block[] = [];
  for (const { title, blocks } of sections) {
    if (blocks.every((b) => b.type === 'h')) {
      partTitle.push(...blocks);
      continue;
    }
    const chapter = makeChapter(title, [...partTitle, ...blocks]);
    partTitle = [];
    if (chapter.blocks.some((b) => b.type === 'img' || b.type === 'note' || (b.type === 'p' && b.text))) chapters.push(chapter);
  }
  if (!chapters.length) throw new ImportError('This EPUB has no readable text.');

  // 8. Load the images that chapters actually use
  const used = new Set(chapters.flatMap((c) => c.blocks.flatMap((b) => (b.type === 'img' ? [b.imageId] : []))));
  const images: ImportedImage[] = [];
  for (const [path, key] of imageKeys) {
    if (!used.has(key)) continue;
    const bytes = await zip.file(path)?.async('nodebuffer');
    if (bytes) images.push({ key, mime: byPath.get(path)!.mediaType, data: bytes });
  }
  if (images.length !== used.size) {
    const have = new Set(images.map((i) => i.key));
    for (const c of chapters) c.blocks = c.blocks.filter((b) => b.type !== 'img' || have.has(b.imageId));
  }

  return { title, author, description, cover, chapters, images };
}

/** The first of `paths` (zip paths of images) that isn't a small ornament. */
async function firstPicture(
  zip: JSZip,
  paths: Iterable<string>,
  byPath: Map<string, ManifestItem>,
): Promise<{ mime: string; data: Buffer } | null> {
  for (const path of paths) {
    const data = await zip.file(path)?.async('nodebuffer');
    if (data && !isDecoration(data)) return { mime: byPath.get(path)!.mediaType, data };
  }
  return null;
}

async function readToc(
  manifest: Map<string, ManifestItem>,
  spineEl: El | undefined,
  read: (path: string) => Promise<string | null>,
): Promise<TocTarget[]> {
  const nav = [...manifest.values()].find((m) => m.properties.includes('nav'));
  if (nav) {
    const text = await read(nav.path);
    if (text) {
      const doc = parseXml(text);
      const navs = tags(doc, 'nav', []);
      const tocNav = navs.find((n) => (n.getAttribute('epub:type') ?? '').split(/\s+/).includes('toc')) ?? navs[0];
      if (tocNav) {
        const entries = tags(tocNav, 'a', [])
          .map((a) => ({ href: a.getAttribute('href'), label: collapse(a.textContent ?? '') }))
          .filter((a): a is { href: string; label: string } => !!a.href && !!a.label)
          .map((a) => ({ label: a.label, ...resolvePath(nav.path, a.href) }));
        if (entries.length) return entries;
      }
    }
  }

  const ncxId = spineEl?.getAttribute('toc');
  const ncx = (ncxId && manifest.get(ncxId)) || [...manifest.values()].find((m) => m.mediaType === 'application/x-dtbncx+xml');
  if (ncx) {
    const text = await read(ncx.path);
    if (text) {
      const doc = parseXml(text);
      return tags(doc, 'navPoint', ['ncx'])
        .map((np) => ({
          label: collapse(tags(np, 'text', ['ncx'])[0]?.textContent ?? ''),
          src: tags(np, 'content', ['ncx'])[0]?.getAttribute('src'),
        }))
        .filter((e): e is { label: string; src: string } => !!e.label && !!e.src)
        .map((e) => ({ label: e.label, ...resolvePath(ncx.path, e.src) }));
    }
  }
  return [];
}
