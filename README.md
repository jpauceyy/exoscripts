# EXO SCRIPTS

Marketing site for EXO SCRIPTS — Warzone & MW4 scripts for XIM MATRIX.
Hand-written HTML, **Tailwind CSS v4** (CSS-first config), vanilla ES modules, GSAP + Lenis + Three.js, built with Vite.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # outputs to dist/
npm run preview
```

## Structure
- `index.html`, `privacy-policy/`, `terms-and-conditions/`, `404.html` — pages
- `src/css/main.css` — Tailwind v4 `@theme` tokens + components; `cookie.css`, `legal.css`
- `src/js/` — `main.js` entry, `consent.js` (cookie bar), `stage*.js` (3D), `pins.js`, `reveal.js`, `slider.js`
- `public/` — images, fonts, `robots.txt`, `sitemap.xml`

## Before launch
1. Replace `https://discord.gg/REPLACE-WITH-INVITE` in `index.html` with the real invite.
2. Replace `https://exoscripts.com` (canonicals, OG, JSON-LD, sitemap, robots) if the domain differs.
3. Fill the highlighted `[placeholders]` in the Privacy Policy and Terms (business name, address, email, refund policy).
4. Have the legal text reviewed — it is a template, not legal advice.
