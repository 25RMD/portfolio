# 25RMD: "The Walk", immersive build plan (v2)

Status: plan, decisions made (see §12) · 2026-12-05 · Builds on `docs/REDESIGN_PLAN.md` (v1) and the prototype already in `src/experience/`. v1 settled **what** the story is. This plan is about **how to make it feel**: detailed assets, a real character, sound, play, and a deliberate rise to a euphoric peak.

---

## 0. Where things stand

**Already working on `redesign/the-walk` (uncommitted):**
- One scroll-driven path through 11 chapters (`journey.js`): hero → about → six projects → skills → contact → end. Each chapter has a walk segment, a dwell segment, a camera shot, a light preset and a gesture.
- A character (`Character.jsx`): the three.js "Xbot" Mixamo mannequin, recoloured per vertex to suggest a suit and skin, with idle/walk clips and gestures added in code.
- Six project worlds, a studio, a street and a rooftop, all built from **procedural primitives** (boxes, cylinders, canvas textures).
- Screenshot portals, time-of-day atmosphere, bloom, the live Lagos clock, and the real HTML layer (`src/overlay/Home.jsx`) with all the old content.

**The gap between this and "the most immersive portfolio":**

| Today | Needed |
| --- | --- |
| Primitive geometry reads as a whitebox | Authored, textured, lit 3D assets with real silhouettes and surface detail |
| Recoloured mannequin; gestures aimed in code | A real stylised likeness of you, with hand-animated clips, facial expression, cloth and hair motion |
| You watch the scenes go by | Every world has something to touch, and the page reacts to how you scroll |
| Silent | Layered ambience and sound effects per world that rise with the story |
| Lighting is one hemisphere light plus a sun | Baked light, ambient occlusion, volumetrics and per-world colour grading |
| An even tempo from chapter to chapter | An emotional curve with a planned peak, a release and a payoff |

The story, the routes, the data and the overlay stay. **This plan rebuilds the art, the character and the feel on the same structure.**

---

## 1. Four pillars (every decision gets checked against them)

