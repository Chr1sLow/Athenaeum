---
name: Athenaeum
description: A private reading app for your own novels, drawn as books on dark marble in a quiet room.
colors:
  bg: "#151413"
  surface: "#201f1d"
  surface-hover: "#292826"
  surface-sunken: "#1a1918"
  border: "#2c2a28"
  text: "#cbc8c2"
  text-strong: "#eeece7"
  text-muted: "#98948d"
  accent: "#eeece7"
  accent-hover: "#f7f4ee"
  accent-contrast: "#151413"
  border-strong: "#3d3b38"
  marble-light: "#e6e3dc"
  marble-shade: "#a9a59d"
  marble-vein: "#6e6a64"
  selection: "rgb(236 232 224 / 0.22)"
  danger: "#e5484d"
  danger-bg: "#3a1d20"
  danger-text: "#ff9592"
typography:
  headline:
    fontFamily: "'Geist Variable', 'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "36px"
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  title:
    fontFamily: "'Geist Variable', 'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'Geist Variable', 'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Geist Variable', 'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  caption:
    fontFamily: "'Geist Variable', 'Geist', system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  xs: "6px"
  sm: "8px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "28px"
  2xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-contrast}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "{colors.accent-contrast}"
  text-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-strong}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "48px"
  text-field-hover:
    backgroundColor: "{colors.surface-hover}"
  text-field-focus:
    backgroundColor: "{colors.surface-hover}"
    textColor: "{colors.text-strong}"
  field-label:
    textColor: "{colors.text-muted}"
    typography: "{typography.label}"
  nav-link:
    textColor: "{colors.text-muted}"
  nav-link-current:
    textColor: "{colors.text-strong}"
  form-error:
    backgroundColor: "{colors.danger-bg}"
    textColor: "{colors.danger-text}"
    rounded: "{rounded.sm}"
    padding: "10px 14px"
---

# Design System: Athenaeum

<!-- Scope: "Ink" is the replacement for the earlier grey + purple look. It is fully built on /login and /signup, on the shelf (/), on the book page (/book/:id), on the collection page (/collections/:id), in the reader (/read/:id/:chapter), in every dialog, menu and empty state, and in the app-wide tokens and UI kit. The admin pages inherit Ink colours through the tokens but have not been redesigned; their layouts are not Ink decisions. -->

## Overview

**Creative North Star: "Ink"**

A printed page in reverse. The ground is a warm near-black, the type is a warm off-white, and there is no accent colour: the strongest thing on any screen is off-white ink, used for headings, typed text and the single primary action. Everything else steps down through warm greys. The world refuses the category default of a bordered card on grey with a coloured button and uppercase field labels.

