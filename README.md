# Inkwell Railways

A cozy 2D pixel-art railway game inspired by Stardew Valley. Lay track across a
valley, run trains between towns and farms, earn coins and spend them making the
valley yours. The valley follows your real season, date and time of day.
Built for iPad in Safari; it also works with a mouse or trackpad.

### ▶ [Play Inkwell Railways](https://anirudh-janga.github.io/train-game/)

**Play:** https://anirudh-janga.github.io/train-game/. On iPad, *Share → Add to Home Screen* runs it full-screen.

## How to play
- **Look:** drag to wander, pinch to zoom (it settles on crisp pixel sizes), tap things to see what they are.
- More tools (track, stations, trains, decorations) arrive story by story; see `PLAN.md`.
- Add `?season=summer` (or spring, autumn, winter) to the URL to peek at another season, or `?seed=12345` for a specific valley.

## Development
```
npm install
npm run dev      # local server
npm run build    # static site in dist/
```
Pushes to `main` deploy to GitHub Pages through `.github/workflows/deploy.yml`.
