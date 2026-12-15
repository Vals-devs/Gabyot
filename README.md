# Language of Love — 22,000 Text Particles

A cinematic 3D generative WebGL artwork built with **React, TypeScript, Three.js, GLSL, and GSAP**, where approximately **22,000 multilingual SDF text particles** ("I Love You" in **117 languages**) weave together from below into a blooming translucent pink garden rose with a curved green stem, veined leaves, twinkling stardust, a 3D hero `"I Love You"` spotlight highlight, and synchronized soundtrack.

## Features

- **Procedural 4-Layer Cubic-Bézier Rose Geometry**: 38 sculpted petals arranged with balanced 360° golden-angle phyllotaxis, translucent backlit rose-silk shading, glowing emerald stamen center, curved stem, sepals, and 3 compound veined rose leaves.
- **117-Language 2D Euclidean SDF Text Atlas**: Resolution-independent `fwidth(sdf)` typography with RTL support, automatic glyph-coverage fallback, and clean non-overlapping curved text rows.
- **Cinematic Bottom-Up Sequence**: Begins low at the stem base as multilingual words weave the rose from scratch, blooms organically, dives into the spiral heart, spotlights a single glowing 3D `"I Love You"`, orbits in 3D, and concludes cleanly.
- **Responsive Full-Viewport Rendering & Quality Modes**: Supports High (22,000), Medium (15,000), and Low (9,000) particle densities plus optional interactive `OrbitControls` exploration.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/` in your browser.

## Production Build

```bash
npm run build
npm run preview
```
