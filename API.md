# NOVI Website API (v1)

Used by NoviTech WA to read website orders and send status updates back.

- **Base URL:** `https://<site-domain>/api/v1`
- **Auth:** `Authorization: Bearer <API_KEY>` (create keys in Admin → API & NoviTech). Keys look like `nvk_live_…`.
- **Scopes:** `orders:read`, `orders:write`, `products:read`
- **Rate limit:** 120 requests/minute per key → `429` with `Retry-After`.
- **Errors:** `{ "error": { "code": "invalid_key|missing_scope|not_found|validation_error|rate_limited", "message": "…" } }` with 401 / 403 / 404 / 422 / 429.

## Endpoints

| Method | Path | Scope | Notes |
|---|---|---|---|
| GET | `/ping` | any | `{ ok, site: { name, title, url }, scopes }` |
| GET | `/orders?status=&updated_since=&page=&limit=` | orders:read | limit ≤ 100, sorted by `updated_at` ascending. Returns `{ data, page, limit, total, next_page }` |
| GET | `/orders/{order_no}` | orders:read | one Order |
| PATCH | `/orders/{order_no}` | orders:write | body `{ status?, note?, tracking?: { courier, waybill, url } }` → updated Order |
| GET | `/products` | products:read | `{ data: [{ id, sku, name, price, old_price, active, image_url }] }` |

Statuses: `new`, `confirmed`, `packing`, `shipped`, `delivered`, `cancelled`.

## Order object

```json
{
  "id": 1001, "order_no": "NV-1001", "status": "new",
  "created_at": "2026-12-01T04:45:00.000Z", "updated_at": "…", "source": "website",
  "customer": { "name": "…", "phone": "+94771234567", "whatsapp": "+94771234567", "email": null },
  "shipping": { "address": "…", "city": "…", "district": "…", "note": "…" },
  "items": [ { "product_id": 3, "sku": "KETO-60", "name": "Keto Super Burn", "variant": null, "qty": 2, "unit_price": 4950, "line_total": 9900 } ],
  "subtotal": 9900, "delivery_fee": 350, "discount": 0, "total": 10250, "currency": "LKR",
  "payment": { "method": "cod", "status": "pending" },
  "notes": "", "tracking": null
}
```

Dates are ISO 8601 in UTC. Phone numbers are E.164 (`+94…`).

## Webhooks (website → NoviTech WA)

Set the URL and secret in Admin → API & NoviTech → Webhook. Events: `order.created`, `order.updated`, `order.status_changed` (plus `ping` from the **Send test** button).

```
POST <your webhook URL>
Content-Type: application/json
X-Novi-Event: order.created
X-Novi-Delivery: <uuid>              ← use to ignore duplicates
X-Novi-Timestamp: <unix seconds>
X-Novi-Signature: sha256=<hex HMAC_SHA256(secret, timestamp + "." + raw_body)>

{ "event": "order.created", "delivered_at": "<ISO>", "changed_by": "customer|admin|api", "data": { "order": { …Order } } }
```

- Verify the signature on the **raw** body and reject if `|now − timestamp| > 300` seconds.
- `changed_by: "api"` means the change came from the API (e.g. NoviTech WA itself) — you can skip re-processing it.
- Reply with any 2xx within 10 seconds. Failed deliveries are retried 5 times: after 1 min, 5 min, 30 min, 2 h, 12 h.
- As a safety net, also poll `GET /orders?updated_since=<last sync>` every few minutes.
