# ZeyTech

A prototype online shop for electronics in Casablanca, with a fictional brand and sample products. It is a personal project, not a production system, and it does not ship anything.

![Product wall](docs/storefront/wall.webp)

| Zoom on a product | Catalogue | Compare |
|---|---|---|
| ![Zoom](docs/storefront/product-zoom.webp) | ![Catalogue](docs/storefront/catalogue.webp) | ![Compare](docs/storefront/compare.webp) |

## Run it

You need Docker with Compose.

```bash
git clone https://github.com/soubaibiomar/E-Commerce.git
cd E-Commerce
cp .env.example .env
docker compose up -d --build
```

Open <http://localhost:3000>. The first start takes a few minutes while the database is filled.

If you ran an older version of this project, its database volume is missing newer columns. Either apply `sql/migrate_storefront.sql` to it, or start again with `docker compose down -v` (**this deletes the local database**).

| Address | What | Start with |
|---|---|---|
| `localhost:3000` | Shop | default |
| `localhost:3000/staff/login` | Staff orders | default |
| `localhost:8086` | phpMyAdmin | `docker compose --profile tools up -d` |
| `localhost:8085` | Old PHP shop, used by the n8n workflow | `docker compose --profile legacy up -d` |

The sample staff accounts and their passwords are in `sql/migrate_auth_and_ops.sql`. They are public: change them, and the database passwords in `.env`, before the shop is reachable by anyone else.

## What works

- **Shopping:** product wall with camera zoom, setup builder, search, filters, sorting, comparison of up to three products, product pages, saved bag.
- **Ordering:** cash on delivery. The server sets every price, stock is reserved in one transaction, and a repeated click cannot create a second order.
- **Following an order:** needs both the order number and the phone used to order.
- **Staff:** sign-in with roles, and order steps (confirm, ship, cancel) that move the stock.
- **Assistant:** answers on price and stock in Darija, French and English from catalogue rows. It uses rules, not a language model.

## What does not

- No online payment and no message sending (WhatsApp, Telegram, SMS).
- The escalation and telemetry staff pages show sample data.
- Only six products have photos. The others show their category word.
- The n8n workflow (`n8n/`) has one language-model supervisor with four tools. Its fourteen other "agent" nodes are placeholders. It still calls the old PHP endpoints.
- The rate limiter lives in memory, so it protects a single server process.
- Interface in English only.

## How it is built

```mermaid
flowchart LR
  B[Browser] --> N[Next.js 16 shop]
  S[Staff] --> N
  N -->|Prisma 7| D[(MariaDB)]
  W[n8n workflow] -.legacy.-> P[PHP endpoints]
  P -.-> D
```

| Folder | Content |
|---|---|
| `loop-app/` | The shop: Next.js 16, React 19, GSAP, Prisma 7 |
| `sql/` | Schema, migrations and the 48-product catalogue |
| `docker/`, `docker-compose.yml` | Containers |
| `shopping/` | Old PHP shop, kept until n8n is moved |
| `n8n/` | Workflow export |
| `scratch/` | Scripts for the old PHP shop; several no longer match the protected API |

## Test

With the shop running:

```bash
cd loop-app
npm ci
npm run typecheck
BASE_URL=http://localhost:3000 npm test
```

The tests place and cancel orders in the database they reach, so use a local one.

## License

MIT, see `LICENSE`.
