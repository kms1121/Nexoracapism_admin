# Written spec and what is built

Checked on 2026-12-30 by reading the vault, the API and the app. Where the two differ, the admin site shows what the app really does and labels the rest **Not decided yet**. The owner decides which one is right.

## Where they differ

| Topic | The spec says | The app does |
| --- | --- | --- |
| Referrals | 5 people, each watching at least 120 minutes | 5 people who joined. After that, commission opens each day once everyone below the person has watched 120 **seconds** together. The day starts at midnight in Bangkok. |
| Deadline | There is one, but no length | None |
| Fee | US$2 a year | US$2 for each application, Personal and again Business. The upgrade never ends. |
| Rejected applications | Nothing about the fee | The fee is kept |
| Identity check | KYC and face verification | One live selfie, looked at by a person. No ID document and no automatic check. |
| Business | 3 to 10 unpaid samples and about 200 to 300 friends | One document, one portfolio link and a business name. Friends aren't checked. |
| Creator ads | Description, audience, dates and budget | Advertiser, title, link, one picture or video, and the price |
| Commission | Pending, then completed | Paid at once, so nothing is ever pending |
| Coins | USDT | NxD, worth US$1, and NxC, with a price an admin sets. Challenges are paid in NxC and pay out NxD. |
| Deposits | Listed for admins | People pay outside the app and send a photo. An admin approves it. |
| Withdrawals | Listed for admins | Not in the app or the API. No payment provider. |
| Suspending | Listed for admins | Works, on the backend branch `admin-api` |
| Reports | Listed for admins | Not in the app or the API |

## What the numbers mean

These follow from the current rules.

- **One reward is 0.00005 NxD**, so 20,000 finished ads earn 1 NxD.
- **A normal post must bring in at least 0.0001 NxD per finished ad** to pay both rewards. A challenge post needs 0.000167 NxD.
- **A US$10 challenge has a US$100 target.** At US$1 per ad it needs 143 viewers. At the test price of 0.002 NxD it needs 71,429 *different* people, because each person counts once per post.

So the ad supplier's price decides whether challenges can work. The Challenges and Platform rules screens work this out live, and warn when the rules would lose money.

## Decisions needed

1. What does one NxC really cost, and where do people pay? The price is US$1 and the addresses are examples until an admin sets them.
2. Is the US$2 yearly or once? Is it returned after a rejection?
3. What happens to a challenge's entry and pool when an admin removes its post?
4. Does a suspended or banned person keep earning, and can they withdraw? The site says their wallet and posts stay as they are.
5. What is the smallest withdrawal, and is there a fee?
6. Can every admin do everything, or are money and identity checks kept separate? There is one kind of admin now.
7. Who supplies the ads, and who handles withdrawals?
8. A lawyer should check paid entry with a larger reward, referral rewards, taking deposits by hand, a coin with its own price, and storing selfies, for each country.
