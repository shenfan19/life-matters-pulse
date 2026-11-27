# Life Matters Pulse

Anonymous counts for a few small browser games and sites, such as "you are the 37th traveller to reach this era" or "12 people have visited today". It also gives the sites plain visitor numbers.

It runs as a Cloudflare Worker with a D1 database. There are no accounts and no cookies, and no personal data is stored.

## What is stored

- A random id that the browser keeps in `localStorage`. The server stores only a salted hash of it, never the id itself.
- For each site and day, which hashed ids visited, so a visitor who comes back on the same day is counted once.
- For each site, page or event key, how many distinct hashed ids have reached it, and the rank each one was given the first time.

IP addresses are not stored. Requests from known crawlers are not counted. Each site accepts only its own origins and a fixed list of event keys, set in `src/sites.json`.

## Using it on a page

```html
<script src="https://pulse.lifematters.dev/pulse.js" data-site="care" defer></script>
```

The script records one visit to the current page and exposes `window.LMPulse`:

```js
const visit = await LMPulse.ready;            // { visitors, rank, page, page_visitors, page_rank }
const ev = await LMPulse.event('era:canton_1924');  // { total, rank, first }
const c = await LMPulse.count('era:canton_1924');   // { total }
```

Every call resolves to `null` when the service cannot be reached, so a page should treat the numbers as optional. Add `data-auto="false"` to the script tag to skip the automatic visit.

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /pulse.js` | The browser script |
| `POST /v1/hit` | Record a visit to a page |
| `POST /v1/event` | Record that a visitor reached an event key |
| `GET /v1/count?site=&key=` | Read the total for a key |
| `GET /admin?token=` | Summary page, needs the admin token |

## Running it

```bash
npx wrangler d1 create life-matters-pulse        # put the id into wrangler.jsonc
npx wrangler d1 execute life-matters-pulse --remote --file=schema.sql
npx wrangler secret put HASH_SALT
npx wrangler secret put ADMIN_TOKEN
npx wrangler deploy
```

For local testing, put `HASH_SALT` and `ADMIN_TOKEN` in `.dev.vars`, run `npx wrangler d1 execute life-matters-pulse --local --file=schema.sql`, then `npx wrangler dev --local`.

## Acknowledgments

This project was developed with AI coding assistance for code generation, automated testing, and documentation.

## License

MIT · Copyright (c) 2026 Fan Shen
