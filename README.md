# Inkwell Railways

A cozy 2D pixel-art railway game inspired by Stardew Valley. Lay track across one
huge hand-crafted-feeling continent (1536 × 1536 tiles, the same for everyone),
run trains between towns, earn coins and spend them making the land yours.
Mountains with snowy peaks and tree lines, rivers that flow downhill to the sea,
lakes, islands and shallow straits. It follows your real season, date and time.
Built for iPad in Safari; it also works with a mouse or trackpad.

### ▶ [Play Inkwell Railways](https://anirudh-janga.github.io/train-game/)

**Play:** https://anirudh-janga.github.io/train-game/. On iPad, *Share → Add to Home Screen* runs it full-screen.

## How to play
- **Look:** drag to wander, pinch to zoom (it settles on crisp pixel sizes). Zoom right out for the map of the whole continent; tap the map to fly there. Tap anything to learn what it is, how high or how deep.
- **Track:** draw with one finger. Track curves and joins itself; crossing a river or lake builds a bridge, a shallow strait gets a causeway bridge, the deep sea can't be bridged, and a line into a mountain becomes a tunnel. Two fingers move the map while building.
- **Station:** tap a straight stretch of track (three tiles) to build a station. It's named after the town it serves; a city gets a grand brick station with a clock tower, a town a timber station, a village or the open country a little halt.
- **Train:** tap the track to open the train designer. Pick an engine (Bramble the tank engine is free; Otter the diesel, Kingfisher the express and Dragonfly the railcar cost coins), a paint job and up to 8 cars: coaches, dining cars, box vans, open wagons (carrying logs, hay, coal, pumpkins or apples by season and place), milk tankers and a guard's van. Name it and run it.
- Trains find their own way to the station they've visited least recently, stop at the platform while passengers board, and earn coins at every stop: more for longer journeys, bigger towns, and farm produce taken to towns. They wait for each other, turn back at the end of a line, and vanish into tunnels.
- Tap a train to see where it's going, follow it with the camera, repaint it, change its cars, or retire it.
- **Remove** erases track (tap a platform to close a station); **Undo** steps back.
- About 150 settlements: cities, towns, villages and hamlets, each with a name, population, streets, houses, shops, a church, market stalls and farmland that follows the seasons.
- More (stations, towns, trains, decorations) arrives story by story; see `PLAN.md`.
- Add `?season=summer` (or spring, autumn, winter) to the URL to peek at another season.

## Development
```
npm install
npm run dev      # local server
npm run build    # static site in dist/
```
Pushes to `main` deploy to GitHub Pages through `.github/workflows/deploy.yml`.
