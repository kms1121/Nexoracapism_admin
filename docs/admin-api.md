# Admin API

The admin site and the mobile app meet in one place: `nexoracapism_backend`. The admin routes are on its branch **`admin-api`**, in `internal/app/admin*.go`, with the tables in `migrations/0005_admin.sql`. Until that branch is merged, `main` has no admin routes.

- **Exact shapes** of every answer: [`src/api/types.ts`](../src/api/types.ts).
- **Sample version** of every route, for work without a backend: [`src/api/mock/server.ts`](../src/api/mock/server.ts).
- **To connect:** set `VITE_API_URL` in `.env`. The backend must list this site in `ADMIN_ORIGINS`.

`GET /v1/admin/me` answers with `not_ready`, a list of parts the app can't do yet. It says `reports` and `withdrawals` today, so the site hides them. Take a name off the list when the backend supports it, and the site shows it again.

## Security

1. **Every key stays in the backend**: payments, SMS, ad supplier, storage, media signing, Google secret. The site's only setting is the API address, and a test fails if another one is added. Everything in a website's code can be read by anyone.
2. **Admins are not app users.** They have their own table and their own cookie, `nx_admin`: `HttpOnly`, `SameSite=Strict`, `Path=/v1/admin`, `Secure` outside local work, 12 hours. An app session never opens the admin site, and there is no sign-up route.
3. **Every route except sign-in checks the admin session**, in one place, before anything else runs.
4. **Requests need the header `X-Client: admin`** and must come from an address in `ADMIN_ORIGINS`. Other websites can't use an admin's cookie.
5. **Sign-in attempts are limited**, and a wrong email and a wrong password get the same answer.
6. **Selfies, business proof and payment photos** go only to a signed-in admin, with `Cache-Control: no-store`, and `admin_document_views` keeps who opened which one.
7. **Every decision is logged** in `admin_actions` with the admin, the time and the reason, in the same transaction as the change.

Still needed before launch: a second sign-in step, such as an authenticator app or passkey.

## Conventions

The same as the rest of the API:

- Money is a decimal string. `coin` says which one: `nxd` (1 NxD is US$1) or `nxc` (has its own price). The two are **never added together**. Times are ISO, percentages are `bps` (3000 is 30%).
- Errors are `{"error": {"code", "message"}}`. The site shows `message` as it is, so write it for people.

| Code | Status | When |
| --- | --- | --- |
| `signed_out` | 401 | No session, or it ended. The site shows the sign-in page. |
| `invalid` | 400 | Bad input, or a reason shorter than 5 characters where one is needed |
| `not_found` | 404 | |
| `already_done` | 409 | Another admin decided or saved first |
| `wrong_login` | 401 | Wrong email or password |
| `slow_down` | 429 | Too many attempts |
| `wrong_site` | 403 | The request didn't come from the admin site |

- Lists take `page` (from 1) and return `{items, total, page, page_size}`, 20 at a time.
- `q` finds people by part of their name, username, email or phone.
- `days` is 1 to 120, today included. `utc_offset` is the admin's time zone in minutes, as in `/v1/wallet`. Every day in the range gets a row, even an empty one.
- Changes return 204 or the new object. The site reloads what it shows afterwards.

## Sign-in

| Route | Notes |
| --- | --- |
| `POST /v1/admin/login` | `{email, password}` → `Admin`, and sets the cookie |
| `POST /v1/admin/logout` | Ends the session in the database, not only the cookie |
| `GET /v1/admin/me` | → `Admin`, or 401 |

## Overview

| Route | Notes |
| --- | --- |
| `GET /v1/admin/queues` | `{queues: Queue[]}`: `deposits`, `kyc`, `business`, `ads`, and later `reports` and `withdrawals`, each with a count and the oldest date. Every page asks for it, so keep it fast. |
| `GET /v1/admin/overview` | `days`. → `Overview`. `new_before` and `before` count the same number of days just before. |

## People

| Route | Notes |
| --- | --- |
| `GET /v1/admin/users` | `q`, `plan`, `status`. Newest first. → `Page<UserRow>` |
| `GET /v1/admin/users/{id}` | → `UserDetail`, with the last 8 ledger entries |
| `POST /v1/admin/users/{id}/status` | `{status, reason}`: `active`, `suspended` or `banned`. A reason is needed except for `active`. The person is signed out at once and can't sign in until restored. |
| `GET /v1/admin/applications` | `plan`, `status`, `q`. Waiting ones oldest first, others newest first. → `Page<Application>` |
| `GET /v1/admin/applications/{id}` | → `ApplicationDetail`. `document.url` follows rule 6 above. |
| `POST /v1/admin/applications/{id}/review` | `{decision, note}`: `approve` or `reject` |
| `GET /v1/admin/referrals` | `q`, `state`: `open` (earning today), `closed` or `flagged`. People with signals first. → `Page<Referrer>` |
| `GET /v1/admin/referrals/{id}` | `id` is the referrer. → `ReferralDetail` |

