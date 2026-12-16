# MYRIAD — everything digital, one venture

Source code of the MYRIAD studio website.

The public address and contact inbox are set at build time with
`PUBLIC_SITE_URL` and `PUBLIC_CONTACT_EMAIL` (see Environment values below).

Astro + plain TypeScript. No React, no framework on the client. The build is fully
static, so it runs on any static host.

## Run it on your computer

```bash
pnpm install
cp .env.example .env
pnpm dev            # http://127.0.0.1:4321 (dev runs at the root)
```

Other scripts:

```bash
pnpm exec astro check   # type check
pnpm build              # static build into dist/
pnpm preview            # serve the built site
pnpm db:migrate         # apply db/migrations/*.sql (needs DATABASE_URL)
```

## Environment values

| Name | What it does |
| --- | --- |
| `PUBLIC_CONTACT_EMAIL` | Inbox printed on the contact page and used by the mail-app fallback. Empty hides the email and leaves the forms unconnected. |
| `PUBLIC_SITE_URL` | Public origin of the deployed site, scheme and host only (for example `https://your-domain.com`). Used for canonical links, social cards, the generated `sitemap.xml` and `robots.txt`. Local dev works without it; a production build requires it. |
| `MYRIAD_BASE` | Optional path the built site is served under. Defaults to `/myriad-website/`; set `/` when serving from a domain root. Local dev always uses `/`. |
| `PUBLIC_WEB3FORMS_ACCESS_KEY` | Key that lets the forms send mail without a backend. Get it at https://web3forms.com/ and add the same name as a repository secret. Empty means the forms open the visitor's mail app instead. |
| `DATABASE_URL` | Optional Postgres URL for `src/lib/db.ts` and the migrate script. The static site does not need it. |

`.env` is ignored by git. Never commit real keys.

## Where things are

```
src/pages/          one file per page (index, work, ventures, research, contact, ...)
src/components/     Header, Footer, ContactForm, Emblem, Base layout pieces
src/layouts/Base    <head>, fonts, meta tags, icon links
src/data/site.ts    all text and data: site info, offers, services, projects
src/styles/global.css   design tokens, layout, responsive rules
src/scripts/        behaviour: site.ts (menu, reveal), forms.ts, effects/*
src/scripts/genesis.ts  the WebGL orb and the three scroll chapters
public/             images, icons, og image
db/, scripts/       optional Postgres storage for form messages
.github/workflows/  Pages deploy (check, build, deploy)
```

Common edits:

- Text, prices, services, project list: `src/data/site.ts` and the page in `src/pages/`.
- Colours and spacing: variables at the top of `src/styles/global.css`.
- Menu links: the `links` array in `src/components/Header.astro`.
- Contact, order and research request form fields: `src/components/ContactForm.astro` and `src/scripts/forms.ts`.
- `sitemap.xml` and `robots.txt` are generated at build time from `PUBLIC_SITE_URL`, `MYRIAD_BASE` and the blog posts (`src/pages/sitemap.xml.ts`, `src/pages/robots.txt.ts`), so the public address lives in one place.
- Research request section: `src/components/ResearchRequest.astro`, page `src/pages/research.astro`.

## Deploy

Push to `main`. The workflow in `.github/workflows/deploy.yml` runs the type check and
the build, then publishes to GitHub Pages. It reads the Pages origin and base path from
`actions/configure-pages`, unless repository variables `PUBLIC_SITE_URL` and `MYRIAD_BASE`
override them (useful for a custom domain or another host).

To enable automatic email delivery from the contact and order forms, add two repository secrets
(Settings > Secrets and variables > Actions) with the same names as the environment
variables above. The workflow passes them to the build. Without a Web3Forms key the
forms prepare the message and let the visitor open their mail app or copy it, and
never claim a message was sent.

## Effects

- `src/scripts/genesis.ts`: three.js orb, particles and portals on the home hero.
- `src/scripts/effects/wordmark.ts`: WebGL MYRIAD wordmark.
- `src/scripts/effects/venom.ts`: gooey pill button.
- `src/scripts/effects/plush.ts`: plush tile on the contact page.
- `src/scripts/effects/cursor.ts`: lightning cursor.

All effects turn off for `prefers-reduced-motion` and on touch devices where they
need a fine pointer.
