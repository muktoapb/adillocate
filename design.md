# Adillocate: design guidelines

**Product:** AI Community Resource Allocation System
**Version:** 3, 1 January 2027, the Cards look with the town on the dashboard, chosen by Mukto from three directions. Version 1 was approved on 23 December 2026. Version 2 made the app work like an installed app; version 3 keeps that and changes the colours, type and shapes, and the way officers go through scored requests.
**Used with:** `plan.md`, which covers features, data, security and build phases

Adillocate helps a municipality decide which community requests to fund. The interface should feel **bold, playful and answerable**: people can see what was recommended, what was decided and why.


The live design system still shows version 1: https://claude.ai/artifact/TR2ACZiF7K2TLzhESU1Ao2 (private until its owner shares it). Where the two differ, this file and `tokens.css` are right. Pictures of version 3 are in `docs/screens/`.

Words in `code style`, such as `navy`, are the names of values listed in this file.

## Contents

1. [The main idea: amber suggests, ink decides](#1-the-main-idea-amber-suggests-ink-decides)
2. [Name](#2-name)
3. [Logo](#3-logo)
4. [Colour](#4-colour)
5. [Typography](#5-typography)
6. [Layout and spacing](#6-layout-and-spacing)
7. [Shape and depth](#7-shape-and-depth)
8. [Icons](#8-icons)
9. [Charts](#9-charts)
10. [Motion](#10-motion)
11. [Writing](#11-writing)
12. [Accessibility](#12-accessibility)
13. [States every screen needs](#13-states-every-screen-needs)
14. [Interface parts](#14-interface-parts)
15. [Example screens](#15-example-screens)
16. [CSS values](#16-css-values)

---

## 1. The main idea: amber suggests, ink decides

The logo already explains the product. The A shelters people, the orbit connects them, and the star is the system's intelligence.

- **Amber** (`amber`, `amber-tint`, `amber-ink`) marks what the system recommends, with the spark icon.
- **Ink** (`navy`, a near-black blue) marks what a person does or has decided: main buttons, the current page, the chosen option and recorded decisions.
- **The page colour** (`page`) says where you are or what kind of request you are looking at. It fills the whole window behind white cards.

Never swap these roles. An amber approval button would suggest that the system makes the decision.

---

## 2. Name

- Write **Adillocate**: one word, capital A, no other capitals.
- In formal documents, write "Adillocate: AI Community Resource Allocation System" the first time.
- The name joins *adil* (Malay for "fair") and "allocate". It states an aim, not a result. Never write that the system "guarantees", "ensures" or "proves" fairness.
- Suggested tagline: "Every need, considered. Every decision, explained."

---

## 3. Logo

- Use the full logo for reports and slides, the wordmark at the top of every page and on sign-in, and the app icon for browser tabs, home screens and the Dock.
- Use the normal version on `surface` and on every page colour, and the reversed version on `navy`.
- Keep clear space equal to the height of the star.
- Minimum widths: full logo 140px, wordmark 96px, symbol 40px.
- Do not recolour, stretch, tilt, outline or add effects.

### Logo files

Keep these in `frontend/src/assets/logo/`. Never redraw them.

- `adillocate-logo.png`: full logo for `surface` and `ground`.
- `adillocate-logo-reversed.png`: full logo for `navy`.
- `adillocate-mark.png`, `adillocate-mark-reversed.png`: the symbol alone, 48px or wider.
- `adillocate-wordmark.png`, `adillocate-wordmark-reversed.png`: the name alone, for headers.
- `adillocate-app-icon.png`: 512px square for browser tabs and home screens.

These are pixel images. For large printing, use a vector (SVG or PDF) version from the original logo file.

---

## 4. Colour

- One bold colour fills the page behind white cards. Text straight on the colour is always `ink`, never grey: `ink` passes 4.5:1 on all six.
- Each section has its own colour, and pages about one request take the colour of its category. The colours are in `frontend/src/tone.ts`.
- Colour never carries the meaning alone: the category is always written too.
- Never put `amber` text on white. Use `amber-ink` on `amber-tint`.
- Status colours belong to statuses. Always pair them with an icon and words.
- There is one light theme. A dark theme is not part of this release.

### Page colours

| Name | Value | Category | Sections |
|---|---|---|---|
| coral | `#FF8A5C` | Roads | My requests, Priorities, Settings |
| blue | `#6DB0FF` | Drainage | Request queue, Scoring |
| pink | `#FF9BC6` | Public facilities | Categories, account pages |
| violet | `#B9A3FF` | Accessibility | Scenarios, Users |
| green | `#55D6A0` | Community programmes | Report, Neighbourhoods |
| sky | `#8FD0F5` | Any category added later | Dashboard, History, sign-in |

`page-tint` is the page colour mixed into white (28%). It marks the selected row or option, together with a tick, a ring or `aria-selected`.

### Colour list

| Token | Value | Use |
|---|---|---|
| `ground` | `#F4F5F8` | Quiet blocks inside white panels. |
| `surface` | `#FFFFFF` | Panels, tables, form fields and dialogs. |
| `navy` | `#111A30` | Ink. Main buttons, the current page, selected controls and anything a person has decided. White on top. |
| `navy-deep` | `#000000` | Hover state of ink. |
| `navy-soft` | `#2B3554` | Dividers on ink. |
| `on-navy` | `#FFFFFF` | Main text and icons on navy, navy-deep and navy-soft. |
| `on-navy-muted` | `#C9D2E6` | Quieter text on navy. |
| `amber` | `#FBB141` | The logo amber. The spark icon and small marks for anything the system recommends. Never text on white (1.8:1) and never a button. |
| `amber-tint` | `#FEF0D6` | Background of recommendations and of the Decision pending status. |
| `amber-ink` | `#734700` | Text and icons on amber-tint. |
| `blue` | `#6594CD` | The logo blue. People and community illustration, decorative shapes. Not for text (3.2:1 on surface). |
| `blue-action` | `#2457A6` | Submitted and In review, and single-series charts. Not for links. |
| `blue-tint` | `#DFECFF` | Notices, Submitted and In review statuses. |
| `ink` | `#111A30` | All headings and body text, also on the page colours. |
| `ink-muted` | `#525C70` | Secondary text on white. On a page colour it becomes `ink`. |
| `line` | `#DFE3EA` | Dividers inside panels. |
| `line-strong` | `#737D91` | Borders of form fields; holds 3:1 on white. |
| `hover` | `#F6F7FA` | A table row or list item under the pointer. |
| `neutral-tint` | `#ECEEF3` | Draft and Deferred statuses, disabled fields, chart tracks. |
| `success` | `#17694D` | Approved. Text on success-tint and surface. |
| `success-tint` | `#DDF2E8` | Background for Approved. |
| `teal` | `#146A6A` | Validated. Text on teal-tint. |
| `teal-tint` | `#DDF1F1` | Background for Validated. |
| `plum` | `#743A72` | Clarification requested. Text on plum-tint. |
| `plum-tint` | `#F4E8F3` | Background for Clarification requested. |
| `danger` | `#A83228` | Rejected, errors and destructive buttons. Text on danger-tint and surface; white on top as a fill. |
| `danger-tint` | `#FBE7E4` | Background for errors and Rejected. |
| `chart-1` | `#2F619F` | First chart series; urgency in the score bar. |
| `chart-2` | `#C77A0A` | Second chart series; public impact in the score bar. |
| `chart-3` | `#0A9C7C` | Third chart series; area need in the score bar. |
| `chart-4` | `#7E3F98` | Fourth chart series; feasibility in the score bar. |

---

## 5. Typography

- **Poppins** for everything, chosen by Mukto. Headings and key numbers are extra bold (800), text is regular (400). Four weights are loaded: 400, 600, 700 and 800.
- Poppins has no equal-width figures, so digits in a column can be slightly out of line. Right-align numbers and show the same number of decimals.
- Use `page-title` once per page, `section-title` for panels, `body` for text and `caption` for details.
- Nothing is smaller than 14px, apart from the words under the phone tabs and the numbers in badges (12px, bold). Fields are never smaller than 16px, so phones do not zoom in.
- Use sentence case everywhere, including buttons and table headings. No all-capitals labels.
- Keep reading text below 75 characters a line.

### Text styles

| Style | Weight | Size / line height | Letter spacing | Use |
|---|---|---|---|---|
| `score` | 800 | 120px to 220px on desktop, 64px on a phone's card | -0.06em | The score of the card in front. |
| `page-title` | 800 | 28px to 40px on phones, 36px to 52px on desktop; 34px for titles over 32 letters | -0.02em | One per page. |
| `card-title` | 800 | 34px / 35px, 25px / 27px on phones | -0.02em | The request on a card. |
| `section-title` | 700 | 20px / 26px | -0.015em | Panel and section headings. |
| `figure` | 800 | 30px / 34px | -0.02em | One key number in a panel. |
| `body` | 400 | 16px / 24px | Normal | Default text and fields. Desktop table cells are 15px / 22px. |
| `body-strong` | 600 to 700 | 16px / 24px | Normal | Buttons, links, row titles and totals. |
| `label` | 600 | 15px / 20px | Normal | Field labels. Sentence case. |
| `caption` | 400 | 14px / 20px | Normal | Help text, times and versions. The smallest size allowed. |

---

## 6. Layout and spacing

- All spacing uses 4px steps, from `space-1` to `space-16`.
- **Desktop, from 900px:** the page fills the window and never scrolls as a whole. One row of pills along the top holds the pages, search and the account. The title and main action come next, and the area below scrolls by itself. Content is at most 1,400px wide.
- **Lists on desktop** fill the window in one white card: filters above it, headings that stay in place, and the page count at the bottom. The list view of Priorities adds the explanation beside it.
- **Phones, below 900px:** one column, a large title that shrinks into the top bar, and tabs at the bottom. Design from 375px wide, with 16px margins.
- **Targets:** 44px on phones, and 48px for main actions. Desktop controls are 44px, chips 38px, because a pointer is more exact.
- Keep clear of notches and home bars with `env(safe-area-inset-*)`.
- Align text left and numbers right. Centre only empty states and the sign-in page.
- Give each page one main action.

| Token | Value | Use |
|---|---|---|
| `space-1` | 4px | Icon to its text. |
| `space-2` | 8px | Between related items; inside status labels. |
| `space-3` | 12px | Field padding; between buttons. |
| `space-4` | 16px | Between form fields; panel padding on phones. |
| `space-6` | 24px | Panel padding on desktop; between panels. |
| `space-8` | 32px | Between page sections. |
| `space-12` | 48px | Top of a page; around empty states. |
| `space-16` | 64px | Sign-in and presentation layouts. |

---

## 7. Shape and depth

- Everything is round: pills for controls, big corners for cards.
- Panels are flat white on the page colour, without borders or shadows. Only menus, sheets and dialogs float, with `shadow-overlay`.
- Each category has its own flat picture (`Scene.tsx`), used on cards and at the top of a request. Pictures decorate and are hidden from screen readers.
- No gradients, glass effects or decorative stars.

| Token | Value | Use |
|---|---|---|
| `radius-sm` | `16px` | Fields and small blocks. |
| `radius-md` | `28px` | Panels and tables. |
| `radius-lg` | `36px` | Dialogs and sheets. The swipe card is 40px, 34px on phones. |
| `radius-full` | `999px` | Buttons, menus, filters, chips and status labels. |
| `shadow-panel` | `none` | Panels have no shadow; the page colour sets them apart. |
| `shadow-overlay` | `0 20px 60px rgba(17,26,48,0.28)` | Menus, sheets and dialogs that float above the page. |

---

## 8. Icons

- Use **Lucide** icons, 18px with text and 24px alone, with a 2px line.
- The filled `sparkle` is reserved for system recommendations.
- Each request category has its own icon in a 46px rounded square in its category colour. A new category gets a general icon until one is chosen in `Category.tsx`.
- Pair icons with words. An icon alone needs an accessible name and a tooltip.
- No emoji.

---

## 9. Charts

- Use a bar for amounts, one colour (`blue-action`) for one measure, and start at zero.
- Use `chart-1` to `chart-4` in that order for several series. They were checked for common colour blindness.
- Label values directly and offer the same numbers as a table.
- No pie charts, 3D effects or double axes.

---

## 10. Motion

- Use motion only to show a change: 150ms for hover and focus, 200ms for menus and dialogs, 280ms for sheets.
- On phones, opening a page slides it in from the right by 32px and going back slides from the left (240ms). Changing tabs only fades. Desktop pages fade (140ms).
- All movement uses `ease`, which starts fast and settles gently.
- Cards and buttons use `spring`, which overshoots a little. A card follows the finger or pointer, tilts, and shows **Add** or **Later** before it is let go.
- The page colour changes over 350ms, and the blocks of the town grow over 620ms, one shortly after the other.
- Nothing moves by itself. Loading under one second needs no animation.
- Turn movement off when the device asks for reduced motion.

---

## 11. Writing

- Use British spelling, short sentences and plain words. Address people as "you".
- Be warm with representatives and precise with officers. Never joke about a problem someone reported.

| Instead of | Write |
| --- | --- |
| Submit | Send request |
| Invalid input | Enter a cost of RM 0 or more. |
| The AI has decided | The system recommends |
| Fairest option | Balanced: no area above 40% of the budget |
| Error 409 | The cost of R-204 has changed. Run the scenario again. |
| Your request failed | Your request was deferred. It can be considered in a later round. |

**Formats:** RM 180,000; 23 Dec 2026, 11:42; scores with two decimals, such as 80.50; references such as R-101.

---

## 12. Accessibility

- Aim for WCAG 2.2 AA. Text needs 4.5:1 contrast; large text, borders and icons that carry meaning need 3:1.
- Every action works by keyboard, in reading order. Focus is a solid 3px `ink` ring.
- Everything a swipe does also has a button and a key. The town's figures are in the tables below it.
- Never use colour, hover or position as the only signal.
- Announce results and errors to screen readers.
- Pages work at 200% zoom without sideways scrolling, apart from wide tables.

---

## 13. States every screen needs

A normal, loading, empty, error, no-permission and success state. After signing in again, a person returns to the same page with their draft intact. A small notice states that the demonstration uses synthetic data.

---

## 14. Interface parts

### Button

A button starts one action and names it. The consumer provides the label, an optional Lucide icon and the action.

- One ink button per view: the main thing a person decides here. On phones it sits in a bar at the bottom, within reach of the thumb.
- Secondary buttons are white with an ink border. Danger is only for rejecting or deleting.
- Start with a verb and name the object: "Approve scenario", not "Submit" or "OK".
- Keep the button enabled when a form has errors, and explain the errors after it is pressed.
- Never make a button amber. Amber means the system is suggesting something.

### Form field

A field collects one piece of information with a visible label. The consumer provides the label, value, optional help text and any error.

- The label is always visible. Never use a placeholder instead of a label.
- Help text sits above the field, so it is read before typing.
- Check a field when the person leaves it, and clear the error as soon as it is fixed.
- An error says how to fix the problem, uses the alert icon and is linked with `aria-describedby`.
- Money shows RM in front. Fields are at least 44px high.
- Drafts save by themselves; show "Draft saved at 11:42".

### Status label

A status label shows where a request is in its lifecycle. The consumer provides one of the nine statuses, spelled exactly as shown.

- Always show the icon and the words. Colour alone is never enough.
- Decision pending is amber because a recommendation is waiting for a person.
- Draft and Deferred are neutral: nothing is wrong, and Deferred can return to a later round.
- Status labels are not buttons.

| Status | Text | Background | Lucide icon |
|---|---|---|---|
| Draft | `ink-muted` | `neutral-tint` | `pencil-line` |
| Submitted | `blue-action` | `blue-tint` | `send` |
| In review | `blue-action` | `blue-tint` | `eye` |
| Clarification requested | `plum` | `plum-tint` | `message-circle-question` |
| Validated | `teal` | `teal-tint` | `check` |
| Decision pending | `amber-ink` | `amber-tint` | `clock` |
| Approved | `success` | `success-tint` | `circle-check` |
| Deferred | `ink-muted` | `neutral-tint` | `circle-pause` |
| Rejected | `danger` | `danger-tint` | `circle-x` |

### Swipe cards

The first view of Priorities shows one scored request at a time, in the chosen order.

- Right, **Add to plan** or → puts the request in the officer's plan. Left, **Later** or ← leaves it. **Undo** takes back the last one.
- **A swipe never approves, scores or changes anything.** The plan is a list in this browser tab. **Plan a budget** opens Scenarios with only those requests included, and approval still needs a comparison, a reason and a confirmation.
- The score is the biggest thing on the page. Beside it, four blocks sized by points show why. On phones they are behind **Check the score or change it**, which also holds keeping, adjusting and rejecting.
- The same filters and orders work here as in the list. The **Cards** and **List** switch is always in the same place.

### The town

The dashboard's town has one block for each active neighbourhood. The chosen figure (money requested, money approved, need or number of requests) sets the height.

- Each block has its value on a button. Choosing one shows that area's figures beside the town.
- A flag marks an area with approved funding.
- It is a picture of the figures, not a map, and says so.

### Request table

The request table is the officer's main working view. The consumer provides the rows, sorting, filters and selected row.

- Put the plain title first and the reference below it.
- Right-align numbers so that costs can be compared.
- Put the unit in the heading, not in every cell.
- Selected rows use `page-tint` as well as a ticked box or `aria-selected`.
- Load one page at a time and show the total number of results.
- Headings that can sort are buttons with arrows. The first press on a number sorts from the highest, on a name from A. The same orders are in a **Sort by** menu, which is the only control on phones.
- The rank on Priorities never changes with sorting, searching or filtering.
- The whole row is a target for the pointer. The arrow keys move between rows.
- On phones, show each row as a list item: icon, title, area, status, cost. The whole item is the link.
- Search, filters, order and page are kept in the address, and going back returns to the same place in the list.

### Score explanation

The score explanation shows a priority and every point behind it. The consumer provides the score, the four factors with their inputs, the version and the time.

- The four parts add up to the score. The grey track is the rest of the 100 points.
- Factor colours never change: urgency `chart-1`, impact `chart-2`, need `chart-3`, feasibility `chart-4`.
- Always list the factors and points as text below the bar.
- Say "contributed", never "caused". Always show the version and time.
- The amber block with the spark means "the system suggests". It never contains an approval button.

### Recommendation and officer decision

This pattern shows a system recommendation and a person's decision together. It is the most important rule in the interface: amber suggests, ink decides.

- Show both values. The original recommendation never disappears.
- A decision always shows the person, the time and the reason.
- Use ink blocks only for decisions already recorded.
- Before approving a scenario, list what will be approved, deferred and rejected.

### Scenario comparison

The scenario comparison puts funding options side by side for the same budget and requests. The consumer provides the totals, area shares and funded requests for each option.

- Keep the same facts in the same order in every column.
- Use one bar colour for area shares, always with the percentage.
- Never mark an option as "best" or "fair". Explain each policy in one sentence and let the officer choose.
- If nothing fits the budget, say so in place of the results.
- On phones, stack the options and keep the names visible.

### Notice

A notice reports a result, a problem or something to know. The consumer provides the message and its type.

- Say what happened first, then what to do next.
- Place it near the action that caused it. Errors stay until they are resolved.
- Use `role="status"` for success and `role="alert"` for errors.
- Never show technical details. Give a support reference instead.

### Timeline

The timeline is the permanent history of a request. The consumer provides events in date order.

- Ink dots are things people did; amber dots are things the system did. The text also says which.
- Name the person and give the full date and time.
- Events cannot be edited or removed.
- Representatives see officer actions but not private officer details.

### Empty state

An empty state explains why a page has nothing on it and offers the next step. The consumer provides the title, one sentence and one action.

- "No requests yet" and "No results for these filters" are different messages. The second offers "Clear filters".
- The people shapes come from the logo. Use them only on first-use screens, not for errors.

### Navigation

The consumer provides the links allowed for the person's role and the current page.

- Show only pages the person may open. The server still checks every request.
- Mark the current page with `aria-current="page"`: an ink pill on desktop, and behind the icon in the tabs.
- **Desktop:** the top row holds the links, search and the account menu.
- **Phones:** three to five tabs. Less frequent pages and the account are under the last tab. A page above the tabs, such as one request or a form, hides them and has a Back button.
- One badge, on the first link, counts what waits for this person: new requests for officers, questions for representatives.

### Sheet and dialog

One part with two shapes. The consumer provides the title and the content.

- **Phones:** a sheet that rises from the bottom. It closes with its button, by pulling it down, or with the phone's own back action.
- **Desktop:** a dialog in the middle of the window, closed with Esc.
- Filters and the explanation of a score use a sheet on phones. Choosing from a list uses the phone's own picker.

### Search from anywhere

⌘K or Ctrl+K opens one box that finds requests, pages and actions. The arrow keys and Enter work throughout. Shortcuts always use ⌘, Ctrl or Esc, so they never act while someone types, and all of them are listed under the account menu.

### Progress of a request

Four steps, Sent, In review, Checked and Decision, show how far a request has come. The status label beside the title stays the exact answer.

### Installed app

- The app offers to install itself in a small card on a phone's first screen, and in the account menu. Closing the card keeps it closed.
- Without a connection it opens to a screen that says so. No request or personal data is stored on the device, apart from a representative's unsent drafts.
- "A new version is ready" waits for the person to press **Update**.

---

## 15. Example screens

### Priorities, officer, desktop

An example officer screen (UI-07) that shows how the parts fit together. Use it as the reference for desktop layout.

- The score on the left, the card in the middle, the reasons on the right, and the buttons below the card.
- The whole page takes the colour of the request's category.

### My requests, representative, phone

An example phone screen for community representatives (UI-02). Use it as the reference for narrow layouts.

- One column, 16px margins, and tabs at the bottom.
- Anything waiting for the person comes before the list.
- Each request is one large link with its title, reference, date and status.

---

## 16. CSS values

Copy this into `frontend/src/styles/tokens.css`. Components use these names and never raw values.

```css
:root {
  --ground: #f4f5f8;
  --surface: #ffffff;
  --navy: #111a30;
  --navy-deep: #000000;
  --navy-soft: #2b3554;
  --on-navy: #ffffff;
  --on-navy-muted: #c9d2e6;
  --amber: #fbb141;
  --amber-tint: #fef0d6;
  --amber-ink: #734700;
  --blue: #6594cd;
  --blue-action: #2457a6;
  --blue-tint: #dfecff;
  --ink: #111a30;
  --ink-muted: #525c70;
  --line: #dfe3ea;
  --line-strong: #737d91;
  --hover: #f6f7fa;
  --neutral-tint: #eceef3;
  --success: #17694d;
  --success-tint: #ddf2e8;
  --teal: #146a6a;
  --teal-tint: #ddf1f1;
  --plum: #743a72;
  --plum-tint: #f4e8f3;
  --danger: #a83228;
  --danger-tint: #fbe7e4;
  --chart-1: #2f619f;
  --chart-2: #c77a0a;
  --chart-3: #0a9c7c;
  --chart-4: #7e3f98;
  --page: #ff9bc6;
  --page-tint: color-mix(in srgb, var(--page) 28%, white);
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;
  --space-16: 64px;
  --radius-sm: 16px;
  --radius-md: 28px;
  --radius-lg: 36px;
  --radius-full: 999px;
  --shadow-panel: none;
  --shadow-overlay: 0 20px 60px rgba(17,26,48,0.28);
  --spring: cubic-bezier(0.2, 1.3, 0.4, 1);
  --ease: cubic-bezier(0.2, 0, 0, 1);
  --font-heading: "Poppins", "Avenir Next", "Segoe UI", Arial, sans-serif;
  --font-text: "Poppins", "Avenir Next", "Segoe UI", Arial, sans-serif;
}
```

The fonts are free (SIL Open Font License). Host them with the app so that it works without internet.
