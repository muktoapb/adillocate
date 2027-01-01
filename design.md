# Adillocate: design guidelines

**Product:** AI Community Resource Allocation System
**Version:** 4, 1 January 2027, one clean white look with a sidebar on desktop, asked for by Mukto after trying the coloured pages of version 3. The swipe cards and the town from version 3 stay.
**Used with:** `plan.md`, which covers features, data, security and build phases

Adillocate helps a municipality decide which community requests to fund. The interface should feel **clean, calm and answerable**: people can see what was recommended, what was decided and why.


The live design system still shows version 1: https://claude.ai/artifact/TR2ACZiF7K2TLzhESU1Ao2 (private until its owner shares it). Where the two differ, this file and `tokens.css` are right. Pictures of version 4 are in `docs/screens/`.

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

- **Amber** (`amber`) marks what the system recommends. It appears only as the spark icon and small dots.
- **Ink** (`navy`, the dark blue of the logo) marks what a person does or has decided: main buttons, the current page, the chosen option and recorded decisions.
- **Everything else is white or a light grey.** The background is the same on every page, for every role.

Never swap these roles. An amber approval button would suggest that the system makes the decision.

---

## 2. Name

- Write **Adillocate**: one word, capital A, no other capitals.
- In formal documents, write "Adillocate: AI Community Resource Allocation System" the first time.
- The name joins *adil* (Malay for "fair") and "allocate". It states an aim, not a result. Never write that the system "guarantees", "ensures" or "proves" fairness.
- Suggested tagline: "Every need, considered. Every decision, explained."

---

## 3. Logo

- Use the full logo for reports and slides, the wordmark at the top of the sidebar, in the phone bar and on sign-in, and the app icon for browser tabs, home screens and the Dock.
- Use the normal version on `surface`, and the reversed version on `navy`.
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

- **The background is white on every screen.** A page, category or role never gets a background colour of its own.
- `navy` is the only strong colour. Use it for the main action, selected filters, bars and progress.
- Grey (`hover`, `neutral-tint`) marks the current page, icon squares and recorded decisions. A selected row or option uses `blue-tint`, together with a tick, a ring or `aria-selected`.
- Status colours are used on the status icon only. The words stay `ink`.
- Never put `amber` text on white.
- There is one light theme. A dark theme is not part of this release.

### Colour list

| Token | Value | Use |
|---|---|---|
| `ground`, `surface` | `#FFFFFF` | The page, sidebar, panels, fields and dialogs. |
| `navy` | `#1C2C4D` | Main buttons, selected filters, bars, badges and anything a person has decided. White on top. |
| `navy-deep` | `#0F1A31` | Hover state of main buttons. |
| `on-navy` | `#FFFFFF` | Text and icons on navy. |
| `amber` | `#FBB141` | The logo amber. The spark and the system's dots in the history. Never text and never a button. |
| `blue` | `#2F6BB5` | The icon of Submitted and In review. |
| `blue-action` | `#1C2C4D` | Bars in charts. The same as navy. |
| `blue-tint` | `#EEF1F6` | The selected row or option. |
| `ink` | `#1A2338` | Headings and body text. |
| `ink-muted` | `#5B667A` | Secondary text. |
| `line` | `#E5E8EE` | Borders of panels and dividers. |
| `line-strong` | `#858FA1` | Borders of form fields; holds 3:1 on white. |
| `hover` | `#F5F6F9` | A row under the pointer, and recorded decisions. |
| `neutral-tint` | `#F1F3F6` | The current page, icon squares, chart tracks and disabled fields. |
| `success` | `#17694D` | The icon of Approved and of success notices. |
| `teal` | `#146A6A` | The icon of Validated. |
| `plum` | `#743A72` | The icon of Clarification requested. |
| `danger` | `#A83228` | The icon of Rejected, errors and destructive buttons. |

---

## 5. Typography

- **Poppins** for everything, chosen by Mukto. Headings, labels and key numbers are semi-bold (600), text is regular (400).
- Poppins has no equal-width figures, so digits in a column can be slightly out of line. Right-align numbers and show the same number of decimals.
- Use `page-title` once per page, `section-title` for panels, `body` for text and `caption` for details.
- Nothing is smaller than 14px, apart from the words under the phone tabs and the numbers in badges (12px, bold). Fields are never smaller than 16px, so phones do not zoom in.
- Use sentence case everywhere, including buttons and table headings. No all-capitals labels.
- Keep reading text below 75 characters a line.