Private photos and files come from `/v1/admin/documents/{id}`. The links are in the answers above.

**Signals** point an admin at possible fake accounts. They block nobody. `burst`: 5 or more joined within an hour. `not_set_up`: more than half of at least 5 never set up a profile. `no_watching`: more than 70% of at least 5 watched under a minute. The limits are a starting guess.

## Content

| Route | Notes |
| --- | --- |
| `GET /v1/admin/posts` | `state`: `live`, `removed`, and later `reported`; `format`, `q`. → `Page<PostRow>` |
| `GET /v1/admin/posts/{id}` | → `PostDetail`, with its reports |
| `POST /v1/admin/posts/{id}/remove` | `{reason}`. Hides the post in the app. The author's own delete is kept apart, in `posts.deleted_at`. |
| `POST /v1/admin/posts/{id}/restore` | Puts it back |
| `POST /v1/admin/posts/{id}/dismiss-reports` | **Not built.** Keeps the post and closes its reports. |
| `GET /v1/admin/challenges` | `status`, `q`. → `Challenges`. `average_ad` is the income per finished ad over 30 days. |

## Ads and subscriptions

| Route | Notes |
| --- | --- |
| `GET /v1/admin/creator-ads` | `status`, `q`. Waiting first. → `Page<CreatorAd>` |
| `GET /v1/admin/creator-ads/{id}` | → `CreatorAd` |
| `POST /v1/admin/creator-ads/{id}/review` | `{decision, note}` |
| `GET /v1/admin/ads` | `days`. → `AdSummary`: fees, income and the ads shown in the app |
| `POST /v1/admin/ads/{id}/active` | `{active}`. Pauses or shows an ad. |
| `GET /v1/admin/channels` | `q`. → `Channels` |
| `GET /v1/admin/channels/{id}` | → `ChannelDetail`. Take what each person paid from the ledger. |

## Money

| Route | Notes |
| --- | --- |
| `GET /v1/admin/deposits` | `status`, `coin`, `q`. Waiting ones oldest first. → `Page<Deposit>` |
| `GET /v1/admin/deposits/{id}` | → `DepositDetail`: the payment photo, both balances, where to pay, and earlier deposits |
| `POST /v1/admin/deposits/{id}/review` | `{decision, note}`. Approving adds the coin to the wallet, once. The person gets a notification either way, and reads the note after a rejection. |
| `GET /v1/admin/coins` | → `Coins`: the NxC price, the challenge limits and the places to pay |
| `PUT /v1/admin/coins/price` | `{price, seen}`. `seen` is the price the admin was looking at. If it changed since, the answer is 409. |
| `POST /v1/admin/payment-options` | A form: `coin`, `label`, `account_name`, `address`, and an optional QR picture in `file` |
| `POST /v1/admin/payment-options/{id}/remove` | The app stops showing it |
| `GET /v1/admin/rewards` | `kind`: `referral_reward` or `post_reward`; `days`, `q`. → `Rewards`. The two are never added together. |
| `GET /v1/admin/finance` | `days`. → `Finance`. `balanced` is true when NxD and NxC each add up to zero. |
| `GET /v1/admin/transactions` | `type`, `coin`, `q`. → `Page<Entry>` |
| `GET /v1/admin/transactions/{id}` | → `Transaction`, both sides |
| `GET /v1/admin/payouts` | **Not built.** Withdrawals: `status`, `q`. → `Page<Payout>` |
| `POST /v1/admin/payouts/{id}/review` | **Not built.** `{decision, note}`. Rejecting returns the whole amount, once. |

## Rules

| Route | Notes |
| --- | --- |
| `GET /v1/admin/settings` | → `Settings` |
| `PUT /v1/admin/settings` | `{rules, drafts, seen}`. `seen` is the `updated_at` the admin was looking at. If someone saved since, the answer is 409. The backend checks every value and writes the old and new ones in the log. |

`rules` are what the app follows. `drafts` are values nobody has settled. They are kept, and the app doesn't act on them.

## What is left

| For | Missing now |
| --- | --- |
| Reports | A table, a report button in the app, and the routes marked above |
| Withdrawals | A payment provider, a request screen in the app, and a holding account. The money should leave the wallet when the person **asks**. Otherwise they can spend it while it waits. |
| Creator ads | Description, audience, and start and end date |
| Referral deadline and other drafts | A decision by the owner |
