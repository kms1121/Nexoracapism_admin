# Nexoracapism Admin

The website for the people who run Nexoracapism: reviews, moderation, money and platform rules. It is separate from the app and shares no code with it.

React 19, TypeScript and Vite. No UI library: the design system is in `src/styles` and `src/components`.

## Run with sample data

```bash
npm install
npm run sample
```

Open http://localhost:8082 and choose **Open with sample data**. Everything in it is made up, and changes are lost when you reload.

## Run with the real backend

The mobile app and this site use the same backend, so a decision here shows in the app at once.

1. In `nexoracapism_backend`, on the branch `admin-api`, add `ADMIN_ORIGINS=http://localhost:8082` to `.env`. Then run `make dev`.
2. Make yourself an admin there: `go run ./cmd/ops admin add you@example.com "Your Name"`. It asks for a password of at least 12 characters.
3. Here, copy `.env.example` to `.env`, then run `npm run dev` and sign in at http://localhost:8082.

**It needs two terminals.** The backend runs in one (`make dev`) and this site in the other (`npm run dev`). Docker Desktop must be open, because the database runs in it.

| If you see | Do this |
| --- | --- |
| "The backend isn't running" | Run `make dev` in `nexoracapism_backend`, then choose **Try again** |
| "Found another Vite dev process" | The site is already running. Open http://localhost:8082 |
| "Cannot connect to the Docker daemon" | Open Docker Desktop, wait until it is ready, then run `make dev` again |

| Command | Does |
| --- | --- |
| `npm test` | Checks money, the sample data, every list, the main decisions, and that the API address is the only setting |
| `npm run typecheck` | Checks the types |
| `npm run build` | Checks the types and builds into `dist` |

[docs/admin-api.md](docs/admin-api.md) describes every route. Reports and withdrawals are hidden until the backend and the app have them.

**Never put a key, password or token in this project.** Everything here reaches the browser. Keys belong in the backend.

## Where things are

| Folder | Holds |
| --- | --- |
| `src/screens` | One file per screen |
| `src/components` | Buttons, tables, charts, side panels, questions and the page frame |
| `src/styles/tokens.css` | Colours, sizes and spacing, light and dark |
| `src/api/types.ts` | Everything the API returns |
| `src/api/mock` | The sample data, and an in-browser copy of the API |
| `docs` | [Admin API](docs/admin-api.md) and [spec compared with the app](docs/spec-vs-build.md) |

The design system has its own page at `/design` when sample data is on.

## Rules for changes

- Money is counted in whole millionths of a coin (`src/lib/money.ts`), never in decimals.
- NxD is worth US$1. NxC has its own price. Never add them together.
- Referral commission and content earnings are separate. Never add them together.
- A rule nobody has settled gets the "Not decided yet" label. Don't make up a policy.
- Anything that changes an account, a post or money asks first.
