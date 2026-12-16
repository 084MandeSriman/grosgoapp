# GrosGo shipping and delivery

## Setup

1. Run `npm run shipping:migrate` from `backend`, then restart the backend. The additive migration creates configuration, audit history and order selection tables. A fresh database setup also applies it.
2. Open **Admin → Settings → Shipping and delivery**. Configure locations, markets, profiles, groups, zones and options. Save the parent draft, then test a basket in **Shipping simulator**.
3. Enable **Use shipping profiles at checkout** and save when coverage is ready. Existing flat delivery remains in use until this switch is enabled.

The fixture **Evri Only Groceries** is read-only. Its 453-product count, four-of-five region count and DPD service are observations from the supplied reference. Live assignments, exact subdivisions and carrier credentials are unavailable.

## Rate and fulfillment policy

- GrosGo stores one sellable SKU per product. The assignment screen calls it the default variant. A custom profile owns each SKU at most once. Unassigned SKUs use General.
- The engine uses catalogue prices and the full basket subtotal before discounts for amount tiers and shipping thresholds. Checkout discounts are applied afterward. Money uses integer pence and weights use rounded integer grams. Tier minimums are inclusive and maximums are exclusive. A blank maximum is unbounded. Gaps make a rate unavailable.
- Each physical SKU is allocated to stock at active online locations in its fulfillment group. The baseline treats a profile group as a quoting unit. In mixed-profile baskets, each required profile must offer the same service name, matched case-insensitively. The lowest eligible origin for each profile supplies that service, and component charges are added.
- The package policy uses the default package per shipment. A single unit may use its product-specific package. Package tare contributes to weight tiers.
- Radius delivery uses verified addresses and Haversine straight-line distance. It stays within the verified country and, by default, within the verified region. It does not estimate road distance or driving time. For UK postcode prefixes, E* matches the exact postcode area and EH1* matches the exact outward code. All physical lines need stock at one eligible local location. When zones overlap, the lowest qualifying price wins.
- Pickup is free. Transfers reserve stock at source locations while retaining the customer’s pickup location. Collection exclusions apply when a line needs transfer. The admin explicitly advances readiness and collection in Order details. Checkout offers whole-order shipping, local delivery or pickup.
- Processing uses the configured IANA timezone, London by default. Business days, cutoff and blackout dates determine processing dates. Transit is a separate estimate. Provider transit is used when selected and available.
- Checkout signs a quote tied to the configuration version, server-derived basket, destination, selected option, price and allocation. It recalculates before creating the order and stores the fulfillment summary with the order.

## External adapters

Configure these environment variables on the server for authorized integrations. Each toggle in Shipping settings enables its adapter. The configured HTTPS endpoint receives a JSON POST and an optional bearer token.

| Environment variables | Adapter contract |
| --- | --- |
| `SHIPPING_CARRIER_URL`, `SHIPPING_CARRIER_TOKEN` | Accept provider name, destination, fulfillment origins, SKU quantities, grams and package. Return an object with a `services` array. Each service has `id`, `name`, `currency` (GBP), integer `pence`, and optional `transit` with minimum and maximum business days as `min` and `max`. |
| `SHIPPING_GEOCODER_URL`, `SHIPPING_GEOCODER_TOKEN` | Accept an `address` string or structured address. For a verified result, return `verified: true`, numeric `lat` and `lon`, and uppercase `country` and `region` codes. |
| `SHIPPING_CARRIER_CATALOG` | Optional JSON array of provider `name` values with `services` arrays containing `id` and `name`. Supplies the provider and service picker. Leave service lists empty for dynamic carriers. |

Timeout, adapter unavailable, no eligible service, and a zero-price service are distinct outcomes. Configured backup rates only appear when no eligible calculated service returns.

Shopify, live carrier accounts, label purchases, pickup-point lookups, carrier package presets, and customer notifications require separate integrations. Mixed ship/pickup is disabled. The location records map to GrosGo’s existing inventory locations. The UK region picker covers the four UK constituent countries. Other subdivisions are entered by code.

## Tests

- Run `npm run shipping:test` from `backend` for deterministic engine, calendar and adapter tests.
- Run `npm run shipping:test:integration` against a migrated GrosGo development database with an administrator, a stocked product and an enabled payment method. It uses a loopback Express server and rolls back configuration and order changes. MySQL may advance the order ID sequence during the rolled-back transaction.
- From `frontend`, run `npx playwright install chromium` and `npm run shipping:test:e2e`. To use an installed browser, set `PLAYWRIGHT_BROWSER_CHANNEL=chrome`. Browser tests intercept admin API requests and use isolated fixtures.
- If the Windows shell leaves the Playwright-managed server running, start Vite in its own terminal on port 5188 and run the browser suite with `SHIPPING_BROWSER_EXTERNAL=1`. `SHIPPING_BROWSER_PORT` overrides the default port.
- Run the frontend production build to verify bundling.
