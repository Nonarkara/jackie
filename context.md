# Jackie — live state

- Live preview: https://jackie.nonarkara.org (noindex, preview note in every foot)
- Host: Cloudflare Worker `jackie`, static assets only (`wrangler.jsonc`, assets = `dist/`),
  custom domain route `jackie.nonarkara.org` (DNS created by wrangler).
- Deploy: `npm run check && npx wrangler deploy`
- Gates before deploy: `npm run check` and `node tools/shoot.mjs` must both pass.
- Public launch (remove noindex, restore `Sitemap:` in robots.txt) waits for fluent
  review of the TH / ZH / JA / KO text — see docs/RELEASE-PLAN.md.
