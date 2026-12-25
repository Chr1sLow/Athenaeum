# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

A responsive web app, installable to a phone's home screen (web manifest, Apple touch icon, standalone status bar). There is no native app. The UI must adapt to every device class (phone, tablet, desktop) rather than treating one as primary.

## Users

**Primary:** the owner, a reader of novels who keeps their own book files (PDF, EPUB, and later DOCX and TXT) and wants one place to read them on any device. Their shelf is a mix of translated Japanese light novels (illustrated volumes, long series, dialogue in 「」 brackets) and ordinary Western fiction, in roughly equal amounts.

**Later:** other people who get their own accounts. Today the app is live on a single self-hosted server, and the plan is to open signups to others eventually. Each account sees only its own books.

Jobs, in order of frequency:
1. Pick up the current book and keep reading from the exact paragraph where they stopped, often on a different device than last time.
2. Add new books (upload one or several files, from the "Add book" button) and have them come out as clean, chaptered, reflowed text with their illustrations.
3. Organize the shelf: pin favorites, group books into collections, find a book by search.
4. (Admin only) look after accounts and data through `/admin`.

## Product Purpose

Athenaeum turns the reader's own book files into a calm, adjustable reading experience. PDFs and EPUBs are parsed on the server into one normalized text format, so every book reads the same way regardless of where the file came from: real paragraphs, footnotes gathered at the chapter's end, illustrations collected into a per-chapter gallery, and reading position remembered per account.

Success: the reader opens the app, is back in their book within a tap or two, and forgets about the software while reading. Imports that come out badly count as bugs.

## Positioning

A private, self-hosted library for books you already own. The files, extracted text, covers, progress and settings live in the owner's own PostgreSQL database, and the app makes no outside network calls (no CDNs, analytics or remote fonts). It is built around personal files instead of a hosted catalog. That is why the importers matter so much: rebuilding paragraphs, footnotes and illustrations from a printed PDF is the core mechanism, not a side feature.

## Operating Context

- Reading happens on phones (the home-screen install, often one-handed), tablets, and desktop browsers. Position and settings follow the account between them.
- Uploading and shelf management happen mostly on desktop, but they must also work on a phone.
- Long, sustained reading sessions, in any lighting: the reader offers Site, Dim, Sepia, Light, Day and Night themes.
- Deployment: one Oracle Cloud server behind Caddy and a DuckDNS hostname, updated by pushing from the PC and running `deploy.sh`. Development runs with `docker compose up` on Windows.
- There is no email server. A forgotten password is reset by an admin (dashboard or `npm run user:reset-password`).

## Capabilities and Constraints

Built:
- Email and password accounts, 30-day sliding sessions, signups that can be closed with `ALLOW_SIGNUP=false`.
- EPUB and PDF import: chapters from the spine/TOC or detected, title/author/description, covers (declared, first picture, or a page-1 render), PDF footnotes, `「」` paragraph handling, illustration galleries. Original files are kept for download.
- Shelf with Books and Collections tabs (pinned books first and marked with a pin); generated covers for books without one; uploads with progress; drag books and collections into your own order.
- Book page: Continue button, details, a chapter list with read/unread filters and per-chapter read marks.
- Collections (their first covers standing together on the shelf, a tab per book).
- Reader: centered serif column, chapter title with word count and minutes, chapter drawer, prev/next and ←/→ keys, position saved per paragraph, chapter gallery and image viewer, fullscreen.
- Admin dashboard at `/admin`, hidden (404) from everyone but admins.

Planned, not built yet:
- Reader settings panel (themes, fonts, size, weight, line height, line width, letter/paragraph spacing, justify, indent, progress indicator, continuous scroll), saved to the account. The reader already reads all of these from CSS variables.
- DOCX and TXT import.
- Account page (change email or password, sign out everywhere, delete account), edit title/author, shelf sort, `db:backup`.

Constraints:
- No social features (comments, ratings, view counts) and no read-aloud.
- Out of scope for now: highlights and notes, OCR for scanned PDFs, comic or image-heavy layouts, third-party sign-in.
- Not decided yet: what opening signups to others requires (email verification, password-reset email, abuse limits). The schema and auth code are built to allow it.

Terminology: shelf, book, chapter, collection, pinned, gallery, reader, "Continue".

## Brand Commitments

- Name: **Athenaeum**.
- No outside site is the design model. A UI redesign is planned; the current look is not binding.
- Voice: plain and direct. Short labels ("Add book", "Continue", "Your Shelf"), errors that say what happened in ordinary words, and no marketing tone inside the app.

## Evidence on Hand

- Real books are the user's own files. Public-domain test books come from Project Gutenberg. Test fixtures are generated in code (`server/src/test/fixtures`).
- App icons: `client/public/favicon.svg`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`.
- There are no testimonials, user counts, press or public marketing pages, and none should be invented.

## Product Principles

1. **The book comes first.** While reading, the interface steps back. Every control serves getting back into the text or adjusting how it reads.
2. **Private by construction.** Data stays on the owner's server, scoped to each account. No outside calls, and another user's book is a 404.
3. **Every file reads the same.** Whatever the format, the reader shows one normalized shape. A badly imported book is a bug to reproduce and fix, not something to style around.
4. **Every device is first-class.** Phone, tablet and desktop each get a layout designed for them, and progress carries between them.
5. **Built for one reader, ready for a few.** Features assume a personal library, but nothing should block opening accounts to other people later.
