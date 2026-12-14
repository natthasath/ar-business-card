# 🎉 AR Business Card

An augmented-reality digital business card for Natthasath Saksupanara. Scan the QR code on the printed card, point the phone camera at either side of the card, and a 3D mascot appears standing on it. It runs in the mobile browser, so there is no app to install.

![AR Business Card](images/banner.svg)

### 💎 About

The site is a static bundle hosted on Vercel at [business-card.codeinsane.dev](https://business-card.codeinsane.dev).

- **App bundle**: a prebuilt React + three.js app in `public/assets/`. It contains the intro screen, the procedural mascot, the 3D scene, and the contact sheet (share and vCard).
- **AR tracker** (`ar-tracker-9y0Z8drs.js`): hand-written. It opens the rear camera, runs MindAR image tracking, and passes the card's pose to the scene.
- **Image targets** (`targets/card.mind`): compiled from both card faces. MindAR detects feature points in each camera frame and matches them against this file, so only this card triggers the mascot.

### ✨ Features

- Image tracking on **both sides** of the card. The mascot follows the card as it moves.
- Tap the mascot to make it wave, celebrate, or nod.
- Contact sheet with share, copy link, and save to contacts (vCard).
- **No card? View in 3D**: an orbitable 3D studio fallback for desktop, or when camera access is denied.
- Printable card page at [`/card`](https://business-card.codeinsane.dev/card). It prints the front and back at 90 × 54 mm, and the QR code links back to the site.

### 🧊 Folder Structure

```text
public/                     # deployed as-is (Vercel outputDirectory)
├── index.html              # AR app entry
├── favicon.svg             # business-card favicon
├── apple-touch-icon.png
├── assets/
│   ├── main-NsAr2Kx9.js            # app bundle (prebuilt)
│   ├── ar-tracker-9y0Z8drs.js      # camera + MindAR tracking (hand-written)
│   ├── mindar-image.prod-*.js      # MindAR 1.2.5 (+ controller-*, ui-* chunks)
│   └── browser-*.js / *.css / *.woff2
├── card/
│   ├── index.html          # printable card, ?face=front|back renders one face
│   ├── card-front.png      # target image + 3D card texture
│   ├── card-back.png
│   ├── artwork.png
│   └── qr.svg              # QR → https://business-card.codeinsane.dev
└── targets/card.mind       # compiled MindAR image targets
tools/build-targets.mjs     # renders card faces and compiles card.mind
vercel.json
```

### ✅ Requirements

- [Node.js](https://nodejs.org/) 22+
- [Google Chrome](https://www.google.com/chrome/), used headless by `build-targets.mjs`
- [Vercel CLI](https://vercel.com/docs/cli), for deployment

### 🚀 Installation

There is no build step. Serve `public/` locally:

```shell
npx serve public
```

> [!IMPORTANT]
> Browsers only allow camera access on HTTPS or `localhost`. Testing AR on a phone over a LAN IP will fail at the camera step. Use a Vercel preview deployment instead.

### 🐳 Deployment

```shell
vercel deploy --prod
```

| Setting | Value |
|---|---|
| Domain | `business-card.codeinsane.dev` |
| DNS (Cloudflare) | `CNAME business-card → 8e510d25da3e5af9.vercel-dns-017.com`, **DNS only** (grey cloud) |
| Cache | `/assets/*` is served `immutable` for 1 year, so rename a file whenever its content changes |

### 🏆 Usage

1. Open [business-card.codeinsane.dev](https://business-card.codeinsane.dev), or scan the QR code on the back of the card.
2. Tap **Start AR · Scan my card** and allow camera access.
3. Point the camera at either side of the card. Tap the mascot to interact.

| URL | Opens |
|---|---|
| [`/`](https://business-card.codeinsane.dev) | Intro screen with AR and 3D options |
| [`/?mode=preview`](https://business-card.codeinsane.dev/?mode=preview) | 3D studio directly |
| [`/?quality=low`](https://business-card.codeinsane.dev/?quality=low) | Lower pixel ratio and fewer particles, for older phones |
| [`/card`](https://business-card.codeinsane.dev/card) | Printable card (Print / PDF at 90 × 54 mm) |

**Rebuild image targets** after any change to the card design:

```shell
node tools/build-targets.mjs
```

This renders `/card/?face=front|back` to `public/card/card-*.png` and compiles both into `public/targets/card.mind`.

### ⚠️ Troubleshooting

| Symptom | Fix |
|---|---|
| Card is not recognized | Use even lighting and matte stock, since glossy prints reflect light. Keep the whole card in frame. |
| Back side is tracked less reliably than the front | Expected: the back has about 26 feature points, the front about 159. Scan the front, or add more visual texture to the back and rebuild the targets. |
| AR stopped working after editing the card | The printed design no longer matches `card.mind`. Run `node tools/build-targets.mjs` and redeploy. |
| `build-targets.mjs` hangs at "compiling" | Chrome needs a GPU for compiling. Don't add `--disable-gpu`. |
| Camera error on the phone | The page must be served over HTTPS, and the camera must not be in use by another app. |

### ✉️ Contact

**Natthasath Saksupanara** — Computer Technical Officer, NIDA  
natthasath.sak@gmail.com