What stands in that dark room is a bookshelf. Books stand on boards of dark marble wherever they appear (the shelf, a collection, a book's own page), an empty page is an empty board, and a broken, weathered marble column is the logo. At rest a board is nearly the colour of the room and its veins barely show; they light up near the mouse, or under a finger. The cloth covers are flat colour.

Density is low and the voice is quiet. A screen offers one thing to do, set in a narrow centred column with generous space above it; secondary text and inactive navigation sit back in warm grey until hovered or current. Depth comes from fill, never from lines or shadows: a field is a slightly lighter warm patch with no border, and focus is a halo, not an outline.

One family (Geist) in two weights carries the whole interface. Motion is short and rare: colour fades, a press that gives slightly, menus and panels that arrive from where they belong, and the light in the marble.

**Key Characteristics:**
- Warm near-black ground, warm off-white ink, warm grey for everything secondary.
- No hue in the interface chrome except danger red. The boards and book cloth are furniture, not chrome.
- Geist only, regular (400) and semibold (600).
- Filled, borderless fields with an 8px radius; the fill is the edge.
- Focus is a two-ring halo: ground colour, then warm grey.
- Flat: no shadows for elevation.

## Colors

A single warm neutral ramp from near-black to off-white, with red reserved for errors.

### Primary
- **Off-White Ink** (`accent`, same value as `text-strong`): the primary button fill, the current navigation item, the current tab and progress. It is the "accent" by brightness, not by hue. Hover lifts it to **Bright Ink** (`accent-hover`). Text on it is the ground colour (`accent-contrast`).

### Neutral
- **Warm Near-Black** (`bg`): the page ground everywhere, and the inner ring of the focus halo.
- **Warm Ash** (`surface`): field fills and raised controls; one step above the ground.
- **Lifted Ash** (`surface-hover`): hover and focus fill for fields and default buttons.
- **Sunken Ash** (`surface-sunken`): fills that sit between ground and surface, such as a text button's hover.
- **Hairline** (`border`): pane dividers in the admin dashboard. Not used on fields, buttons, menus or dialogs.
- **Strong Hairline** (`border-strong`): the edge of the chapter list panel.
- **Page Text** (`text`): running body text.
- **Off-White** (`text-strong`): headings, typed input text, the caret, the wordmark, emphasized links.
- **Warm Grey** (`text-muted`): field labels, hints, inactive navigation, icon buttons at rest, and the outer ring of the focus halo.
- **Ink Wash** (`selection`): text selection, off-white at 22% opacity.

### Shelf
- **Dark Marble** (`shelf-edge`, `shelf-face` and the `veins` picture, each with a `-lit` value where it needs one): the boards, drawn only by `ShelfBoard`. White at very low strength over the ground, so a board belongs to the page.
- **Column Marble** (`marble-light`, `marble-shade`, `marble-vein`): the broken column, drawn only by `ColumnMark`.
- **Book Cloth** (`cloth-1` to `cloth-8`: moss, ink blue, oxblood, ochre, slate, clay, teal, umber): the binding of a book with no cover image, chosen by its title. Lettering on it is `cover-text`, at least 5.6:1 on every cloth. Never used for controls or text.
- **Cover Edge** (`cover-edge`): a white hairline at 10% inside the edge of every cover, so dark art doesn't melt into the page.

### Danger
- **Signal Red** (`danger`): mixed into a destructive button's fill on hover.
- **Oxblood Wash** (`danger-bg`) with **Coral Text** (`danger-text`): the form error banner and the button that deletes, in a confirm dialog.

### Named Rules
**The No Hue Rule.** Interface chrome carries no colour except danger red. Marble and cloth belong to shelves and books only. Emphasis comes from brightness: off-white beats warm grey. Book covers and illustrations are content and keep their own colour.

**The Token-Only Rule.** Every colour is a CSS variable in `client/src/styles/tokens.scss`; no component stylesheet contains a hex value.

## Typography

**UI Font:** Geist (`@fontsource-variable/geist`, self-hosted), falling back to system-ui, -apple-system, Segoe UI, sans-serif.

**Character:** A plain, slightly technical grotesque used in only two weights. Hierarchy is made with size, weight and the off-white/warm-grey split, never with capitals or letter-spacing.

### Hierarchy
- **Headline** (600, 36px, line-height 1.1, -0.03em; 26px at 720px and below): the one page title (a book, a collection). The sign-in title is 30px (26px on phones), on the left edge of its form.
- **Title** (600, 18px, -0.01em; 17px at 720px and below): the "Athenaeum" wordmark in the header.
- **Body** (400, 16px, line-height 1.5): base text and input text. Input text is off-white.
- **Navigation** (400, 15px): header text links.
- **Label** (400, 14px): field labels in warm grey, sentence case; also the mode-switch line and the error banner.
- **Caption** (400, 13px): field hints ("At least 8 characters.").

### Named Rules
**The Two Weights Rule.** Geist at 400 and 600 only. Semibold marks the page title, the wordmark, the primary button label and an inline action link; everything else is regular.

**The Sentence Case Rule.** Labels, buttons and navigation are written in sentence case at normal tracking. No uppercase labels.

## Layout

Content sits in a centred wrapper of 1200px plus a 20px gutter on each side; the header is 80px tall (plus the top safe-area inset on installed phones) with the wordmark left, the search in the exact middle and actions right.

Task pages (sign in, sign up) use a single centred column at most 360px wide, optically centred in the space under the header: it fills the remaining viewport height minus 64px and adds 48px of bottom padding so it sits slightly above the true middle. At 560px and below the column starts near the top (32px down) instead, because the phone keyboard takes the lower half.

Spacing rhythm inside a form: 8px between a label and its field, 20px between fields, 12px extra above the submit button, 40px under the page title (32px on phones), 28px above the trailing line. Header actions are 28px apart (20px at 720px and below).

Breakpoints are max-width: 480, 560, 640 and 720px.

## Elevation & Depth

Ink is flat. Depth is tonal, one fill step at a time (ground, then ash, then lifted ash on hover or focus). Dialogs and the chapter drawer sit on a dark backdrop with no border and no shadow. The one soft shadow (`--float-shadow`, through the `floating` mixin) is for what opens on top of covers with no backdrop: menus and the upload panel.

### Shadow Vocabulary
- **Focus halo** (`--focus-ring`: 2px of ground colour, then 2px of warm grey): keyboard focus on buttons, links and icon buttons.
- **Field halo** (`--focus-ring-field`: 2px of ground colour, then a 1px warm grey hairline): keyboard focus on text fields, paired with the lifted fill.

### Named Rules
**The Fill Is the Edge Rule.** Fields have no border at rest; their lighter fill against the ground is the only boundary. A focused field gets a fill lift and a hairline halo, never a bright outline.

## Shapes

Gently rounded rectangles (8px) for fields, buttons and banners; small inner controls such as the password reveal button use 6px; book covers use 6px on the top corners only, because they always stand on a board. No pills and no decorative borders. The one round shape is a control drawn on top of a cover (the "…" menu button): a dark translucent disc reads on any cover art, where a rounded square would look like part of the picture. The account avatar is also round.

## Components

### Buttons
Quiet until it matters: one bright slab per screen.
- **Shape:** gently rounded (8px).
- **Primary:** off-white fill, near-black semibold label, 42px tall by default and 48px at the large size, full width in forms. Hover brightens the fill; the transition is 120ms.
- **Press:** every button shrinks to 97% while it is held (160ms, the `press` mixin).
- **Hover** styles always go through the `hover` mixin, so nothing stays lit after a tap on a touch screen.
- **Focus:** the two-ring focus halo.
- **Disabled:** 55% opacity, not-allowed cursor; the label changes to the pending text ("Logging in…").
- **Quiet:** a secondary action beside a heading or tabs ("+ Add book", "+ New collection"). Borderless and transparent, 36px tall, a 16px plus icon and a 14px warm grey label; hover fills it with warm ash and turns the label off-white. Beside the shelf tabs it is pulled out by its own padding so the label lines up with the grid edge. At 560px and below it shrinks to a 36px icon-only square on a faint ash fill (the label stays for screen readers).
- **Secondary:** warm ash fill, no border ("Cancel", "Clear search"). **Danger:** oxblood wash with coral text, only as the last button of a confirm dialog; on a page, "Delete" is a quiet button.
- **Text and icon variants** are used by the admin dashboard and small controls.

### Inputs / Fields
- **Style:** filled warm ash, no border, 8px radius, 48px tall, 16px side padding, 16px off-white text, off-white caret.
- **Label:** above the field, 14px warm grey, sentence case, 8px gap.
- **Hover:** fill lifts to lifted ash.
- **Focus:** lifted fill plus the hairline field halo (120ms).
- **Autofill:** repainted with an inset fill so browsers never tint the field blue or yellow.
- **Trailing control:** an optional icon button inside the right edge (the password show/hide eye), 34px square, warm grey turning off-white on hover; the input gains 52px of right padding.
- **Hint:** 13px warm grey below the field.

### Form Error
A single banner at the top of the form: oxblood wash, coral 14px text, 8px radius, 10px by 14px padding. Messages are plain sentences.

### Navigation
- **Header:** transparent bar on the ground; the column (24px) and the "Athenaeum" wordmark in off-white semibold, left. At 360px and below only the column shows, so the search keeps its room.
- **Signed-out links:** "Log in" and "Sign up" as plain 15px text, 28px apart; the current page is off-white, the other warm grey, hover goes to off-white.

- **Signed in:** a 40px search field (380px at most) in the exact middle of the header and a warm ash account circle at the right. At 720px and below the search fills the space between the logo and the account. The search and account are quiet so the books are the brightest thing on the page.

### Dialogs
A sunken ash panel, 12px radius, with an 18px semibold title. No border, rule or shadow. Focus starts on the first field, stays inside, and returns to the button that opened it. Deleting always goes through `ConfirmDialog`: the title asks ("Delete “Dune”?"), one line says what is lost, focus starts on Cancel, and errors show inside it. Dialogs rise 8px as they fade in (160ms).

### Empty states
Where books or collections will stand, the words stand on a bare full-width board (`EmptyState variant="shelf"`). A search with no matches is plain text with "Clear search". A page that doesn't exist shows the broken column.

### Column mark
A fluted marble column, broken off on a slant, chipped and cracked, with a fallen piece beside its base: 24px in the header, 88px above the sign-in form, 96px on the 404 page. The app icon is the same column on a dark tile. Decoration only, never a button.

### Marble board
One 14px board per shelf (`ShelfBoard`): a hairline top edge at 13% white, a face that fades out downwards and at both ends, and veins at 13% strength, so at rest it blends into the page. When the mouse comes within 130px, a 440px patch of the board around it lights up: the edge and veins brighten, stronger the closer it gets, following the mouse in 160ms and fading out in 450ms. On touch screens a tap or hold on the board (or within 48px) does the same and lingers 450ms. With reduced motion the whole board lights without anything moving. It is decoration: it never marks a state or takes a click.

### Reader
The page is the app's own ground, so opening a book doesn't change the room; text is a step softer than elsewhere (`#bfbcb6`, 9.7:1). Previous and next are two plain links on the text column's edges; while the controls are showing they sit in a strip of the page's colour that the text fades into. The chapter drawer is a full-height panel flush with the right edge, with the same plain rows as the book page's chapter list. It slides in from that edge in 280ms (`--ease-drawer`).

### Loading
Blank covers on a board for the shelf, a flat block for other pages, a small ring while checking the session. All of them wait 160ms before fading in, so quick loads never flash.

### Tabs
Where tabs are the page's title (the shelf's "Books · Collections"): 22px semibold words (19px at 560px and below), 28px apart, with no fill, rule or underline. The current tab is off-white and the others warm grey (hover lifts them to page text); a 14px regular warm grey count follows each label. The page's one action sits at the right end of the same row.

