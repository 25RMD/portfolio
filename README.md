# Daniel Utho — Interactive Portfolio

An immersive, scroll-driven 3D portfolio. Instead of a static page, visitors follow an animated character on a walk through a series of 3D "worlds", one per project, before arriving on a rooftop for the contact section. A regular HTML layer sits on top so all content stays readable, accessible and indexable.

**Live site:** [danielutho.vercel.app](https://danielutho.vercel.app)

## Highlights

- **Scroll-driven camera journey.** One continuous path through chapters (hero → about → projects → skills → contact), each with its own camera shot, lighting preset and character gesture (`src/experience/journey.js`, `CameraRig.jsx`).
- **Animated character.** A rigged 3D character with idle/walk clips and code-driven gestures (`Character.jsx`).
- **Per-project worlds.** Procedurally built scenes for each featured project, with screenshot "portals" into the work (`worlds/`, `Portal.jsx`).
- **Atmosphere.** Time-of-day lighting, bloom and other post-processing, ambient sound and a live Lagos clock.
- **Content-first overlay.** Copy and project data live in plain JS modules (`src/overlay/content.js`, `src/data/projects.js`) and render as real HTML, so the site works for search engines and screen readers.
- **SEO basics.** Sitemap, robots.txt and web manifest.

## Tech stack

- **React 19** + **Vite**
- **Three.js**, **React Three Fiber**, **Drei**, **@react-three/postprocessing**
- **GSAP**, **Framer Motion**, **Lenis** (smooth scroll)
- **Tailwind CSS 4**, React Router

## Project structure

```
src/
├── experience/      # 3D scene: camera rig, character, journey, worlds, sound
│   └── worlds/      # home, project and rooftop scenes
├── overlay/         # HTML content layer on top of the canvas
├── components/      # project detail views
├── data/            # project data
└── hooks/
docs/                # design and build plans
```

## Running locally

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # production build in dist/
npm run preview
```

## Design notes

The thinking behind the redesign is written up in [`docs/REDESIGN_PLAN.md`](docs/REDESIGN_PLAN.md) and [`docs/IMMERSIVE_PLAN.md`](docs/IMMERSIVE_PLAN.md).