### Text styles

| Style | Weight | Size / line height | Letter spacing | Use |
|---|---|---|---|---|
| `score` | 600 | 76px on desktop, 60px on phones | -0.04em | The score of the card in front. |
| `page-title` | 600 | 26px / 34px on desktop, 28px / 36px on phones | -0.015em | One per page. |
| `card-title` | 600 | 26px / 34px, 22px / 30px on phones | -0.005em | The request on a card. |
| `section-title` | 600 | 17px / 24px | -0.005em | Panel and section headings. |
| `figure` | 600 | 26px / 34px | -0.015em | One key number in a panel. |
| `body` | 400 | 16px / 25px | Normal | Default text and fields. Desktop table cells are 15px / 22px. |
| `body-strong` | 600 | 16px / 24px | Normal | Buttons, links, row titles and totals. |
| `label` | 600 | 15px / 20px | Normal | Field labels. Sentence case. |
| `caption` | 400 | 14px / 20px | Normal | Help text, times and versions. The smallest size allowed. |

---

## 6. Layout and spacing

- All spacing uses 4px steps, from `space-1` to `space-16`.
- **Desktop, from 900px:** a white sidebar on the left, 240px wide, holds the pages, search and the account. It can be narrowed to icons with its button or ⌘B, and is narrow by itself in small windows. The title and main action sit at the top of the page, and the area below scrolls by itself. Content is at most 1,280px wide.
- **Lists on desktop** fill the window from edge to edge, without a box around them: filters above, headings that stay in place, and the page count at the bottom. The list view of Priorities adds the explanation beside it.
- **Phones, below 900px:** one column, a large title that shrinks into the top bar, and tabs at the bottom. Design from 375px wide, with 16px margins.
- **Targets:** 44px on phones, and 48px for main actions. Desktop controls are 42px, chips 36px, because a pointer is more exact.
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

- Panels are white with a 1px `line` border and no shadow. Do not put a panel inside another panel.
- Only the swipe card in front has a soft shadow, because it can be moved. Menus, sheets and dialogs float with `shadow-overlay`.
- No gradients, glass effects or decorative stars.

| Token | Value | Use |
|---|---|---|
| `radius-sm` | `10px` | Buttons, fields, menus and small blocks. |
| `radius-md` | `14px` | Panels and tables. |
| `radius-lg` | `20px` | Dialogs, sheets and the swipe card. |
| `radius-full` | `999px` | Chips, badges and the values on the town. |
| `shadow-panel` | `none` | Panels have a border instead. |
| `shadow-overlay` | `0 12px 40px rgba(26,35,56,0.16)` | Menus, sheets and dialogs that float above the page. |

---

## 8. Icons

- Use **Lucide** icons, 18px with text and 24px alone, with a 2px line.
- The filled `sparkle` is reserved for system recommendations.
- Each request category has its own icon in a 40px light grey square. A new category gets a general icon until one is chosen in `Category.tsx`.
- Pair icons with words. An icon alone needs an accessible name and a tooltip.
- No emoji.

---

## 9. Charts

- Use a bar for amounts, one colour (`blue-action`) for one measure, and start at zero.
- Show several measures as separate labelled bars in the same colour, not as colours to look up in a legend.
- Label values directly and offer the same numbers as a table.
- No pie charts, 3D effects or double axes.

---

## 10. Motion

- Use motion only to show a change: 150ms for hover and focus, 200ms for menus and dialogs, 280ms for sheets.
- On phones, opening a page slides it in from the right by 32px and going back slides from the left (240ms). Changing tabs only fades. Desktop pages fade (140ms).
- All movement uses `ease`, which starts fast and settles gently.
- A card follows the finger or pointer, and shows **Add** or **Later** before it is let go.
- The blocks of the town grow over 620ms, one shortly after the other.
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
- Secondary buttons are white with a grey border. Danger is only for rejecting or deleting.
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
- There is no coloured background: only the icon has colour.
- Draft and Deferred are neutral: nothing is wrong, and Deferred can return to a later round.
- Status labels are not buttons.