### Bookshelf
The shelf page's Books and Collections stand on boards, like a bookcase: as many full-width shelves as they need, each a marble board like the collection shelf's, running edge to edge even under a single book. Books fill equal columns with a 20px gap: six to a shelf on desktop (covers about 177 by 265px), then five, four, three, and two on phones. Collections are each only as wide as their own covers, always 36px apart (22px on phones), however many books they hold. Everything is at full brightness, because nothing is "open" here. On hover a cover steps forward (4% bigger, from its base). Dragging works as on the collection shelf, across shelves too; a dragged cover rises 10px and hides the titles it passes. The order choices ("My order", "Recent", "A–Z") are the plain segmented control above the books.

### Collection on the shelf
Its first four books standing together: the first in front at the size of a book on the Books tab (smaller on phones, so two collections fit on a shelf), the others behind it to the right, 22px apart, each 5% shorter and darker than the one before. An empty collection is one blank warm ash cover with a small icon. The name (two lines at most) and count hang under the board.

### Book card
A 2:3 cover, rounded 6px on top only because it stands on a board, then under the board the title (15px off-white, two lines at most), then the author in page text with, right-aligned in warm grey, a small filled pin on pinned books and the percentage read in tabular numerals. The cover carries no chips, labels or progress line: only the "…" menu disc top-right, shown on hover or focus (always on touch screens).

