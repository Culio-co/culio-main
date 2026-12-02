# Marketing pages

Routes the public site is missing. Tick the ones to build.

**Live today:** `/` (home), `/pricing`, `/blog`, `/blog/[slug]`, `/contact`, and the legal documents under `/legal/*`

Most Product, Use case and Resources links in the nav and footer currently point into the logged-in dashboard, so visitors land on a sign-in screen. The pages below give those links somewhere public to go.

## Tier 1: Fixes broken links and covers what B2B buyers expect

### Use cases by industry

The first four are already linked from the home page (`src/sections/industries.tsx`) and currently 404.

- [x] `/use-cases`: hub page for industries and jobs
- [x] `/use-cases/salons-and-spas`
- [x] `/use-cases/clinics`
- [x] `/use-cases/home-services`
- [x] `/use-cases/schools`
- [x] `/use-cases/restaurants`
- [x] `/use-cases/real-estate`
- [x] `/use-cases/fitness`
- [x] `/use-cases/retail`
- [x] `/use-cases/garages`
- [x] `/use-cases/bakeries`
- [x] `/use-cases/guesthouses`
- [x] `/use-cases/photographers`

### Use cases by job

These replace the footer links that go into the dashboard.

- ~~`/solutions/lead-qualification`~~ dropped: the jobs are covered by the home page features
- ~~`/solutions/appointment-booking`~~ dropped: the jobs are covered by the home page features
- ~~`/solutions/follow-ups`~~ dropped: the jobs are covered by the home page features
- ~~`/solutions/shared-inbox`~~ dropped: the jobs are covered by the home page features
- ~~`/solutions/win-back`~~ dropped: the jobs are covered by the home page features
- ~~`/solutions/customer-updates`~~ dropped: the jobs are covered by the home page features
- ~~`/solutions/walk-in-capture`~~ dropped: the jobs are covered by the home page features

### Product

These replace the nav and footer links that go into the dashboard.

- ~~`/product`~~ dropped: not needed, the sub pages stand on their own
- [x] `/product/ai-assistant`
- [x] `/product/inbox`
- [x] `/product/campaigns`
- [x] `/product/automations`
- [x] `/product/contacts`
- [x] `/product/analytics`

### Channels

- [x] `/channels/whatsapp`
- [x] `/channels/sms`
- [x] `/channels/website-widget`
- [x] `/channels/instagram`
- [x] `/channels/qr-codes`

### Company and trust

- [ ] `/about`: currently a section of the terms page (`/legal/terms#about-culio`)
- [ ] `/security`
- [ ] `/changelog`: the public roadmap (and its changelog anchor) was removed in [Culio-co/culio-main#53](https://github.com/Culio-co/culio-main/pull/53), so there's no changelog anywhere now
- ~~`/integrations`~~ dropped: overlaps with the channel pages
- ~~`/integrations/[slug]`~~ dropped: overlaps with the channel pages

### Sales

- [ ] `/demo`
- [ ] `/customers`
- [ ] `/customers/[slug]`

## Tier 2: Legal and compliance

- [x] `/privacy` and `/terms` moved to `/legal/privacy` and `/legal/terms`, with redirects (no `/legal` index page)
- [x] `/legal/dpa`
- [x] `/legal/subprocessors`
- [x] `/legal/cookies`
- [x] `/legal/acceptable-use`
- [x] `/legal/sla`

## Tier 3: SEO and self-serve

- [ ] `/compare/[competitor]`: for example vs WATI, Respond.io, Interakt
- [ ] `/help`: help centre and getting-started guides
- [ ] `/developers`: public API docs
- [ ] `/faq`: currently `/pricing#faq`

## Tier 4: Nice to have

- [ ] `/partners`
- [ ] `/affiliates`
- [ ] `/careers`
- [ ] `/press`: brand assets
- [ ] `/report-abuse`: currently a section of the acceptable use policy (`/legal/acceptable-use#report-abuse`)
- [ ] `/enterprise`

## Notes

- **Shared templates:** build one page template each for industries, jobs, products and channels, filled from a data file. Adding a page then means adding an entry, not building a new page.
- **Sample stats:** the result numbers in the home page's use-cases section (`src/sections/use-cases.tsx`) are sample data. They need to be real customer results, or framed as examples, before they appear on dedicated pages.
- **Sitemap:** add each new route to `src/app/sitemap.ts`.