| Status | Icon colour | Lucide icon |
|---|---|---|
| Draft | `ink-muted` | `pencil-line` |
| Submitted | `blue` | `send` |
| In review | `blue` | `eye` |
| Clarification requested | `plum` | `message-circle-question` |
| Validated | `teal` | `check` |
| Decision pending | `ink-muted` | `clock` |
| Approved | `success` | `circle-check` |
| Deferred | `ink-muted` | `circle-pause` |
| Rejected | `danger` | `circle-x` |

### Swipe cards

The first view of Priorities shows one scored request at a time, in the chosen order.

- Right, **Add to plan** or → puts the request in the officer's plan. Left, **Later** or ← leaves it. **Undo** takes back the last one.
- **A swipe never approves, scores or changes anything.** The plan is a list in this browser tab. **Plan a budget** opens Scenarios with only those requests included, and approval still needs a comparison, a reason and a confirmation.
- The score is the biggest thing on the card. On desktop the four parts of the score are beside it, as bars. On phones they are behind **Check the score or change it**, which also holds keeping, adjusting and rejecting.
- The same filters and orders work here as in the list. The **Cards** and **List** switch is always in the same place.

### The town

The dashboard's town has one block for each active neighbourhood. The chosen figure (money requested, money approved, need or number of requests) sets the height.

- Each block has its value on a button. Choosing one shows that area's figures beside the town.
- A flag marks an area with approved funding.
- The blocks are light grey and the chosen one is navy.
- It is a picture of the figures, not a map, and says so.

### Request table

The request table is the officer's main working view. The consumer provides the rows, sorting, filters and selected row.

- Put the plain title first and the reference below it.
- Right-align numbers so that costs can be compared.
- Put the unit in the heading, not in every cell.
- Selected rows use `blue-tint` as well as a ticked box or `aria-selected`.
- Load one page at a time and show the total number of results.
- Headings that can sort are buttons with arrows. The first press on a number sorts from the highest, on a name from A. The same orders are in a **Sort by** menu, which is the only control on phones.
- The rank on Priorities never changes with sorting, searching or filtering.
- The whole row is a target for the pointer. The arrow keys move between rows.
- On phones, show each row as a list item: icon, title, area, status, cost. The whole item is the link.
- Search, filters, order and page are kept in the address, and going back returns to the same place in the list.

### Score explanation

The score explanation shows a priority and every point behind it. The consumer provides the score, the four factors with their inputs, the version and the time.

- Each part has its own bar: the points it earned out of the most it can earn. The four add up to the score.
- Always write the points beside each bar.
- Say "contributed", never "caused". Always show the version and time.
- The block with the amber spark means "the system suggests". It never contains an approval button.

### Recommendation and officer decision

This pattern shows a system recommendation and a person's decision together. It is the most important rule in the interface: amber suggests, ink decides.

- Show both values. The original recommendation never disappears.
- A decision always shows the person, the time and the reason.
- Use the grey block only for decisions already recorded.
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
- Mark the current page with `aria-current="page"`: a light grey block in the sidebar, and behind the icon in the tabs.
- **Desktop:** the sidebar holds search, the links and, at the bottom, the account menu.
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

- The card with its buttons on the left, and the reasons and the plan on the right.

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
  --ground: #ffffff;
  --surface: #ffffff;
  --navy: #1c2c4d;
  --navy-deep: #0f1a31;
  --on-navy: #ffffff;
  --amber: #fbb141;
  --blue: #2f6bb5;
  --blue-action: #1c2c4d;
  --blue-tint: #eef1f6;
  --ink: #1a2338;
  --ink-muted: #5b667a;
  --line: #e5e8ee;
  --line-strong: #858fa1;
  --hover: #f5f6f9;
  --neutral-tint: #f1f3f6;
  --success: #17694d;
  --teal: #146a6a;
  --plum: #743a72;
  --danger: #a83228;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;
  --space-16: 64px;
  --radius-sm: 10px;
  --radius-md: 14px;
  --radius-lg: 20px;
  --radius-full: 999px;
  --shadow-panel: none;
  --shadow-overlay: 0 12px 40px rgba(26,35,56,0.16);
  --spring: cubic-bezier(0.2, 1.1, 0.4, 1);
  --ease: cubic-bezier(0.2, 0, 0, 1);
  --font-heading: "Poppins", "Avenir Next", "Segoe UI", Arial, sans-serif;
  --font-text: "Poppins", "Avenir Next", "Segoe UI", Arial, sans-serif;
}
```

The fonts are free (SIL Open Font License). Host them with the app so that it works without internet.
