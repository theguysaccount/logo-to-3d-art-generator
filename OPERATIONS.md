# OPERATIONS

Logo Sculptor runs with no human and no server. Every recurring task is a GitHub Actions job in this repository. The site is a static GitHub Pages deployment at https://theguysaccount.github.io/logo-to-3d-art-generator/. Renders happen on visitors' own graphics chips, so traffic costs nothing.

## Automated jobs

| Job | File | When | What it does | How it fails safe |
|---|---|---|---|---|
| Deploy | `.github/workflows/pages.yml` | every push to `main`; Mondays 06:47 UTC; by hand | `npm test`, build `dist/`, headless-Chrome end-to-end test of the build, deploy to Pages | Any failed step stops the run before `deploy`, so the last good deployment stays live. The self-test report is kept as an artifact for 30 days. |
| Weekly guide release | the Monday run of `pages.yml` | Mondays | Rebuilds with today's date, so guides whose `publish:` date has passed go live, with a fresh sitemap and feed | Same as Deploy |
| IndexNow | `indexnow` job in `pages.yml` | after every deploy | Submits every page URL to IndexNow (Bing, Yandex, Seznam, Naver…) | `|| true`: a refused submission is logged, never fails the run, and the next deploy retries |
| Live self-test | `.github/workflows/selftest.yml` | Wednesdays 08:13 UTC; by hand | Drives the live site in headless Chrome. It checks:<ul><li>every page loads with its tags and CSP;</li><li>all six styles render the sample;</li><li>a 3 s 9:16 loop exports at the right size and length;</li><li>the PNG is 2048 px, the GLB is valid glTF 2.0 and the STL is a closed solid 60 mm long;</li><li>an uploaded PNG asks for rights and traces on a phone-sized screen;</li><li>nothing is requested off-site.</li></ul> | Read-only, so it can't break the site. On failure it opens or comments on an issue labelled `self-test`, and GitHub emails the account owner. The next pass closes the issue. |
| Keep-alive | `keepalive` jobs in both scheduled workflows (`scripts/keepalive.sh`) | with each scheduled run | Re-enables both workflows through the API and, once the last commit is 45+ days old, pushes an empty commit, so GitHub's 60-day inactivity rule never disables the schedules | Each step tolerates failure. Pushes made with the workflow token start no workflows. |
| Pull-request tests | `.github/workflows/test.yml` | pull requests | The same tests as Deploy, without deploying | n/a |

Everything the site needs (three.js, the muxers, the samples and the demo loops) is in the repository, so no build or page depends on a third-party CDN. CI downloads `puppeteer-core` from npm for the tests only.

## What to watch

1. **Issues labelled `self-test`.** An open one means the live site failed its weekly check, and it lists the failing checks.
2. **Failed-run emails** from GitHub for the scheduled workflows.
3. **Actions tab:** the Monday deploy should be green; if it's red, the site still serves the previous build.
4. **Counts**, once switched on: `event/video_made` is the activation metric. Watch `video_made / (sample_start + logo_added)`, which styles are picked (`style_*`), file downloads (`png_`, `glb_`, `stl_downloaded`) and `render_failed`.

## When the weekly self-test fails

- **"style … renders" failed:** a WebGL or three.js change in Chrome. Run `node scripts/selftest.mjs --url <site>` locally and read the console errors in the report artifact.
- **"video" failed:** a WebCodecs change. WebM output is accepted; a hard failure points at the encoder.
- **"STL: closed solid" failed:** the extrusion or bevel produced open edges. Check `scene.js` `extrude()` and the sample logos.
- **"no off-site requests" failed:** a privacy regression. Find the URL in the report and remove it.

## Keys Jack can turn later

None of these is needed for the site to work.

### 1. Custom domain

Candidates. Nothing has been bought.
1. **3d.gifstudios.com**: `gifstudios.com` is owned (Namecheap, auto-renew on, expires 2027-06-17) and mapped to Viral Studio as a "section". This follows the evaluator's read that 3D logos are a Gif Studios feature. It's one CNAME record. Note that `gifstudios.org` (the redirect) expires **2026-11-18 with auto-renew off**.
2. **pixelpoly.ai/logo or logo.pixelpoly.ai**: `pixelpoly.ai` is used in PixelPoly's code but isn't in the 2026-08-30 audit, so confirm it's Jack's first. It's the related "image to 3D" idea.
3. **logosculptor.org** (new registration; unregistered per WHOIS on 2026-10-25; about $10 a year). `logosculptor.com` is parked for sale on Afternic at an unknown price.

Steps for a subdomain (example: `3d.gifstudios.com`):
1. At Namecheap, under Advanced DNS for gifstudios.com, add a **CNAME** with host `3d` and value `theguysaccount.github.io.`.
2. In this repo: Settings › Pages › Custom domain → `3d.gifstudios.com`, save, wait for the certificate, tick "Enforce HTTPS". Or run `gh api -X PUT repos/theguysaccount/logo-to-3d-art-generator/pages -f cname=3d.gifstudios.com`.
3. Add the repository variable `SITE_URL` = `https://3d.gifstudios.com`, then run "Deploy site". Canonicals, the sitemap, OG tags and IndexNow all switch to the new address.
4. Verify the domain in Google Search Console (DNS TXT) and submit `/sitemap.xml`.

For an apex domain (for example `logosculptor.org`), use four A records `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` and a `www` CNAME to `theguysaccount.github.io.`, then steps 2 to 4.

### 2. Counts (privacy-friendly analytics)

1. Create a free GoatCounter account (needs a person) and leave IP collection off.
2. Add the repository variable `GOATCOUNTER_URL` = `https://<code>.goatcounter.com/count`, then run "Deploy site".
3. The build adds that one origin to the CSP and switches on page views plus the events in PRODUCT.md. The privacy page updates itself, and counting is skipped for Do Not Track and Global Privacy Control.

### 3. Money: the Pro slot

GitHub Pages is non-commercial, so the paid tier must live elsewhere:
1. Host a Pro build on Vercel or Cloudflare Pages with 4K export, transparent-background video (WebM with alpha), brand packs (every style × shape in one zip) and custom backgrounds. Charge through a Stripe Payment Link or Checkout on Jack's Stripe account, in test mode until he approves live keys.
2. Add the repository variable `PRO_URL` = the Pro page, then run "Deploy site". A box appears under the tool on every tool page: "Need 4K, transparent video or a whole brand pack? Get Logo Sculptor Pro."
3. Optionally, `SUPPORT_URL` adds "Support this free tool" to the footer.

### 4. Root robots.txt for the github.io host

Same as the other ventures on this account: a `theguysaccount/theguysaccount.github.io` repository with a two-line robots.txt makes the sitemap visible to crawlers. That repo is shared, so it's Jack's call. A custom domain makes it unnecessary.

### 5. New content without a human

The backlog in `content/guides/` (five live, three dated 1, 8 and 15 November) publishes itself. For more, set up a monthly Claude routine with this repo checked out:
- write two guides for real searches;
- date them for upcoming Mondays;
- run `npm test`, commit and push.

### 6. Features that would add value next

- Centreline neon (skeletonize the mask so letters become single tubes).
- GIF export, for email signatures.
- Custom backdrop colour and a reflective floor.
- These all fit the free static site. 4K and transparent video belong in Pro (key 3).

## Local commands

```bash
npm ci && npm test
node scripts/build.mjs && node scripts/selftest.mjs
node scripts/selftest.mjs --url https://theguysaccount.github.io/logo-to-3d-art-generator/
node scripts/demos.mjs && node scripts/og.mjs        # after changing how a style looks
```
