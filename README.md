# Andrew Chung — electrical engineering portfolio

## V5 — Workbench

The independent `/v5/` portfolio opens on an interactive workbench index. It brings together 17 searchable projects, two Skylabs board records, a native Glitch Tester bench, a scrubber for the recorded F110211 flight and the source-CAD Skylabs assembly story. The reference notebook includes Japanese maker trails and credited interaction references. [Reference notebook](https://proccyboi.github.io/v5/references/) · [Source and verification notes](v5/README.md)

Personal portfolio and public project archive published at:

- https://proccyboi.github.io/

## Main routes

- `/` — opens the current portfolio at `/v2/`
- `/v1/` — the original homepage, with existing unversioned project, about, booking and shared-file links preserved
- `/about/` — profile, experience, education, tools and public CV
- `/book/` — live free/busy booking page for 15–60 minute online or in-person meetings
- `/projects/` — complete project index, including browser-based engineering tools
- `/projects/tramtrace/` — light-rail display case study with an integrated PCB and data explorer
- `/projects/kiku/` — pocket audio player with a real firmware simulator and nine-part CAD explorer
- `/projects/skylabs/` — Skylabs system case study with integrated aircraft and ground-station board explorers
- `/projects/framework-expansion-card/` — ESP32-S3 Framework card case study with its integrated WebGL model
- `/projects/framework-dual-usb/` — dual USB-C Framework card case study with its integrated WebGL model
- `/projects/rf-test-board/` — VNA feedline and filter test board
- `/projects/isolated-glitch-tester/` — v04 PCB assembly, individual component viewers and an illustrative drift and spike demo
- `/projects/scopelab/` — ScopeLab browser-based micro:bit and oscilloscope teaching bench
- `/projects/lithography-animation/` — interactive optical lithography and resist-process teaching model
- `/projects/mosfet-operating-regions/` — interactive long-channel MOSFET operating-region explorer
- `/projects/skylabs/boards/telemetry/` — Skylabs telemetry / avionics board
- `/projects/skylabs/boards/ground-station/` — Skylabs ground-station board
- `/shared/flight-review/` — local binary/Excel flight-log review with synchronized 3D replay
- `/shared/` — public files organised by uni, work and projects
- `/shared/projects/skylabs/f110211/` — interactive F110211 flight replay

Legacy links under `/lab/` and `/reports/f110211/` remain supported. Most redirect to their canonical project pages; the RF Test Board and Metroboard lab routes retain their standalone explorers.

## Shared presentation and explorers

Design tokens and shared page patterns live in `assets/site.css`, with case-study layouts in `assets/project-flow.css` and `assets/project-integrated.css`. The site uses self-hosted Archivo and IBM Plex Mono fonts.

`assets/explorer-runtime.js` handles rendering visibility and unsupported-WebGL states for the four WebGL engines. It pauses rendering offscreen or in a hidden tab without replacing source-derived geometry, textures, component placement or models. Skylabs keeps its own rendering and interaction system.

Run `python scripts/audit-site.py` for structural, link, asset and skip-link checks. Browser QA is still required for visual changes and interactive hardware.

## Content rules

- Public project claims are sourced from the supplied CV, confirmed project material, readable board silkscreen or direct user statements.
- No phone number or private address is published.
- The downloadable CV is a purpose-built public copy with those details removed.
- New project photography comes from the authorised electronics-photo archive. Existing rUNSWift, LoRa Talkie, Dash and Metroboard images were explicitly retained.
- Published derivatives are resized and stripped of source EXIF/GPS metadata.
- The F110211 replay contains its exact recorded GPS route; that disclosure is shown before opening it.

## Updating shared material

Add stable pages under the relevant hierarchy:

```text
shared/
├── uni/
├── work/
└── projects/
    └── skylabs/
```

Each new item should be linked from its parent folder page and from `sitemap.xml` when it is intended to be discoverable.

## Rebuilding generated assets

- `scripts/process-images.ps1` creates responsive JPEG derivatives and copies the explicitly approved existing project images.
- `scripts/process-project-imports.ps1` creates responsive JPEGs for a selected, structured photo import.
- `scripts/create-webp.py` creates WebP derivatives.
- `scripts/build-public-cv.py` builds the public CV into both `output/pdf/` and the website documents folder.

The site is plain HTML, CSS and JavaScript. Pushes to `main` publish automatically through GitHub Pages.

## Active portfolio at `/v2/`

The independently styled version lives at `/v2/`, with its project collection at `/v2/projects/` and profile at `/v2/about/`. It contains 17 projects, including Kiku, the expanded electronics collection and Coaster. A separate **Demos & tools** shelf and filter expose Kiku's firmware renderer, the complete Dash device assembly, a preloaded Skylabs reference-flight replay, the glitch tester’s interactive 3D bench, ScopeLab, the MOSFET explorer and the lithography teaching model. These demos are searchable alongside the project collection without inflating its 17-project count or changing case-study navigation. The collection's category links and destinations remain usable without JavaScript; interactive content requires its supported browser capabilities.

The fullscreen opening presents TramTrace, the complete Dash device and Raspberry Pi card, with their physical components assembling and separating as the reader scrolls. Dash includes its enclosure, PCB, display, battery, speaker and wiring. Its idle OLED occasionally blinks through the small shared `assets/dash-idle-blink.js` helper, without a character controller or extra controls. Prepared hero assets move the CAD parsing and merging into a repeatable build step while retaining the exact triangle attributes, materials and original SVG silkscreens. `assets/v2-hero-assets.js` loads them; `assets/v2-assembly-models.js` remains the source factory and recovery path. `assets/v2-assembly.js` provides the scene and fitted soft component shadows, with staged, curved component motion in `assets/v2-hero-motion.js`. The surrounding charcoal gallery uses `assets/v2.css` and `assets/v2.js`; case-study styles/controllers are `assets/v2-case.css` and `assets/v2-cases.js`. Full-device provenance and build details are in [docs/v2-dash-hero.md](docs/v2-dash-hero.md).

The homepage no longer loads the optional particle, magnifier or ripple effects in `assets/v2-hero-loading.js` and `.css`. Real object posters remain visible while CAD prepares. Prepared lighting removes runtime environment convolution, and lossless index-byte compression reduces the model download. Hero startup follows proximity to the opening; direct links farther down the page do not need to load that scene first.

Assembly viewers load near the viewport and use one Disassemble/Assemble action, with varied component paths and a compact hover/tap identification readout. Rendering pauses offscreen and between changes; Dash's occasional blink uses the owning scene's normal draw scheduling. Reduced motion uses instant assembly poses and a still OLED; unavailable WebGL and JavaScript-disabled browsing retain still images and project navigation. Reading sections and project images are static; the legacy `v2-motion` assets are no longer loaded. The home offers a quick three-project overview, compact **Inside the builds** links and the four-card Framework composition. The later full-size Kiku feature is removed; `#work-kiku` remains on its overview row. The aircraft story now introduces `/v2/projects/`, with direct **Browse projects** links to `#collection`. The home retains the Skylabs overview and links to that story. Framework and aircraft source loading, reconstruction and GPU preparation still follow proximity or explicit navigation on their respective pages. Dash's case study contains one complete-device assembly and concise context, without the old prototype studio or character/timer/gesture controls.

Primary navigation is **Projects, About, CV, Contact, Book time**, with booking at `/v2/book/`. The shared generator, authored home and booking page, and Kiku template keep this order consistent. The top-level site remains at its existing route; this release updates `/v2/`. The [28 October loading comparison](docs/v2-dash-loading-results.md) predates the aircraft relocation and idle blink and remains a record of that earlier revision.

- Run `python scripts/build-v2-cases.py` to regenerate the case-study, collection and about pages from the original factual material.
- Run `python scripts/audit-v2.py` to check every v2 page, project inventory, linked assets, metadata and fragments, including untracked files.
- With Playwright installed, run `node scripts/verify-v2-browser.cjs` against the running preview for mobile, keyboard, search, CAD, fallback and reduced-motion acceptance checks. Optional environment variables: `V2_BASE_URL`, `CHROMIUM_EXECUTABLE`.
- Also run `node scripts/verify-v2-motion.cjs` and `node scripts/verify-v2-cad-motion.cjs` for responsive assembly choreography, idle/offscreen rendering, component-pose continuity and reverse scrolling. The motion check optionally saves review frames to `V2_SCREENSHOTS`.
- Hero asset rebuild and performance measurement details are in [docs/v2-hero-performance.md](docs/v2-hero-performance.md).
- Run `node scripts/verify-hardware-catalog.cjs` for the shared electronics viewers, exact reassembly, selection, keyboard, mobile layout and failure recovery. Export and source notes are in [docs/hardware-catalog.md](docs/hardware-catalog.md).
- Serve the repository root (for example `python -m http.server 8080`) and open `http://localhost:8080/v2/`.
- Design direction, image provenance and references are in [docs/v2-design.md](docs/v2-design.md).

## Engineering portfolio at `/v3/`

The v3 portfolio presents the accepted Skylabs aircraft-to-telemetry sequence within an engineering field notebook. It leads with Andrew's role, follows the data from the aircraft logger through the ground station and flight-review tools, then presents assembled TramTrace and Framework hardware with concise engineering evidence. Teaching tools, shared files, booking and the public CV remain directly discoverable.

`v3/index.html` is authored separately. `scripts/build-v3-pages.py` preserves the accepted interiors and their working controllers using `scripts/content/v3-interiors/` snapshots plus the separately authored Kiku template. Later v2 navigation and collection changes therefore do not alter v3. The collection contains 16 projects; teaching tools remain separate. Existing root and v2 routes are unchanged.

The aircraft controller and source geometry retain the approved two-destination transition: Aircraft and Telemetry. Skin clearance completes before the rigid explosion. Reduced motion, Save Data, short viewports and graphics failure retain static content and project links. The paper theme and self-hosted IBM Plex Sans / JetBrains Mono fonts live in `assets/v3.css`; dark CAD contexts retain their original colours and geometry.

- Run `python scripts/build-v3-pages.py` after editing maintained source content or the v3 evidence ledger.
- Run `python scripts/build-v3-pages.py --check` and `python scripts/audit-v3.py` before publishing. Both run in the Pages workflow.
- Run `node scripts/verify-v3-story-controller.cjs`, `node scripts/verify-v3-direct-transition.cjs`, `node scripts/verify-v3-film-peel.cjs` and `node scripts/verify-v3-aircraft-transport.cjs` for the approved animation contract.
- With a running repository preview, `node scripts/verify-v3-portfolio.cjs` covers responsive navigation, search, galleries, fallback preferences and real WebGL readiness. `--static-only` does not claim browser validation.
- The separate browser workflow runs on the `v3-field-notebook` review branch and uploads screenshots and a JSON report. Main publishes only after review.
- See [the design contract](docs/v3-field-notebook.md) and [validation coverage](docs/v3-portfolio-validation.md).
