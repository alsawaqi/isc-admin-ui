# Admin UI engineering baseline

On December 9, 2026, the local checkout and VPS both ran `32941d8`. The Nuxt edit page at `nuxt-app/pages/admin/product/[id].vue` loads a product by ID, binds the fields, and submits them to the admin API. The page uses the product master permission. Seller offers carry an offer ID and an expected stock value.

The Arabic name input used a different key from the API response. The weight input used the browser's default whole-number step although the API stores fractional kilograms.

Before editing, all 23 tests in `nuxt-app/tests` passed. The admin UI deployment workflow builds Nuxt and checks the published service. This baseline covers the edit page and its API contract.

The standalone TypeScript check also reports TS18046 on the router in `nuxt-app/plugins/axios.ts:58`. That plugin is outside the product edit change.
