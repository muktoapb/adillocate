# Build log

The whole process from start to finish, newest step last. Each step names what was built, what was decided and how it was checked. Times are Malaysian.

## Step 0. Starting point (23 Dec 2026)

- The repository was empty. The build plan, design guidelines and logos existed only on Mukto's computer. They are now in `plan.md`, `design.md` and `frontend/src/assets/logo/`.
- Mukto approved `design.md`, asked for everything to be finished the same day, and chose to host on their own Dokploy.
- Dokploy already handles HTTPS and domains, so the hand-managed VPS steps in section 9 of the plan are replaced. See `docs/deployment.md`.

## Step 1. Server foundation

- PostgreSQL tables from section 10 of the plan, with Alembic migrations.
- The database itself refuses to edit or delete scores, decisions and history. A trigger protects these tables, so even a mistake in the app cannot rewrite them.
- Sign-in with Argon2 password hashes and sessions kept in PostgreSQL. Failed sign-ins are counted in the database, so all server processes share the count.
- Each route checks the role, and each request checks its owner.

## Step 2. Requests, scoring, scenarios and approval (server)

- Every status change goes through one function that holds the lifecycle from section 5. Anything not listed there is refused.
- The formula uses exact decimal numbers.
- Urgent-first and balanced policies. The optimiser works in floating point, so every plan is checked again in whole sen. A plan that breaks a limit is ruled out and the optimiser runs again.
- When two plans have the same total priority, balanced takes the cheaper one.
- Approval locks the requests, checks that nothing has changed, and saves everything together or nothing.

## Step 3. Demo data and machine-learning code

- 120 invented requests in 12 invented neighbourhoods. They pass through the real lifecycle code, including two past budget rounds.
- 200 synthetic cases with five blank rating sheets, one per team member. The training command refuses to run until people have filled them in, because invented ratings would prove nothing.

## Step 4. Server tests

- 56 tests on PostgreSQL cover the server side of TC-01 to TC-14 and the extra server tests in section 16. They include two officers approving at once, a failure halfway through approval, 300 random budgets, and a check of the optimiser against every possible combination.
- The proposal's worked example gives exactly 80.50, 61.50, 68.75 and 149.25.
- **Bug found and fixed:** "start review" and "reopen" both lead to In review, so an officer could have reopened a scored request without a reason and kept its old score. Each action now names the one status it can start from, and a test covers it.

## Step 5. The 12 screens

- React and TypeScript, using only the names and values in `design.md`. Fonts are served by the app, so it works without internet.
- Amber appears only on system recommendations and the Decision pending status. Main buttons and recorded decisions are navy.
- Drafts are stored on the device at every change and sent to the server after a short pause. The device copy is removed only when the server has the same text, so a lost connection or an ended session loses nothing.
- After a session ends, the sign-in screen opens over the same address, so the person returns to the same page.

## Step 6. Containers and hosting

- Five containers: interface, server, database, a one-time database update, and nightly backups. Only the interface is reachable from outside.
- The interface container decides the visitor's address, so a browser cannot fake it to avoid the sign-in limit. This was tested.

## Step 7. Browser tests and screen checks

- The full journey from draft to approved scenario runs in a real browser, with refused files, missing reasons, a clarification and an adjusted priority on the way.
- Lost connections, a lost answer from the server and an ended session were each simulated. No draft was lost and no duplicate was made.
- **Bug found and fixed:** the dashboard totals were wider than a phone screen.

## Step 8. Speed, backup and restore

- 200 users on 10,000 requests: 95% of answers within 0.05 seconds, on the development machine.
- A backup was restored into an empty database and compared with the original.
- Results, limits and what is still unchecked are in `docs/test-report.md`.

## Step 9. Machine-learning result

- The team filled in all 250 ratings for the 200 cases.
- The model beat the formula on both measures and was repeatable, but missed the precision target (0.60 against 0.70), so it did not pass.
- The formula stays in use.
- The two test reviewers agreed only weakly (weighted kappa 0.18), so the comparison is uncertain.

