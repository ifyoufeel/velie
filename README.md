# Volar

Waitlist landing page for Volar, sensor insoles that start from a phone scan, read pressure as you move, and are remade as a second pair from your own data.

It's a static site with no build step: plain HTML, CSS and JavaScript, plus a local copy of three.js r128 for the 3D insole.

## Run locally

```bash
npm run dev
```

Then open http://localhost:5173. Requires Node 20.11+. Any static server works too, for example `python3 -m http.server`.

## Structure

```
index.html            Page markup, section by section
css/main.css          All styles, in page order (tokens and base first)
js/pressure.js        Pressure model and heatmap renderer (window.VolarPressure)
js/insole.js          Three.js insole model for the scroll story and tuner (window.VolarInsole)
js/app.js             Page behaviour: hero video, scroll story, app console, tuner, gallery, waitlist
vendor/three.min.js   three.js r128 (MIT), served locally instead of from a CDN
assets/               Fonts (Archivo, Martian Mono), hero videos, poster, gallery images, favicon
```

## Waitlist

The forms in the hero and at the bottom of the page post to the URL in this tag in `index.html`:

```html
<meta name="volar:waitlist-endpoint" content="">
```

- **Empty (default):** preview mode. Nothing is sent, and the browser remembers the sign-up in `localStorage`.
- **Set to a URL:** each sign-up is sent as `POST` with JSON `{ "email": "...", "source": "hero" | "end" }`. Any 2xx response counts as success. Anything else shows an error and lets the visitor try again. Formspree, a serverless function or your own API all work, as long as the endpoint allows cross-origin requests from your domain.

## Deploy

Upload the repository root to any static host (Vercel, Netlify, Cloudflare Pages, GitHub Pages). There's no build command, and the output directory is the root.

## Notes

- Without WebGL the 3D scenes fall back to still images. Without JavaScript the page still reads top to bottom.
- `prefers-reduced-motion` is respected, and the footer's **Pause motion** button stops all animation.
- The footage and photography are reference placeholders, and every reading shown is sample data.