### Book page
Two columns, 220px and the rest, 48px apart, shared by everything above the chapters, so the title and the button start on one line. The cover stands in the left column on a short board of its own, as wide as the column. Beside it: the title (headline size, left-aligned), the author (18px page text), one 14px warm grey line of facts spaced 20px apart with no dots or rules ("5 of 26 chapters read", "56,815 words", "PDF"), the description cut to four lines with "Show more", then the chapter you're on above the off-white Continue button and a quiet download. That block ends level with the board or below it. At 720px and below the shelf shrinks to 112px beside the title and the rest runs full width.

### Chapter list
A framed panel, so it is clear where the list starts: sunken ash with a strong hairline, 12px radius, 24px of side padding, as wide as the page. One row of controls runs across the top: the search box (320px, "Search chapters") on the left; the filter and the sort button on the right. It has no visible heading, because the search names it. The row stays pinned to the top of the window while the list scrolls (not at 720px and below, where phones need the height); at 560px and below the search takes the full width with the options under it. Under it, plain rows with no rule or number: name in page text, words and minutes in warm grey tabular numerals. Read chapters drop to warm grey with a tick; the current one has a lifted ash fill. The box for marking a chapter read appears on hover or focus (always, at half strength, on touch screens). The filter is the plain segmented control: just words, brightness marking the pressed one. On phones names wrap to two lines, because names in a series often differ only at the end.

