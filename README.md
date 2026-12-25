# Oarful

A lightweight, physics-driven, QWOP-style single scull sprint game (200m & 500m) built with Phaser 3 and Vite.

- **Play live (desktop browser):** https://oarful.vercel.app
- **PM Case Study:** https://sameerbhagwat.vercel.app/oarful.html

## Controls

- **Q** (or **A** on AZERTY): Near oar — hold to drop blade and drive toward stern, release to lift and recover.
- **W** (or **Z** on AZERTY): Far oar — hold to drop blade and drive toward stern, release to lift and recover.
- **P**: Leg drive — slide seat toward bow and open torso.
- **O**: Recovery — slide seat toward stern and fold torso.
- **R**: Instant restart.
- **F2**: Toggle physics debug overlay (dev mode / `?debug=1`).

## Requirements

- Node.js LTS (see `.nvmrc`)
- npm

## Installation & Local Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

The production static bundle is output to `dist/`.

## Testing

Run the headless deterministic physics, telemetry, and UI regression test suite (55 tests via `node:test`):

```bash
npm test
```

## Deploying to Vercel

### GitHub + Vercel (Recommended)

1. Push this repository to GitHub.
2. In Vercel, click **Add New... -> Project** and import the repository.
3. Select the **Vite** framework preset.
4. Confirm build settings:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
5. Click **Deploy**.

### Vercel CLI (Alternative)

```bash
npm i -g vercel
vercel
```
