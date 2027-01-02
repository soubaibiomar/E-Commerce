# ZeyTech

A prototype online shop for electronics in Casablanca, with a fictional brand and sample products. It is a personal project, not a production system, and it does not ship anything.

![Product wall](docs/storefront/wall.webp)

| Zoom on a product | Catalogue | Compare |
|---|---|---|
| ![Zoom](docs/storefront/product-zoom.webp) | ![Catalogue](docs/storefront/catalogue.webp) | ![Compare](docs/storefront/compare.webp) |

## Run it

You need Docker with Compose, and Node.js 22 or later for the setup script.

Once, to create `.env` with random secrets:

```bash
git clone https://github.com/soubaibiomar/E-Commerce.git
cd E-Commerce
node scripts/init-env.mjs
```

Then this starts the shop, the database and n8n:

```bash
docker compose up -d --build --wait
```

Open <http://localhost:3000>. The first start takes a few minutes while the database is filled. If a port is taken, change it in `.env` and run the command again.

If you ran an older version of this project, its database volume is missing newer columns. Either apply `sql/migrate_storefront.sql` and then `sql/migrate_delivery.sql` to it (both are safe to repeat), or start again with `docker compose down -v` (**this deletes the local database**).

| Address | What | Start with |
|---|---|---|
| `localhost:3000` | Shop | default |
| `localhost:3000/staff/login` | Staff orders | default |
| `localhost:8086` | phpMyAdmin | `docker compose --profile tools up -d` |
| `localhost:5678` | n8n editor. It asks you to create an owner account the first time | default |
| `localhost:8085` | Old PHP shop. Nothing uses it any more | `docker compose --profile legacy up -d` |

### The language model

The assistant workflow uses [Ollama](https://ollama.com) on your computer. Set `OLLAMA_MODEL` in `.env` to a model you have installed that supports tools, then run the start command again. Without one, the workflow still answers product questions from the catalogue and says so in its `status`.

```bash
curl -X POST http://localhost:5678/webhook/zeytech-commerce-os -H "content-type: application/json" -d '{"message":"How much is the PlayStation 5 Pro?"}'
```

Send the returned `sessionId` with the next message to continue the same conversation.

n8n loads the workflow from `n8n/` when it starts, if the file, the token or the model setting changed. After editing the file, run `docker compose restart n8n`. Loading replaces edits made in the n8n editor, so export them to `n8n/` first.

The sample staff accounts and their passwords are in `sql/migrate_auth_and_ops.sql`. They are public: change them, and the database passwords in `.env`, before the shop is reachable by anyone else.

## What works

- **Shopping:** product wall with camera zoom, setup builder, filters, sorting, comparison of up to three products, saved bag. "See all products" on the first screen skips the wall.
- **Search:** suggestions while typing, small spelling mistakes, and common French, Arabic and Darija words. Returning from a product restores the filters and the place in the list.
- **Product pages:** labels on the photo, a drawing at real scale beside a bank card when the sheet lists dimensions, and the delivery fee and estimated dates.
- **Ordering:** cash on delivery. The server sets every price and the delivery fee, and refuses an order that was shown another fee. Stock is reserved in one transaction, and a repeated click cannot create a second order.
- **Following an order:** needs both the order number and the phone used to order.
- **Staff:** sign-in with roles, and order steps (confirm, ship, cancel) that move the stock.
- **Assistant on the site:** answers on price and stock in Darija, French and English from catalogue rows. It uses rules, not a language model.
- **Assistant workflow in n8n:** one language model with four tools: look up products, hold stock for 30 minutes, check an order, and cancel it or ask for a refund. An order opens only with its number and phone. If the answer contains a price that no tool returned, the catalogue answers instead. The site does not use this workflow yet.
- **Events in n8n:** a repeated event is ignored. Payment webhooks need a valid signature, and the amount and currency must match the order.

## What does not

- No online payment: payment webhooks are checked, but no payment provider is connected.
- No message sending (WhatsApp, Telegram, SMS, e-mail). The n8n nodes for them report `NOT_SENT`.
- Refund requests wait in `ops_approval_queue`. Managers can read them at `/api/admin/approval`; there is no screen to approve them yet.
- The escalation and telemetry staff pages show sample data.
- Only nine products have photos. The others show their category word. Four photos come from Wikimedia Commons; `loop-app/lib/shop/credits.ts` holds their authors and licences, shown at `/credits`. Keep an entry there for every photo by someone else.
- Token use of the model is an estimate, because n8n does not pass on the real count. The daily request limit is exact.
- In n8n, messages without a `sessionId` share one limit of 20 a minute, because n8n cannot tell visitors apart.
- The shop's rate limiter lives in memory, so it protects a single server process.
- Interface in English only.
- Delivery zones, fees, times, returns, warranty and the contact address are sample content. They are all in `loop-app/lib/shop/delivery.ts`; the site labels them as a demo until `demo` is `false`.

## How it is built

```mermaid
flowchart LR
  B[Browser] --> N[Next.js 16 shop]
  S[Staff] --> N
  N -->|Prisma 7| D[(MariaDB)]
  W[n8n workflow] -->|service token| N
  W --> O[Ollama on your computer]
```

| Folder | Content |
|---|---|
| `loop-app/` | The shop: Next.js 16, React 19, GSAP, Prisma 7 |
| `sql/` | Schema, migrations and the 48-product catalogue |
| `docker/`, `docker-compose.yml` | Containers |
| `shopping/` | Old PHP shop, no longer used |
| `n8n/` | The workflow that Compose loads |
| `scratch/` | Scripts for the old PHP shop; several no longer match the protected API |

## Test

With the shop running:

```bash
cd loop-app
npm ci
npm run typecheck
npm run test:unit                         # search, zones, dimensions; needs no server
BASE_URL=http://localhost:3000 npm test   # shop
BASE_URL=http://localhost:3000 BROWSER=chrome npm run test:browser   # also firefox, webkit
npm run test:n8n                          # service endpoints
npm run test:workflow                     # n8n webhooks and the language model
```

`test:browser` uses your installed Chrome. For the other two engines, run `npx playwright-core install firefox webkit` once. WebKit on a computer is close to Safari, but it is not a real iPhone.

`test:n8n` and `test:workflow` read ports and secrets from `.env`. The tests place orders, move stock and change usage counters, and expect untouched sample stock. To keep your own data out of it, copy `.env` to `test.env`, give it other ports, and start a second stack with its own volumes:

```bash
docker compose -p zeytech_test --env-file test.env up -d --build --wait
```

## License

MIT, see `LICENSE`.