## Step 10. A ready-made AI model through OpenRouter (31 Dec 2026)

- Mukto chose to use a ready-made model instead of training one, because the trained model missed its target. The app no longer shows the trained model's result. Its data, code and report stay as a record.
- Administrators have a new **Settings** page: an OpenRouter key, a model list, a box to type any other model, and a connection test.
- The default is `deepseek/deepseek-v4.1-flash-1214`, the cheaper of the two suggested. OpenRouter's price list on 31 December 2026 showed US$0.15 per million tokens (pieces of words) in and US$0.60 out, and double that during some weekday hours. Prices differ by provider. One question uses at most a few thousand tokens, so it costs less than one US cent.
- Officers can ask for an opinion on one request or on a whole page. The answer, its reason, the model and the time are kept permanently. **The formula still sets every score.**
- The key is encrypted with a value made from the database password, so a database backup alone does not reveal it. It is never shown again or written to the history. If the database password changes, the key must be pasted again.
- The app only uses providers that do not collect data. The sender, the neighbourhood's name, the reference, the cost and files are not sent. The title and description are sent unless an administrator turns that off.
- A request's own words could try to steer the model. The model is told to ignore that, and its opinion cannot change anything.
- `python -m ml.evaluate_openrouter` compares the chosen model with the team's 50 held-out cases, using the same measures as step 9.
- Checked with the real OpenRouter: the model list loads (399 models fit the answer format), both suggested models are on it, and a wrong key gives the right message.
- A real answer had to wait for Mukto's key; see step 11. The automatic tests use a stand-in.

## Step 11. DeepSeek compared with the team's ratings (31 Dec 2026)

- Mukto added an OpenRouter key. One real question worked, then the 50 held-out cases were each asked twice.
- DeepSeek V4.1 Flash missed both targets: precision in the top 10 was 0.50 (target 0.70) and rank correlation 0.60 (target 0.65).
- That is about the same as the formula (0.50 and 0.59), so there is no measured reason to replace it.
- It gave exactly the same score twice in only 36% of cases, though the order stayed similar (0.94).
- **The formula still sets every score.** The full result is in `docs/ai-evaluation-openrouter.md`.

## Step 12. DeepSeek sets the priority scores (31 Dec 2026)

- Mukto decided that DeepSeek V4.1 Flash should set the scores, although it did not pass the plan's decision rule in step 11. The reason: there is not enough data.
- **Settings** has a new choice, **What sets the priority score**: the AI model or the formula. It starts on the AI model.
- Each score is asked for once and then saved with the model's name, its reason and the time. It changes only when an officer scores the request again. This matters because the model rarely gives exactly the same number twice.
- The formula is still calculated each time and shown for comparison.
- If the model cannot answer, a new request gets the formula's score with a label that says why. A request that already has a score keeps it, along with any adjustment by an officer.
- Scores made with another method or model are marked out of date. Nothing is asked until an officer presses the button, which shows how many requests it will send.
- Requests are sent in groups of ten, and each group is saved before the next one starts.
- **Known risk:** the title and description are written by the person asking for funding, and could try to talk the model into a higher score. The model is told to ignore that, but this is not a guarantee. The officer sees the reason and the formula's score beside it, and still decides.

## Step 13. A redesign for phones and desktops (1 Jan 2027)

