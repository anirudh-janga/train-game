# Inkwell Railways

A cozy 2D pixel-art railway game inspired by Stardew Valley. Lay track across one
huge hand-crafted-feeling continent (1536 × 1536 tiles, the same for everyone),
run trains between towns, earn coins and make the land yours. Resources are unlimited: you never run out, and nothing is ever locked behind coins (spending just takes your purse down to zero at most).
Mountains with snowy peaks and tree lines, rivers that flow downhill to the sea,
lakes, islands and shallow straits. It follows your real season, date and time.
Built for iPad in Safari; it also works with a mouse or trackpad.

### ▶ [Play Inkwell Railways](https://anirudh-janga.github.io/train-game/)

**Play:** https://anirudh-janga.github.io/train-game/. On iPad, *Share → Add to Home Screen* runs it full-screen.

## How to play
- **Look:** drag to wander, pinch to zoom (it settles on crisp pixel sizes). Zoom right out for the map of the whole continent; tap the map to fly there. Tap anything to learn what it is, how high or how deep.
- **Track:** press where the line should start and drag to where it should end. A ghost railway shows the route a surveyor would pick: long straights, few bends, round buildings and your decorations, crossing other lines only at right angles, never looping. Let go to build it, and the line dresses itself with signals, lamps at bridge ends, hedges beside farmland and seasonal flowers, bushes and benches in the meadows (free, removable, and Undo takes them away too). Start on an existing line or its end to branch off or carry it on; crossing a river or lake builds a bridge, a shallow strait gets a causeway bridge, the deep sea can't be bridged, and a line into a mountain becomes a tunnel. Two fingers move the map while planning: the ghost route stays, and dragging from its end marker carries it on.
- **Golden spike:** draw a line from one town to another and the game builds a station at each end and sends off a free train, with a headline in the Valley Gazette.
- **Industries and cargo:** sawmills, coal mines, granaries, fisheries and dairies dot the land, each with a sign showing what it makes. Every town shows what it wants in a bubble. Draw a line from an industry to a town that wants its cargo: the train loads up (you can see the logs, coal, hay, fish or milk in its wagons). Towns buy any cargo from elsewhere, but the one they want pays several times more, grows a new house at once and then they ask for something else; everyday trade grows them every few loads.
- **Years and eras:** the clock shows the year, starting in 1850. As the railway grows (stations, trains, bridges, tunnels, deliveries) the years roll on, and each era brings a new engine: the Kingfisher express in 1862, the Otter diesel in 1878 and the Dragonfly railcar in 1895. The Valley Gazette celebrates every milestone; recent headlines are on the request board.
- **Station:** tap a straight stretch of track (three tiles) to build a station. It's named after the town it serves; a city gets a grand brick station with a clock tower, a town a timber station, a village or the open country a little halt.
- **Train:** tap the track to open the train designer. Pick an engine (Bramble the tank engine is free; Otter the diesel, Kingfisher the express and Dragonfly the railcar cost coins), a paint job and up to 8 cars: coaches, dining cars, box vans, open wagons (carrying logs, hay, coal, pumpkins or apples by season and place), milk tankers and a guard's van. Name it and run it.
- Trains find their own way to the station they've visited least recently, stop at the platform while passengers board, and earn coins at every stop: more for longer journeys, bigger towns, and farm produce taken to towns. They wait for each other, turn back at the end of a line, and vanish into tunnels.
- Tap a train to see where it's going, follow it with the camera, repaint it, change its cars, or retire it.
- **Decorate:** the general store sells 40-odd things to plant and place: flower beds, tulips, roses, lavender, sunflowers, pumpkin patches, every kind of tree, hedges and topiary, benches, fountains, bird baths, beehives, picnic tables, bunting, gnomes, scarecrows, haystacks, milk churns, a windmill, semaphore signals, a water tower and more. Tap or drag to plant. The Paint shelf paints grass, wildflowers, farmland, dirt paths, sand and ponds. Everything follows the seasons.
- Tap a station to rename it, rebuild it in another style (country halt, timber, grand brick, seaside or alpine chalet) or give its platform flower boxes.
- **Life:** the valley follows your real clock. Dawn and dusk glow warm, and at night the lamps, cottage windows, stations and train headlamps light up while fireflies drift over summer meadows. Weather changes every couple of hours: cloud shadows, rain, snow, falling petals in spring and leaves in autumn. Birds fly over in flocks, butterflies visit the meadows and ducks paddle on the lakes.
- **Sound** is all made in the browser: a gentle chiptune that changes key with the season and slows at night, birdsong, crickets and owls, wind and rain, steam chuffs in time with the wheels, whistles on departure and a jingle for coins.
- **Town requests** (the scroll at the top): three at a time, from "connect these two towns" and "bring produce to the city market" to "make this station lovely", "bridge a river", "dig a tunnel" or "run three trains at once". Each pays coins, and finishing them unlocks festival lanterns, gold leaf, royal purple and aurora paints, and a cherry blossom station.
- **Festivals** follow the real calendar: the Blossom Festival (late March to mid April), the Midsummer Fair with fireworks (around 21 June), the Harvest Fair (late September) and Winter Lights (12 December to 6 January), with lights on every street and a tree in every square.
- **Settings** (the gear at the top): music, sounds and volume, and you can fix the season, the time of day or the weather.
- **Remove** takes away trees, rocks and your decorations (half the price back), as well as track (tap a platform to close a station); **Undo** steps back.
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
