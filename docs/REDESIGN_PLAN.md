# 25RMD — "The Walk": immersive 3D portfolio redesign plan

Status: plan, not built · Drafted 2026-12-05 · Art direction dealt by tasteskill v2: **The pinned poster** (seed 1391790275, saved in `.taste-skill/direction.json`)

---

## 1. The idea in one sentence

> On this page, **each of Daniel's six shipped products** becomes **a doorway he walks through**: the real screenshot of the site stands as a full-height portal frame, and the visitor follows a 3D Daniel through it into the world that product serves.

Competitor test: another developer can have a walking avatar. Nobody else can walk through *these six screenshots* into a Lagos wellness garden, a relief map of West Africa, a field of tokenised land and a storm of Solana memecoins. The worlds come from the work, not from "cool 3D".

How the dealt direction maps onto 3D: *the pinned poster* says "something stays put while everything else changes". Here **the thing that stays put is Daniel** — framed in roughly the same spot on screen, walking, while the world, the light and the time of day change around him. The second pinned element is the split name, **DANIEL** top-left and **UTHO** bottom-right, which hold the frame for the hero and return for the finale.

The live thing (one, built from the subject): **the finale sky is Lagos's real sky right now.** The rooftop scene at the end reads the current time in WAT and sets sun position and light; the contact card says "It's 21:40 in Lagos — I'll reply in the morning" (or "I'm at my desk"). Different on every visit, true, and it sells the "available for freelance" line better than a sentence does.

> Assumption to confirm: Daniel is Lagos-based. EE Wellness is in Lagos and Tomsu works across West Africa; if home is elsewhere, the opening street and the finale rooftop change city, nothing else does.

---

## 2. What exists today (must all survive)

Stack (keep — no migration): Vite 7, React 19, react-router 7, **three 0.182 + @react-three/fiber 9 + drei 10 + postprocessing**, GSAP 3.14, Lenis, framer-motion, Tailwind 4. Everything the 3D build needs is already installed.

