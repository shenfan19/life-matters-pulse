# Life Matters Pulse

Anonymous daily visitor counts for a few small browser games and sites.

It runs as a Cloudflare Worker with a D1 database. There are no accounts, no cookies and no identifiers, and no personal data is stored.

## What is stored

- Nothing that identifies a visitor is kept in the browser or sent by it. Pages send only the site name.
- The server recognises a visitor within one day by a hash of the address and browser, mixed with a secret salt and the date. The address itself is not stored, and the hash changes the next day.
- For each site and day, which daily hashes visited, so a visitor who comes back on the same day is counted once. These hashes are kept for today and yesterday only and deleted by a daily scheduled job.
- For each site and day, the number of distinct visitors. This is all that is kept of past days.
- A running total for each site that adds up daily visitors, so a person who returns on another day counts again.

Requests from known crawlers are not counted. Each site accepts only its own origins, set in `src/sites.json`.

## Using it on a page

```html
<script src="https://pulse.lifematters.dev/pulse.js" data-site="family" defer></script>
```

The script records one visit to the site and shows nothing on the page.

To stop counting your own visits on a site, open any page of that site once with `?pulse=off` added to the address, for example `https://family.careforyou.dev/?pulse=off`. Opening a page with `?devtools`, the developer view of the games, does the same. The browser remembers it for that site; `?pulse=on` turns counting back on. It is stored per site and per browser.

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /pulse.js` | The browser script |
| `POST /v1/hit` | Record a visit to a site |
| `GET /admin?token=` | Summary page, needs the admin token: a line chart and a table of distinct visitors by day, week, month or year, per site and all sites together |

## Running it

```bash
npx wrangler d1 create life-matters-pulse        # put the id into wrangler.jsonc
npx wrangler d1 execute life-matters-pulse --remote --file=schema.sql
npx wrangler secret put HASH_SALT
npx wrangler secret put ADMIN_TOKEN
npx wrangler deploy
```

After the first setup, the Worker builds from this repository with Cloudflare Workers Builds on every push to `main`; the deploy command is `npx wrangler deploy`.

For local testing, put `HASH_SALT` and `ADMIN_TOKEN` in `.dev.vars`, run `npx wrangler d1 execute life-matters-pulse --local --file=schema.sql`, then `npx wrangler dev --local`.

## Acknowledgments

This project was developed with AI coding assistance for code generation, automated testing, and documentation.

## License

MIT · Copyright (c) 2026 Fan Shen
