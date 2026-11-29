# Audia

Audia is a web app for supporting the production, recording, and publishing of podcasts. Its interface and workflows will be designed around the needs of the podcast creator.

## Product direction

- Build a clean, minimal dashboard that keeps the current work easy to understand.
- Offer light, dark, high-contrast light, and high-contrast dark appearance modes, selectable from Settings; high-contrast light is the default.
- Use Heavynauta's purple and deep navy palette as subtle visual accents.
- Choose technologies based on the needs of each part of the app. Use Rust where it is a good fit, such as performance-sensitive processing; choose a suitable web language and framework for the interface and application flow.
- Keep the interface and its design distinct. Other repositories may provide context for future integrations, but their code and files do not belong in Audia unless explicitly requested.

## Change log

Record each meaningful project change here in release-note style. Add new entries at the top so the latest update is always first. Use the date of the change and summarize what changed for the project.

### 2026-11-29 — v1.6 episode workspace, status history, images, and editorial tools

- Added `v1.6.html` with a completion timeline for Pauta, Gravação, Edição, and Publicação. Each completed stage records its date in browser storage.
- Added description and mentioned-items editors with local saving and copy controls, plus an Images section for the episode cover and three description images.
- Expanded Editorial e pauta with an editable pauta document, program segways and prompts, save/copy/paste/preview controls, and clear prototype actions for future generation and research integrations.
- Kept the left-side section list and right-side detail layout. Audio and Publication remain as the agreed placeholder sections.

### 2026-11-29 — v1.5 episode workspace and automatic titles

- Added `v1.5.html` with a dedicated episode workspace opened from calendar episodes, organized into Overview, Editorial and pauta, Audio, and Publication sections.
- Removed manual episode title entry. New titles follow the convention `Program · Ep. NN — Theme`.
- Kept the news topic required and added an optional reference URL, shown as a link in the episode workspace when supplied.
- Added a concise production-stage overview and displayed the program's opening/closing segways and block prompts in the editorial section.

### 2026-11-29 — v1.4 required episode theme and Heavynauta identity

- Added `v1.4.html` with high-contrast light mode as the default, stronger button contrast, and the supplied Heavynauta logo and purple/navy accents.
- After saving a program, the flow now continues directly to create its first episode.
- Made episode theme mandatory: provide both a band and album, or switch to News and provide a news topic.
- Included theme variables with each episode's pauta outline, program prompts, opening segway, and closing segway.
- Added a live pauta preview and kept this prototype's program and episode data in browser local storage.

### 2026-11-29 — v1.3 program and episode flow

- Added `v1.3.html` with an “Adicionar episódio” flow that starts from a program picker and an empty state for new users.
- Added program setup for a name, start date, weekly publishing days, free-text opening and closing segways, and named pauta blocks with individual prompts.
- Added episode scheduling that suggests the next allowed weekday, validates the program cadence, previews the pauta structure, and adds the episode to the calendar.
- Program settings and created episodes persist in the browser's local storage for this prototype.

### 2026-11-29 — Production editorial calendar refinements

- Renamed the standalone prototype to `v1.2.html` and the main screen to “Produção editorial”.
- Refined the interface typography and added a light high-contrast theme alongside dark high contrast.
- Changed the two-week view to stack one week above the next.
- Added episode filters for stage, status, and podcast, plus grouping by stage, status, or podcast.
- Renamed the primary action to “Adicionar episódio”.

### 2026-11-29 — Self-contained calendar prototype

- Added `v1.2.html`, a standalone interactive calendar concept for podcast production.
- Added selectable views for 3 days, 1 week, 2 weeks, 1 month, 3 months, 6 months, and 1 year, with previous, next, and today navigation.
- Added sample episode milestones for pauta, recording, editing, and publication, plus appearance-mode cycling in Settings.

### 2026-11-29 — Initial product and design direction

- Defined Audia as a web app supporting podcast production, recording, and publishing.
- Chose a clean, minimal dashboard as the starting design direction.
- Established light, dark, and high-contrast modes, selectable in Settings.
- Agreed to choose technologies by task, using Rust when it is a suitable fit.