- Mukto asked for the app to look and work like a native app when installed, on phones and on computers, to be easier to use, and to have sorting. PR 1 was merged first.
- **One app, two layouts.** It is a web app that installs from the browser (a PWA). No separate Mac, Windows or phone program was made.
- **Phones:** tabs at the bottom, large titles that shrink on scrolling, sheets that can be pulled down, pull to refresh, a main button within reach of the thumb, and full-screen forms.
- **Desktop:** the window no longer scrolls as a page. A sidebar that can be narrowed, a toolbar, lists that fill the window, a menu for the account, and ⌘K or Ctrl+K to search for requests, pages and actions.
- **Sorting:** 12 orders in the request queue, 13 on Priorities and 6 on My requests, by menu or by pressing a heading. The dashboard, report, comparison and administration tables sort too. Past runs and the history stay newest first.
- **Easier to use:** status filters with counts, search and filters on Priorities, the number of waiting items on the first tab, progress steps on each request, and going back to the same place in a list.
- The rank on Priorities now always counts every scored request. Before, it was the row number.
- **Offline:** the app's own files are kept on the device, never answers from the server. It opens without a connection and says that it needs one.
- **Bugs found by the new tests and fixed:** an older stored copy of the app could be used after an update, the stored files could be ignored offline, and the printed report lost its headings after the first page.
- `design.md` is now version 2. Scoring, permissions and budget rules did not change.

## Step 14. The Cards look, with a town on the dashboard (1 Jan 2027)

- After trying step 13, Mukto asked for a "very modern UI, interactive and creative". Three clickable directions were made, and Mukto chose **Cards, with the City map**.
- **Every screen changed:** one bold colour behind white cards, very large type, round buttons, and pictures for each category. The desktop sidebar became a row along the top.
- **Priorities opens as cards.** Swipe right to add a request to your plan, left to leave it for later. Buttons, arrow keys and **Undo** do the same. A switch shows the earlier list, with its explanation beside it.
- **A swipe approves nothing.** In the sample the button said "Approve", but funding can only be approved by comparing and confirming a budget, and that rule did not change. The plan is kept in the browser tab, and **Plan a budget** opens Scenarios with only those requests.
- **The dashboard has a town.** Each neighbourhood is a block, and its height shows money requested, money approved, need or the number of requests. The tables with the same figures are still below it.
- While a representative writes a request on a computer, the card that officers will see fills in beside the form.
- `GET /priorities` now also returns each description, for the cards. Scoring, permissions and budget rules did not change.
- Narrowing the sidebar (⌘B) is gone, because there is no sidebar.
- `design.md` is now version 3.

## Step 15. Poppins (1 Jan 2027)

- Mukto asked for the Poppins font. It now sets every heading, number and text, from files kept in the app, so nothing loads from Google.
- Letter spacing, line heights and the text size in desktop tables were adjusted to it. Poppins is a little wider for text and narrower for headings than the font before it (Archivo).

## Step 16. Merged to main, ready for Dokploy (1 Jan 2027)

- Mukto approved the new design. PR 2 is merged into a new `main` branch, which is the one to deploy.
- Rehearsed a first deployment from `compose.yml` alone, behind a proxy with HTTPS: an empty database filled itself, sign-in gave a secure cookie, a backup was made and restored, and the data survived a redeployment.
- `docs/deployment.md` now matches Dokploy's current screens; its Isolated Deployments option has been retired.

## Step 17. Clean and minimal, with a sidebar (1 Jan 2027)

- After using the Cards look, Mukto asked for a clean, minimal design instead of a different background colour in different places, perhaps with a sidebar on desktop.
- **One white background on every screen.** The colour for each page and category is gone, with the category pictures. One dark blue from the logo marks actions and decisions, and amber is only the small spark beside what the system recommends.
- **The desktop sidebar is back**, now white. It narrows to icons with its button or ⌘B.
- **Calmer shapes and type:** thin borders, smaller corners and lighter Poppins headings. Status labels keep colour on the icon only.
- The swipe cards and the town stay, restyled. The score's four parts are four labelled bars instead of one bar in four colours.
- The live card beside the request form was removed, to keep the form simple.
- 30 screens were compared side by side, on phone and desktop sizes. Scoring, permissions and budget rules did not change.
- `design.md` is now version 4.

## What comes next

See `docs/status.md`. Add a new step here after each piece of work.