### Collection shelf
A collection's books are its tabs, drawn as covers (96 by 144px, rounded on top only) standing on one full-width marble board. The open book is at full brightness and 12% bigger, as if it stepped forward; the others sit back at 60%. Titles hang under the board in 13px warm grey, two lines at most, off-white for the open one. The shelf scrolls sideways and the board stays put. A dragged book lifts 10px off the board and follows the pointer exactly, while the others slide aside in 180ms. The order choices ("My order", "Date added", "A–Z") are a plain segmented control above it, left out when there is only one book. At 720px and below the covers are 76 by 114px.

### Mode Switch Line
One 14px line under the form, on its left edge: a warm grey question followed by an off-white semibold link ("New here? Create an account"), underlined only on hover with a 4px offset.

## Do's and Don'ts

### Do:
- **Do** take every colour from the CSS variables in `tokens.scss`.
- **Do** make the one primary action an off-white button with a near-black label; keep everything else in warm grey or off-white text.
- **Do** draw fields as borderless warm ash fills at 8px radius, with a plain sentence-case label above.
- **Do** show focus with the two-ring halo (ground, then warm grey).
- **Do** keep transitions short: colour and fill fades at 120ms, a press at 160ms, menus at 150ms, all with `--ease`. Every movement needs a reduced-motion version.
- **Do** give phones their own placement: start task columns near the top rather than centring under a keyboard.

### Don't:
- **Don't** introduce an accent hue; emphasis is brightness.
- **Don't** put a border or a bright outline on a text field.
- **Don't** use uppercase or letter-spaced labels.
- **Don't** add a third font weight or a second UI family.
- **Don't** use shadows to lift cards or dialogs.
- **Don't** put gradients on covers or panels, or make the marble brighter at rest: it should be found, not seen first.
- **Don't** use `window.confirm` or `window.alert`; use `ConfirmDialog`.
- **Don't** wrap a single-task form in a bordered card.
