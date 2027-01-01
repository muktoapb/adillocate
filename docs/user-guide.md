# User guide

## Install it as an app

- **iPhone or iPad:** open the address in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** open it in Chrome and press **Install** on the card, or use the **Account** or **More** tab.
- **Computer:** in Chrome or Edge, open the account menu at the bottom left and choose **Install the app**. In Safari on a Mac, use **File**, **Add to Dock**.

Phones install it only from an address with HTTPS. On the computer that runs it, `http://localhost:8080` works too.

## Find and sort

- Press a column heading to sort by it, and again to turn the order round. **Sort by** has every order, also on phones.
- On a computer, ⌘K or Ctrl+K finds any request, page or action.
- On a phone, pull a list down to refresh it, and pull a sheet down to close it.

## Community representatives

1. **New request** opens a form with four steps: the need, its size and cost, files, and a final check.
2. The draft saves by itself. If the connection drops, your words stay on your device and are sent when it returns.
3. **Send request** gives you a reference number, such as R-1121. Details can no longer be changed after that.
4. If an officer has a question, it appears at the top of **My requests**. Your reply sends the request back for review.
5. The request page shows its history, the outcome and the reason. A deferred request can be considered later; you do not need to send it again.

## Council officers

1. **Request queue:** open a submitted request and choose **Start review**.
2. **Review:** confirm or correct the urgency, people and cost, and rate the feasibility. You can also ask a question or reject the request with a reason. The original values are kept.
3. **Priorities:** choose **Score validated requests**. Go through the cards: swipe right or press **Add to plan**, swipe left or press **Later**. This approves nothing; **Plan a budget** compares only the requests you picked. Choose **Check the score or change it** on a card, or a row in the **List** view, to see what set its score, the reason, and the formula's points. You can keep, adjust or reject the recommendation, always with a reason.
   The AI model or the formula sets the score, as chosen in Settings. If the AI model cannot answer, the formula is used and labelled. Scores marked out of date can be scored again with one button, which shows how many requests it covers.
   When the formula is chosen, **Ask the AI model** adds a second opinion that changes nothing.
4. **Scenarios:** enter a budget and compare options.
   - *Urgent-first* goes down the list by urgency and skips what no longer fits.
   - *Balanced* finds the highest total priority without giving one area more than its limit.
5. **Review for approval** lists what will be approved and deferred. You can reject an unselected request here. Enter a reason and choose **Approve scenario**. This cannot be undone.
6. **Dashboard** and **Report** show totals. Tap a block of the town to see that neighbourhood, and choose what its height shows. The report downloads as CSV or prints to PDF.

If something changed after you ran a scenario, approval stops and nothing is saved. Run it again.

"Need gap" on the dashboard marks an area with a need index of 60 or more whose share of approved funding is lower than its share of requested funding. It is a prompt to look closer, not proof of unfairness.

## Administrators

- **Users:** adding a user shows a temporary password once. They must change it at first sign-in.
- **Neighbourhoods and categories:** deactivate what is no longer used. Old requests keep it.
- **Scoring:** create a version with weights that total 100%, then choose **Use this version**. Old scores stay and are marked out of date.
- **Settings:** paste an OpenRouter API key, choose a model from the list or type its name, and save. **Test the connection** asks about an invented case. **What sets the priority score** switches between the AI model and the formula. Each question costs a very small amount of your OpenRouter credit. Untick **Send the title and description** if they could hold personal details.
- **History:** every administrative change, with its old and new values.

Administrators cannot see requests or approve funding, so control of the scoring stays separate from control of the money.

## Demo script

Reset the demo data first (see `README.md`). Use two browsers, or one normal and one private window.

1. Sign in as the representative and open `/priorities` to show that officer pages are blocked.
2. Send a drainage request and note the reference number.
3. As the officer, start the review and ask a question. As the representative, reply.
4. As the officer, start the review again, validate the request and score it.
5. Open its explanation. Try to adjust the priority without a reason: it is refused. Add a reason, and show that the original score remains.
6. In Scenarios, compare both policies with a budget of RM 400,000.
7. Approve an option, and show the receipt and the changed statuses.
8. Open the dashboard and download the report.
9. Show `docs/test-report.md` and, once the ratings are done, `docs/ai-evaluation.md`.
