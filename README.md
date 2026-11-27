# Life Matters Pulse

Anonymous counts for a few small browser games and sites, such as "you are the 37th traveller to reach this era" or "12 people have visited today". It also gives the sites plain visitor numbers.

It runs as a Cloudflare Worker with a D1 database. There are no accounts, no cookies and no identifiers, and no personal data is stored.

## What is stored

- Nothing that identifies a visitor is kept in the browser or sent by it. Pages send only the site, the page path or an event key.
- The server recognises a visitor within one day by a hash of the address and browser, mixed with a secret salt and the date. The address itself is not stored, and the hash changes the next day.
- For each site and day, which daily hashes visited, so a visitor who comes back on the same day is counted once.
- Running totals for each site, page and event key. Site and page totals add up daily visitors, so a person who returns on another day counts again.
- For an event, the browser keeps the rank it was given, such as "the 37th", so the page can show it again without asking the server.

Requests from known crawlers are not counted. Each site accepts only its own origins and a fixed list of event keys, set in `src/sites.json`.

## Using it on a page

```html
<script src="https://pulse.lifematters.dev/pulse.js" data-site="care" defer></script>
```

The script records one visit to the current page and exposes `window.LMPulse`:

```js
const visit = await LMPulse.ready;                  // { today, visits }
const ev = await LMPulse.event('era:canton_1924');  // { rank, total, first }
const c = await LMPulse.count('era:canton_1924');   // { total }
```

To stop counting your own visits on a site, open any page of that site once with `?pulse=off` added to the address, for example `https://careforyou.dev/?pulse=off`. The browser remembers it for that site; `?pulse=on` turns counting back on. It is stored per site and per browser.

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