1. **Immersive**: no cuts and no loading screens after the first one. One continuous world, depth in every frame (foreground, subject, background), sound that lives in the space, and light that carries the time of day.
2. **Expansive**: scale shifts. Tight interiors open onto huge vistas: a studio becomes a street, a street becomes a continent, and the walk climbs into the clouds. At least three "reveal" shots where the camera pulls back and the world turns out to be much bigger than it seemed.
3. **Entertaining**: one toy per world, small surprises (secrets, reactions), and a character with personality who is fun to watch even when you stop scrolling.
4. **Euphoric**: a planned rise: calm → curiosity → wonder → tension → **release** (Precog's storm breaking into gold) → warmth (the rooftop). Light, camera, particles and sound all peak together, once. With no score, light and camera carry most of the lift; sound marks the turn with silence followed by a bright swell.

---

## 2. The opening (your idea, made specific)

**Loader (≤ 3 s on broadband).** A black screen and a big 00→100 counter that tracks real asset progress. At 100, a single warm desk lamp clicks on and the studio fades up out of darkness.

**Hero: "Hi, I'm Daniel".**
- Medium shot at eye level. You stand in your studio at night: monitors with scrolling code (live text rendered to texture), a plant, a lamp, posters, rain on the window, and the Lagos skyline with a yellow danfo passing below.
- **Wave**: a hand-animated wave with a smile (blendshape) and a small head tilt. It plays once on load, then again whenever the cursor rests on the character.
- **Life while idle**: breathing, blinks, weight shifts, and the eyes and head follow the cursor (clamped). After 4 s with no scroll you glance down at the bottom of the screen and **beckon**, and the scroll prompt appears.
- **Scroll prompt**: a plain label, "Scroll to walk with me", plus a small animated footprint pair that steps downward. It is not a mouse icon.
- **Overlay**: the h1 "Daniel Utho, software developer"; the sub "I build websites, mobile apps and WebGL worlds that feel alive."; DANIEL top-left and UTHO bottom-right; socials; the nav. The DANIEL UTHO ↔ 25RMD alias cycle is kept.
- **Click the character**: a reaction (a laugh, a shrug, a finger-gun) chosen at random, five of them. It's the first sign that the world responds.

**First scroll.** You turn, grab a jacket off the chair (a cloth sim baked as a clip), open the door, and the camera follows you out. This is the first **expansion**: the studio door opens onto the full street, deep in perspective.

---

## 3. The journey, world by world

Every project chapter has the same frame, so the six read as a series:
**approach the portal (the screenshot as a doorway) → step through (the portal fills the screen) → reveal shot → dwell with the text → one toy → leave by the far edge.**

The order is v1's mood arc. Each world lists its **hero artefact** (modelled in detail, the thing people remember), its **dressing** (supporting assets, mostly instanced), what **you** do, and **the toy** (what the visitor can play with).

| # | World | Hero artefact | Dressing | Character | The toy | Light / sound |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Lagos street at pre-dawn** (What I do) | A hand-modelled **danfo bus**: dents, painted slogans, a roof rack piled with bags, headlights with volumetric beams | Okadas, a generator with a flickering bulb, hand-painted shop signs (your skills as shop names: "React & Sons Ent.", "WebGL Motors"), overhead wires, puddles with reflections | Walks toward the camera, waves at a street vendor | Hover the danfo: the conductor leans out and calls a route (text bubble plus a voice clip); a click honks | Blue hour; distant traffic, generator hum, a rooster |
| 2 | **Black Lotus** | A **glossy black lotus**, about 4 m, with 24 petals of carved obsidian, iridescent edges and a gold-leaf core. It opens petal by petal as you approach | A mirror-still black pond, floating lanterns, fireflies, a mist layer | Crouches and touches the water; ripples spread | The cursor drags ripples across the pond; the lanterns bob | A single moon key and rim light; low drone and water drips |
| 3 | **EE Wellness** | **Two standing stones that are phones**: polished stone with real app screenshots inset as screens, wet with moss at the base | A courtyard garden: palms with swaying fronds, stepping stones in shallow water, a steam vent, koi, hanging plants | Steps from stone to stone, stops, takes a slow breath (the camera breathes too) | Scroll slowly and everything calms (the koi slow down, the steam thickens); scroll fast and the koi scatter | Dawn gold through the palms; birdsong, water, wind chimes |
| 4 | **Tomsu Foundation**, the big **expansion** | A **walkable relief map of West Africa** built from real elevation data (SRTM), with painted terrain, rivers that catch light, and pins that rise as glowing totems where programmes run | Tiny villages, figures that gather around the pins, and clouds below you once the camera cranes up | Walks across the continent and kneels at a pin; the camera cranes to a full-continent shot | Hover a country: it lifts slightly and shows its name | Full daylight; wind across the plains, a distant crowd murmur and talking drums from one of the villages |
| 5 | **Tracklearn** | A **classroom**: wooden desks with carved initials, a chalkboard that is the live dashboard screenshot, and a tablet on the desk showing the mobile app | A paper-plane "AI tutor" that loops the room leaving a chalk trail, floating formulas, a globe, a teacher's desk | Sits, raises a hand; the plane lands in your hand | Click the plane to throw it; it flies a new loop and draws your path in chalk | Bright midday through tall windows; a bell, pencil scratches |
| 6 | **Platz**, the climb | A **field that cuts itself into land parcels**: each parcel is a block of soil showing grass, roots and strata, with a glowing token coin set into its top | Fences, survey flags, a parcel grid that lifts off into the sky as a staircase | Jumps from parcel to parcel, climbing into the clouds | Hover a parcel to raise it, showing its "token ID"; click to flip it like a coin | Afternoon with long shadows; wind rising with the height, stone thuds as parcels land |
| 7 | **Precog**, **the peak** | A **lighthouse above the clouds**: a detailed stone tower and brass lantern room with a rotating Fresnel lens and a beam that scans | A storm of thousands of memecoins (instanced, each with a face), lightning in the clouds, rain | Stands at the top of the staircase as the beam passes over you | You aim the beam with the cursor: safe coins glow gold, scams crack and fall. When enough are scanned, **the storm breaks** | See the beat sheet below |
| 8 | **The workshop** (skills and stats) | A **workbench** where every skill is an object: a React atom in a glass jar, a GSAP stopwatch, a phone held in a vice (React Native), labelled toolboxes for Swift and Kotlin, a Tailwind spool of thread, a Three.js wireframe cube | Pegboards, string lights, a counter wall with **split-flap displays** for the stats (6+, 3+, 2, …) | Picks up each tool as its line enters | Click a tool and it does its thing: the atom spins up, the stopwatch runs, the flaps flip | Late afternoon into dusk; workshop ambience |
| 9 | **The Lagos rooftop** (contact, live) | The rooftop with a water tank, satellite dish and plastic chairs; the lagoon and Third Mainland Bridge in silhouette; **the sky is Lagos's real sky right now** | City lights (instanced), boats on the lagoon, kites | Sits on the parapet, turns, **waves again** (the bookend) | Your local time and Lagos time are both shown; at night, a click launches a small firework | Live sky; wind, the distant city, horns and a call to prayer or church bells depending on the hour |
| F | **Pull-away** (footer) | The camera rises until the city becomes a field of lights and you are a small figure on the roof | — | A tiny wave | "Walk back to the start" rewinds the whole journey at high speed, as a fun replay, in about 3 s | Night; the ambience thins to the studio's rain, as at the start |

### The euphoric peak (Precog), beat by beat

1. **Tension**: the light goes grey, rain streaks the lens, the coin storm thickens; heavy rain, rolling thunder and a low wind roar.
2. **Agency**: the beam is yours to aim. Every scan makes a small chime. Cracked coins fall away into the clouds.
3. **The break**: at a set point (or after 20 scans), lightning, **a full second of silence**, then the clouds part in one move. The sun pours in (volumetric god rays), every remaining coin turns gold and spirals upward around you, and one bright swell plays: a shimmer of coin chimes and open air, with birds coming back.
4. **Camera**: one sweeping crane shot from your feet up past the lantern to a sky full of gold.
5. **Release**: confetti-like gold particles drift down through the workshop chapter, so the peak spills over into the calm that follows.

---

## 4. The character: a real you

The mannequin is the single biggest thing between the prototype and a premium result. Plan:

1. **Model: a customised base mesh (decided).**
   - Start from a **CC0 stylised base character** with a clean, rig-friendly topology (Quaternius's modular characters, for example). Check the licence of whatever you pick before shipping.
   - Customise it in Blender against `public/images/color.jpg` and `bw.jpg`: head shape and proportions, skin tone, short black hair (sculpted mesh or hair cards), black sunglasses, grey suit, white shirt, navy tie. This matches the look the prototype already suggests with vertex colours.
   - Style: **stylised, not realistic**, with a slightly larger head and hands and clean shapes. 20–30k triangles, one 2K texture atlas painted in Blender (Texture Paint) or with flat colour regions plus an AO bake.
   - Goal: recognisably you at a glance (silhouette, glasses, suit), not a portrait. The sunglasses do a lot of the work, and they also save you from animating eyes up close.
2. **Face**: shape keys made by hand in Blender: blink, smile, mouth open, brows up. Four is enough. The sunglasses hide the eyes, so head turns do the "looking".
3. **Rig and clips**: Mixamo auto-rig, then Mixamo clips: idle (×2 variants), wave, beckon, walk, jog, walk-back, crouch, kneel, sit, raise-hand, jump, climb-step, catch, pick-up, look-up, cheer, sit-on-ledge, turn-and-wave, and 5 click reactions. Combine them into one GLB with the NLA editor. Tweak the three that are seen most (wave, beckon, cheer) by hand so they feel like yours rather than stock.
4. **Secondary motion**: jacket and tie on spring bones (or `@pmndrs` wobble-style springs), foot IK for stones and parcels, head and eye look-at with clamps, and a lean into turns that follows the path's curvature.
5. **Walk that never skates** (already designed in v1): clip time comes from distance travelled; a fast scroll blends to the jog, a stop crossfades to idle, and scrolling up plays the walk-back.
6. **Budget**: ≤ 3 MB as GLB (meshopt + KTX2), loaded with the hero.

---

## 5. The asset pipeline

**Blender is the source of truth.** Procedural code only for things that move by rule (coins, parcels, ripples, particles).

- **One `.blend` per world** in `art/` (kept out of the repo with Git LFS or a shared drive), exported to `public/models/<world>.glb`.
- **Lighting is baked**: lightmaps and AO for static meshes, baked in Blender (Cycles) to a second UV set. Dynamic lights only for the character and the hero moments (the lotus glow, the beam, the god rays).
- **Compression**: `gltf-transform optimize --compress meshopt --texture-compress ktx2`; `<Gltf>` / `useGLTF` with the meshopt decoder and KTX2 loader.
- **Instancing**: palms, coins, parcels, figures, city lights, okadas, signs: `InstancedMesh` or drei `<Instances>`.
- **Sources for filler** (CC0): Poly Haven (HDRIs, textures, props), Quaternius and Kenney (stylised props), ambientCG (materials). Restyle them to match: one palette per world, consistent texel density.
- **Hero artefacts are made, not downloaded**: the danfo, lotus, phone stones, West Africa relief, classroom, parcels, lighthouse and workbench carry the identity.
- **Real data**: West Africa from SRTM or Natural Earth, decimated to about 80k triangles with a painted texture.
- **Portal textures**: re-export the six screenshots at 2048 px wide as KTX2.

**Per-world budget**: ≤ 3–4 MB streamed ahead of time, ≤ 150 draw calls, ≤ 400k triangles on screen.

**Asset checklist (hero detail level):**

| Asset | Detail notes |
| --- | --- |
| Studio | Desk, chair, 2 monitors (live code texture), lamp, plant, posters of your work, window with rain shader, cables |
| Danfo bus | Bodywork dents, decals, roof rack and luggage, interior seats, a conductor figure |
| Lotus | 24 petals with a sculpted normal map, a thin-film iridescence shader, a gold core and emissive stamens |
| Phone stones | Polished granite material, bevelled screen inset, moss decals, wet sheen |
| West Africa relief | Painted terrain, rivers as a separate glossy mesh, pin totems |
| Classroom | Desks, chairs, chalkboard, globe, windows, a paper plane with a chalk trail |
| Parcels | 5 soil-strata variants, grass cards, token coin inlays |
| Lighthouse | Stone tower, brass lantern room, Fresnel lens with refraction, a volumetric beam |
| Coins | 1 mesh, 6 face textures (in an atlas), crack variant via a shader |
| Workbench | Every skill object, the split-flap counter wall, pegboard |
| Rooftop | Water tank, dish, chairs, parapet, Lagos skyline, Third Mainland Bridge, lagoon |

---

## 6. The look: rendering and post-processing

- **Materials**: stylised PBR (painted albedo, real roughness and metalness) with baked AO. No flat-shaded whitebox.
- **Light**: an HDRI per world for reflections only, a baked lightmap for diffuse light, and one shadow-casting key for the character, using cascaded shadows only where the camera is wide.
- **Atmosphere**: height fog with a noise field, volumetric light where it matters (danfo headlights, palms at dawn, Precog god rays), dust and firefly particles.
- **Post** (`@react-three/postprocessing`): N8AO (ambient occlusion), bloom on emissive only, depth of field during dwells (focus on you), a per-world **colour LUT**, a gentle vignette, and chromatic aberration only during the storm.
- **Transitions**: the existing `Portal.jsx` (screenshot doorway) carries every world change, so streaming swaps are never seen.
- **Camera language**: walk = steady follow; dwell = composed shot; reveal = crane or pull-back; peak = sweeping orbit. Scroll velocity adds a touch of FOV and camera lag, so fast scrolling feels like speed.

---

## 7. Sound: ambience only (decided)

No music. Sound is the world itself, so it stays honest and is a solo job.

- **Off until the visitor opts in.** A clear "Sound on" button in the hero, remembered for the visit. The page works fully silent.
- **Per-world ambience beds**, crossfaded by `progress` (two playing at once at most, during walks between worlds):
  studio rain and keyboard → Lagos street (generator, traffic, a rooster) → still water and drips → birdsong, fountain and wind chimes → plains wind and distant drums → classroom chatter and a bell → rising wind → storm → open sky and birds → workshop → rooftop wind and the city.
- **Spot sounds** placed in 3D (Web Audio `PannerNode`), so they pan as the camera passes: the danfo, the generator, the koi pond, the lighthouse mechanism.
- **Interaction sounds**: the danfo honk, the conductor's call, ripples, beam-scan chimes, coin cracks, the split-flap clatter, footsteps matched to the surface (tile, tarmac, stone, grass, soil, roof).
- **The peak** is built from sound design, not a score: storm → a second of silence → a shimmer of coin chimes and open air (see §3).
- **Tech**: one `AudioContext`, a gain node per bed driven from the render loop, Opus-in-WebM with an AAC fallback, ≤ 400 KB per bed (30–60 s seamless loops).
- **Sources**: Freesound (filter to CC0) and Sonniss GDC bundles (royalty-free), plus your own phone recordings of Lagos streets, which are the most authentic thing on the list.

---

## 8. Play and secrets

- Click on the character: 5 random reactions.
- One toy per world (above).
- **Scroll velocity**: fast scrolling makes the character jog and stirs the wind and particles; a full stop makes them turn and look at the camera.
- **Hidden collectibles**: a small golden "25" token is tucked into each world (6 in all). Find them all and the finale fireworks spell **25RMD**. Shareable, and it rewards a second visit.
- **Keyboard**: arrow keys and space walk between chapters; `M` mutes; `Esc` closes a case study.

---

## 9. All your content stays

Nothing from the current site is dropped. The mapping is in v1 §2 and still holds:
name and alias cycle, nav, socials, the two About paragraphs, the four stats (including "100% Passion", kept), both skill lists, all six projects with every field from `src/data/projects.js`, the `/projects/:slug` case pages (entered by a dive into the portal, with scroll restored on return), the contact copy, email and mailto form, the footer and back-to-top, and the loader counter.

All text stays **real HTML** in the overlay (selectable, findable, read by screen readers, indexed). The 3D canvas is decoration (`aria-hidden`).

---

## 10. Performance, devices and fallbacks

- **Streaming**: mount the current chapter ±1; dispose of the rest. Preload the next world's GLB while the current one is in its dwell.
- **Tiers** via drei `PerformanceMonitor` and a GPU check at load:
  - **High** (desktop, M-series): all of it.
  - **Mid**: no DOF or volumetrics, half the particles, DPR 1.5.
  - **Low / phone**: baked-only light, no AO, a quarter of the particles, DPR ≤ 1.5, portrait framing (the character in the lower third, text as a bottom sheet).
- **Targets**: 60 fps on an M1 or mid desktop GPU, 30+ fps on a mid-range Android; first view interactive ≤ 4 MB.
- **Reduced motion**: the camera cuts between chapter stills, the character idles, and there are no particles or shake.
- **No WebGL**: a static page of pre-rendered stills from the real scenes with the same overlay. This also gives the OG images.

---

## 11. Build order from where you are now

| Phase | Work | Est. (solo) |
| --- | --- | --- |
| 0. Commit the prototype | Commit what's on `redesign/the-walk` as the whitebox baseline | ½ day |
| 1. **Vertical slice** | Customised base-mesh character + hero studio fully art-directed + street + **Precog** with ambience and the storm break. This proves the look, the peak and the frame rate before anything else is built | 4–5 weeks |
| 2. Asset pipeline | `art/` Blender files, export and compress script (`npm run assets`), KTX2 and meshopt loaders, streaming per chapter | 3–4 days (inside phase 1) |
| 3. Remaining five worlds | Black Lotus → EE Wellness → Tomsu → Tracklearn → Platz: one per 4–6 days including toys | 4–5 weeks |
| 4. Finale | Workshop, rooftop with live sky, pull-away, rewind, collectibles payoff | 1–1.5 weeks |
| 5. Sound | Gather and loop ambience beds, spot and footstep sounds, crossfade by `progress` | 1 week |
| 6. Case pages | Portal dive into `/projects/:slug`, redesigned pages | 3–4 days |
| 7. Hardening | Tiers, phone framing, reduced motion, no-WebGL stills, a11y, cross-browser, Lighthouse | 1–1.5 weeks |

**About 13–16 weeks solo** (decided: no outside help). Ways to keep it in hand:
- Build hero artefacts first and dress worlds with restyled CC0 kits; don't model filler.
- Cap each world at 6 working days. Unfinished dressing can ship later; the toy and the hero artefact can't.
- Ship after phase 4 if needed (all content is in the overlay from day one); sound and the case-page dive can follow.

The **vertical slice is the decision point**: if the hero plus Precog doesn't make people say "whoa", fix the look there before building more worlds.

---

## 12. Decisions (made 2026-12-05)

| Question | Decision |
| --- | --- |
| Character route | Customised CC0 base mesh, rigged with Mixamo (§4) |
| Sound | Ambience and sound effects only, no music (§7) |
| Outside help | None; built solo (§11) |
| Collectibles and secrets | In: six hidden "25" tokens, finale fireworks spell 25RMD (§8) |
| Home city | Lagos (street, rooftop, live sky) |
| "100% Passion" stat | Kept |
| Project order | Mood arc: Black Lotus → EE Wellness → Tomsu → Tracklearn → Platz → Precog |
