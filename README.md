# Web Media Inventory Studio

[Live workspace](https://web-media-inventory-studio.pages.dev/) and streamable HTTP MCP endpoint at /mcp.

Extract media references from supplied HTML or scan up to three explicitly authorized public HTTPS pages for free. Scan up to 25 pages for 25 USDC on Base via x402. The workspace exports CSV and JSON baselines and compares inventories. Stripe checkout code requires STUDIO_STRIPE_SECRET_KEY. Manual payment instructions are at /payments.

The scanner checks robots.txt, refuses redirects and private IP literals, limits response size and uses timeouts. It does not execute JavaScript, fetch assets, verify rights or crawl linked pages. Worker public-network restrictions also apply. Paid requests send URLs to the service.

## Development

Run npm ci, npm test and npm run build:pages. Deploy pages/ to Cloudflare Pages with nodejs_compat enabled. POST /v1/extract with pages containing url and html. POST /v1/scan with urls and authorized set to true. POST /v1/batch-scan for the paid workflow.

MIT licensed.
