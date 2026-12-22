# Inkwell Railways — pixel edition

A cozy 2D pixel-art railway game in the spirit of Stardew Valley. Built for
iPad Pro in Safari (touch first), hosted on GitHub Pages.

## The idea

**Simple rules:** connect towns and farms with track. Trains carry passengers
and produce between stations. Every delivery earns coins.

**The power is customisation:** coins buy decorations, terrain paint, train
paint jobs, engines and station styles. Make the valley yours, forever.

## Look & feel

- 16×16 pixel tiles, top-down three-quarter view, warm Stardew-like palette.
- Everything drawn at integer zoom with no smoothing: crisp pixels.
- All art is generated in code (pixel generators + small hand-authored
  sprites), so there are no image assets to load.
- Chunky pixel UI: wooden frames, parchment panels, a pixel font.

## Technical shape

- Vite + plain JavaScript, Canvas 2D. No 3D engine.
- Static terrain pre-rendered into cached chunk canvases; animated water and
  y-sorted objects drawn per frame.
- Track is tile-based: each tile stores which of its four edges are joined.
  Trains move along the centre line (straight or quarter-circle curves).
- Saves to `localStorage`.

## Pull requests

| # | Story | Contents |
|---|-------|----------|
| 1 | Pixel foundation | Engine, camera (pan, pinch, integer zoom), tile world (meadows, forests, lakes, river, beaches), seasons, trees/rocks/flowers, pixel UI shell, save |
| 2 | Big world & track (1536² continent, mountains, rivers, islands, map view; track with curves, junctions, bridges, tunnels, undo) | Drag to lay self-connecting track, curves, junctions, bridges, buffer stops, eraser, undo |
| 3 | Towns & stations | ~150 settlements with streets, markets and farms; station tool with three styles; name plates |
| 4 | Trains | 3D-modelled pixel engines and cars in 32 headings, routing between stations, braking, platforms with passengers, steam, coins, train designer, follow camera |
| 5 | Decorate | General store with 40+ seasonal decorations, terrain painting (incl. ponds), station rename / five styles / flower boxes |
| 6 | Life | Real-clock day & night with lamps, lit windows and headlamps; weather (clouds, rain, snow, petals, leaves); birds, butterflies, ducks, fireflies; generated chiptune & ambience & train sounds; settings |
| 7 | Endless fun | Town request board (9 kinds) with rewards, five unlocks, four real-calendar festivals |

Each pull request is reviewed and its blocking issues fixed before merging into
`main`.
