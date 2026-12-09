# Optional anonymous Shop activity metrics

This Studio Desk panel counts two interactions on the Shop and its product pages: an explicit **Add to cart** action that increases the quantity, and an explicit **Complete order** click when the cart contains an item. A checkout intent click can happen before form validation and does not mean an order was sent or a payment was made. These numbers are not visitors, conversion attribution, completed orders, or revenue. Buttons used on non-Shop routes are out of scope. Rapid duplicate signals within one page are suppressed for 750 ms per event type.

The site sends only the allowlisted action name to a same-origin endpoint, without cookies, referrer, query string, cart contents, visitor IDs, affiliate text, form details, or payment data. The backend stores daily integer totals by action type in Cameroon time, with a 10,000 count cap per action per day. Browser Global Privacy Control and Do Not Track signals are honored. Legitimate requests can be dropped by network or browser controls; automated same-origin abuse is not fully prevented. The table keeps up to 180 days, pruning older totals on the first recorded event of a new collection day. The dashboard shows at most 90 days. No sample or backfilled activity is included.

## Enable in a private test deployment

1. Apply `migrations/009_studio_shop_metrics.sql` as migration owner in the private Studio Desk database. Do not run the public collector with that owner connection.
2. Create a narrowly scoped login for the public counter, distinct from staff and any finance or printer writer. Grant only schema usage and execute on the specific function. Let the server's existing private Studio Desk principal read only the aggregate table. Substitute the two actual server role names below:
   ~~~sql
   GRANT USAGE ON SCHEMA studio_desk TO eyiyce_shop_metrics_writer;
   GRANT EXECUTE ON FUNCTION studio_desk.record_shop_metric(text) TO eyiyce_shop_metrics_writer;
   GRANT USAGE ON SCHEMA studio_desk TO studio_desk_runtime;
   GRANT SELECT ON studio_desk.shop_metric_daily TO studio_desk_runtime;
   ~~~
3. Add the collector's connection string as the secret Netlify function variable `EYIYCE_SHOP_METRICS_DATABASE_URL`. Keep it unset if you do not want to collect. The private read endpoint uses the existing `EYIYCE_STUDIO_DATABASE_URL` and requires `analytics:read`. Without the writer variable the collector returns no content and does not write. Metric failures never block cart or checkout behavior.
4. From the test Shop, add one fixture product and click **Complete order** with blank details; this tests intent without sending an order. As an authorized Analyst or Owner, confirm both aggregate counts changed. As an unauthorized account, confirm the private endpoint is denied. Disable or avoid all real WhatsApp and email submissions during this check.

The admin UI has a standalone `renderShopMetrics(container,{days})` module. It can sit alongside Cloudflare Web Analytics, which measures visits and page views separately. GET `/api/studio/shop-metrics?days=30` returns `collection_enabled`, the Cameroon-day window, totals and daily counts. These endpoints do not encode or send sales data.