| Content today | Where it goes in the new build |
| --- | --- |
| Name **DANIEL UTHO**, alias **25RMD** (cycles every 4s), "Software Developer" | Hero: split name in corners + h1; alias becomes the footer wordmark and the cycle stays (DANIEL UTHO ↔ 25RMD) |
| Nav: About · Works · Contact; mobile burger menu | Plain bar: wordmark + 3 links + "Hire me" button; links jump the camera to that chapter |
| Socials: x.com/r25aum, instagram.com/r25aum, github.com/25rmd | Hero corner + contact card + footer |
| "What I do" — 2 paragraphs | Chapter 1 (intro walk) — pinned statement |
| Stats: 6+ projects, 3+ years, 2 frameworks mastered, 100% passion | Chapter 8 (workshop) — physical counters. Recommend dropping "100% passion" (it's not a fact); keep if you insist |
| Skills: Frontend (React & Next.js, Three.js, WebGL, GSAP & Framer Motion, Tailwind) · Mobile (React Native, Expo, Swift, Kotlin) | Chapter 8 (workshop) — real objects on the workbench, each labelled in HTML |
| 6 projects (title, role, year, description, link, tags, cover image, website screenshot, mobile screenshots) from `src/data/projects.js` | Chapters 2–7, one world each; data file stays the single source |
| `/projects/:slug` detail pages + scroll restore on close | Kept as routes; entered by a camera dive into the portal; redesigned in the new type/palette |
| Contact copy, email 19thdanielutho@gmail.com, form → `mailto:` | Chapter 9 finale — visit card on the live Lagos rooftop |
| Footer © year + Back to top | Footer — cropped 25RMD wordmark, back-to-top becomes "walk back to the start" (camera rewinds) |
| Splash 0→100% counter | Becomes the **real** asset-loading progress (drei `useProgress`), same big-number gesture |
| Portrait photos `bw.jpg` / `color.jpg` | Reference for building the avatar; also used in the no-WebGL fallback and in the About chapter |

Removed (house rules / slop): rotating and dashed rings, orbiting dots, floating diamond, animated grid, blob spotlight, grain overlay, tracked uppercase micro-labels, pill tags, hairline dividers, Syne + Space Grotesk + Italianno trio.

---

## 3. The journey — chapter by chapter

One continuous world on a single camera rail. Scroll drives one number, `progress` 0→1. The time of day runs **night → dawn → day → dusk** across the walk, so the whole page is one day in his life and the colour arc itself carries the emotion (calm → bright → intense → euphoric release).

Scroll length ≈ 14–16 viewports. Each project ≈ 1.4 viewports (1 walking in, 0.4 dwelling). No pin lasts more than 3 screens without its content changing.

| # | Chapter | World & 3D assets | What Daniel does | DOM overlay (real HTML) | Light / mood |
| --- | --- | --- | --- | --- | --- |
| 0 | **Loader** | Black, the avatar silhouette builds from points as GLBs stream | — | Big 00→100 counter (real progress) | Black |
| H | **Hero — "Hi, I'm Daniel"** | His room/studio at night: desk, two monitors showing his code, a plant, window to a Lagos street with a passing yellow danfo bus | Stands centre, **waves**, eyes follow the cursor; after 3s idle he tilts his head toward the bottom of the screen and gestures "come on" | `h1` "Daniel Utho, software developer"; one sentence: "I build websites, mobile apps and WebGL worlds that feel alive."; button "Walk with me"; DANIEL / UTHO in corners; socials | Lamp-lit night, blue window light |
| 1 | **What I do** (intro) | He walks out the door onto the street; streetlights, generator hum, okadas parked, hand-painted shop signs | Walks toward camera, camera dollies backward | Pinned statement (≤ 25 words, 36px): first About paragraph; second paragraph follows as he reaches the first portal | Pre-dawn blue |
| 2 | **Black Lotus** (agency, 2025) | Portal = their site screenshot. Through it: a still black pond; a giant obsidian lotus opens petal by petal as he approaches; each petal edge catches light | Stops at the pond edge, crouches; lotus opens | Title, role, year, tags as plain text, description, **Visit site** · **Open case** | Night, single key light |
| 3 | **EE Wellness** (Lagos, web + app, 2025) | Courtyard garden: palms, stepping stones in shallow water, steam; two smooth standing stones are phones showing the two app screens | Walks the stepping stones, stretches, breathes | Same block + both mobile screenshots on the stones | Dawn, warm low sun |
| 4 | **Tomsu Foundation** (NGO, West Africa, 2025) | A walkable relief map of West Africa; pins rise where programmes run; little figures gather | Walks across the map; kneels at a pin | Same block | Full daylight |
| 5 | **Tracklearn** (EdTech, web + app, 2026) | Classroom: desks, chalkboard is the live dashboard screenshot; a paper-plane "AI tutor" loops the room | Sits at a desk, raises hand; plane lands in his hand | Same block + mobile screenshot on a desk tablet | Bright midday |
| 6 | **Platz** (Web3 land tokenisation, 2025) | A field of land that **cuts itself into parcels**; parcels lift into the sky as tokens, he steps from block to block upward | Jumps parcel to parcel, climbing | Same block | Afternoon, long shadows |
| 7 | **Precog** (Solana scam detection, 2025) | Above the clouds: a storm of coins; a lighthouse beam scans them — safe ones glow, scams crack and fall | Stands on the top parcel; the beam passes over him | Same block | Storm → breaks into golden light (the euphoric peak) |
| 8 | **About — the workshop** | Descends to a rooftop workshop: workbench with the tools that are his skills (a React atom spinning in a jar, a GSAP stopwatch, a phone in a vice for React Native, Swift and Kotlin as two labelled toolboxes…); four counters on a wall | Picks up tools as each skill line enters | Heading "What I work with", two skill lists, the stats | Late afternoon |
| 9 | **Contact — the Lagos rooftop (live thing)** | Rooftop over the lagoon & a bridge silhouette, city lights; **sky = real Lagos time now** | Sits on the parapet, turns, **waves again** (bookend) | Visit card: "Let's build something" + paragraph + email + form (mailto) + local time & reply line | Live sky |
| F | **Footer** | Camera pulls up and away, city becomes a field of lights | Tiny figure on the roof | Invitation + button, socials, ©, "Walk back to the start"; huge cropped **25RMD** wordmark | Night again — the day closes |

Each project chapter has the same three beats so the series reads as one poster changing: **approach the portal → step through (portal fills the screen) → dwell in the world while the text is on screen**. Repetition with change is where the richness comes from.

**"Open case"** → camera dives into the portal's screen → crossfade to `/projects/:slug` (DOM page, real screenshots large). Close → reverse dive, scroll restored exactly (existing `sessionStorage` logic reused).

---

## 4. The character

**Build the avatar from the two portraits you already have.** Options, best first:

1. **Commission / sculpt** a stylised Daniel in Blender (2–4 days of a 3D artist's time). Best likeness and style control.
2. **Image-to-3D** (Meshy, Tripo, Rodin or Avaturn) from `color.jpg`, cleaned up in Blender. Fast; needs retopology for clean rigging.
3. **Stylised base mesh** (e.g. a CC0 Quaternius character) customised to his hair, skin tone, glasses/clothes. Cheapest, least "him".

Style recommendation: **stylised, not realistic** — slightly larger head and hands, clean flat-shaded materials, about 15–25k triangles. Realism falls into the uncanny valley on the web and costs far more to light.

Rig with **Mixamo** (auto-rig), then pull clips: `idle`, `wave`, `beckon`, `walk`, `walk_back`, `crouch`, `sit`, `raise_hand`, `jump`, `look_up`, `pick_up`, `sit_on_ledge`, `turn_wave`. Retarget into one GLB, compress with `gltf-transform` (meshopt + KTX2). Target ≤ 2.5 MB for the character.

Walk that never skates:
- Position = `rail.getPointAt(progress)`; heading = curve tangent.
- Walk clip time is driven by **distance travelled**, not by the clock: `clip.time = (distance / strideLength) % clip.duration`. Scroll fast → he jogs; stop → crossfade to idle in 0.25s; scroll up → he walks backward (negative time scale).
- Each chapter has a **dwell segment** (flat spot in the progress→distance map) where he stops and plays that chapter's gesture.
- Head/eyes: look-at the cursor in the hero, the portal while approaching, the camera while dwelling. Clamp neck rotation.

---

## 5. Technical architecture

```
src/
  experience/
    Experience.jsx        // <Canvas> fixed behind the DOM; Suspense per chapter
    store.js              // progress, velocity, activeChapter (zustand — already a dependency of R3F)
    rail.js               // CatmullRomCurve3 for Daniel + offset curve for the camera
    CameraRig.jsx         // per-chapter camera shots blended with damping along the rail
    Character.jsx         // GLB, AnimationMixer, distance-driven walk, gestures, look-at
    Portal.jsx            // drei MeshPortalMaterial: screenshot frame → world inside
    Sky.jsx               // time-of-day arc; live Lagos time in the finale
    Effects.jsx           // postprocessing: tone mapping, light bloom on emissive only, DOF on dwell
    chapters/
      Studio.jsx Street.jsx BlackLotus.jsx EEWellness.jsx Tomsu.jsx
      Tracklearn.jsx Platz.jsx Precog.jsx Workshop.jsx Rooftop.jsx
  overlay/                // the real, accessible content; scrolls normally over the canvas
    Hero.jsx Intro.jsx ProjectStop.jsx About.jsx Contact.jsx Footer.jsx Nav.jsx Loader.jsx
  data/
    projects.js           // unchanged source of truth
    chapters.js           // each chapter's progress range, camera shot, gesture, light
  pages/ProjectDetail.jsx // redesigned
```

- **Scroll**: Lenis (kept) → GSAP ScrollTrigger on each overlay section writes into `progress`. The DOM is real and scrolls naturally; the canvas only listens. No scroll hijacking, browser find and screen readers still work, and the nav links are plain anchors.
- **Streaming**: only the current chapter and its neighbours are mounted (`activeChapter ± 1`); others are unmounted and their GLBs disposed. Portals hide every swap, so no pop-in is ever visible.
- **Assets**: GLB + meshopt, textures as KTX2 (basis), baked lightmaps for static scenes, `InstancedMesh` for coins, parcels, palms, figures, shop signs.
- **Performance budget**: first screen interactive ≤ 3.5 MB (studio + character); each chapter ≤ 3 MB, streamed ahead; ≤ 150 draw calls; 60 fps on an M1 / mid desktop GPU, 30+ fps on a mid-range Android. drei `PerformanceMonitor` drops DPR, shadows, DOF and particle counts when frames fall.
- **Phone**: same journey, portrait framing (Daniel in the lower third, text as a bottom sheet), DPR cap 1.5, half the particles, no DOF.
- **Fallbacks**: `prefers-reduced-motion` → camera cuts between chapter stills instead of flying, Daniel idles; no WebGL / weak GPU → a static page of pre-rendered chapter stills (rendered from the real scenes) with the same overlay — this also serves SEO and link previews.
- **Sound** (off by default, one toggle): a room tone per world — night street, garden water, classroom, storm, rooftop wind — crossfaded by `progress`.

---

## 6. Art direction for the DOM layer (from the dealt sheet)

- **Type**: one family, **Epilogue** (900 for display, 400/500 for text). Name at clamp(72px, 9vw, 140px), tracking −0.04em, leading 0.9. Body 17–19px. Five sizes maximum. Replaces Syne, Space Grotesk and Italianno.
- **Colour (UI only — the 3D world carries its own light)**: carmine `#9c1220` field for loader, nav-on-scroll and the footer; white ink; pale pink `#ffd9dc` button with carmine text (the only accent); charcoal `#2a2a2a` panels behind project text so screenshots keep their own colours.
- **Text over 3D**: every overlay block sits on a solid panel or over a calm area of the frame chosen per camera shot — never over a busy one, never with `mix-blend-mode: difference`.
- **Buttons**: one shape, square corners, ≥ 44px tall.
- **House rules apply to the overlay**: headlines two lines max at every width, one `h1`, a heading on every chapter, no eyebrow labels, no pills, no hairlines, no monospace, no index numbers, no gradients in the UI, no glass panels. Bloom in the 3D world is allowed only on emissive moments (lotus, lighthouse beam, city lights), never as a glow on UI.
- **Motion around the signature move**: staggered entrance for each overlay block (heading → text → screenshot, 60–90ms apart), press/hover/focus feedback on every control, and the camera itself as the moving picture.

---

## 7. Copy deck draft (to confirm)

- **h1**: Daniel Utho, software developer
- **Sub**: I build websites, mobile apps and WebGL worlds that feel alive.
- **Button**: Walk with me · secondary link: Skip to the work
- **Intro (pinned statement)**: existing paragraph 1, unchanged. Paragraph 2 unchanged.
- **Project block**: `{title}` / `{role} · {year}` / `{tags.join(' · ')}` / `{description}` / Visit site · Open case
- **About heading**: What I work with
- **Contact heading**: Let's build something — then the existing paragraph, email, form.
- **Live line**: "It's {HH:mm} in Lagos. {I'm at my desk | I'll reply in the morning}."
- **Footer invitation**: Got a project? · button: Email me

---

## 8. Build phases

| Phase | Work | Rough time (solo) |
| --- | --- | --- |
| 0. Foundations | Branch, folder structure, store, Canvas behind DOM, Lenis→ScrollTrigger→progress, chapter ranges, debug camera, Epilogue + tokens | 3–4 days |
| 1. Character | Avatar build, rig, clips, compression; distance-driven walk; idle/gesture blending; look-at | 1.5–2 weeks (parallel with 0 if outsourced) |
| 2. Spine | Rail curves, CameraRig with per-chapter shots, Portal component, time-of-day Sky, chapter streaming | 1 week |
| 3. Hero + intro | Studio and street, wave/beckon, split name, nav, loader with real progress | 4–5 days |
| 4. Six worlds | One per 3–4 days: Black Lotus → EE Wellness → Tomsu → Tracklearn → Platz → Precog | 3–4 weeks |
| 5. Finale | Workshop (skills & stats), live Lagos rooftop + contact card, footer, rewind | 1 week |
| 6. Project pages | Dive-in transition, redesigned `/projects/:slug`, scroll restore | 3 days |
| 7. Hardening | Perf budget, phone framing, reduced-motion, no-WebGL stills, sound, a11y pass, `lint.mjs` + `inspect.mjs` + screenshot critique rounds | 1 week |

**Total ≈ 9–11 weeks solo**; ~6 weeks with a 3D artist building the avatar and props in parallel. A useful first milestone: **phase 0–3 + one world (Precog or Platz)** as a vertical slice, to prove the walk, the portal and the frame rate before building the other five.

---

## 9. Asset sourcing

- **Make**: Daniel, the six hero objects (lotus, wellness stones, West Africa relief, classroom set, land parcels, lighthouse + coins), the studio. These carry the idea; they must be his.
- **CC0 libraries for filler**: Poly Haven (HDRIs, textures, props), Quaternius and Kenney (stylised props), ambientCG (materials). Lagos street dressing (danfo bus, okada, signs, generator) modelled stylised to match.
- **Real data**: West Africa relief from public elevation data (e.g. SRTM) simplified to a low-poly mesh.
- **Screenshots**: the existing `public/images/project-details/*` become the portal textures (re-export at 2048px wide, KTX2).

---

## 10. Open questions

1. Confirm Lagos as home city (drives the street and rooftop).
2. Avatar route: commission, image-to-3D, or stylised base mesh?
3. Keep "100% Passion" in the stats?
4. Sound: include, or leave the journey silent?
5. Project order: the plan uses a mood arc (Black Lotus → EE Wellness → Tomsu → Tracklearn → Platz → Precog), not data order. OK?
