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
- **Three tools: Look, Build, Undo.** Everything else runs itself. Tap a train to follow it, change its look or rename it; tap a station to restyle it.
- **Build:** press where the line should start and drag to where it should end. A ghost railway shows the route a surveyor would pick: long straights, few bends, round buildings and your decorations, crossing other lines only at right angles, never looping. Let go to build it, and the line dresses itself with signals, lamps at bridge ends, hedges beside farmland and seasonal flowers, bushes and benches in the meadows (free, removable, and Undo takes them away too). Start on an existing line or its end to branch off or carry it on; crossing a river or lake builds a bridge, a shallow strait gets a causeway bridge, the deep sea can't be bridged, and a line into a mountain becomes a tunnel. Two fingers move the map while planning: the ghost route stays, and dragging from its end marker carries it on.
- **Relax mode** (the film camera at the top): the game takes the camera and drifts from train to train, lingering on bridges, tunnel mouths, busy stations and trains passing, easing the zoom, with the interface hidden. Touch anywhere to take over again.
- **New lines are laid before your eyes:** survey pegs stake out the route and a little yellow works train lays the rails behind it. Long bridges become named stone viaducts and long tunnels get names too ("the Westhaven Viaduct"), labelled on the map and announced in the Gazette.
- **Stations come alive with traffic:** halts are rebuilt as stations and then grand terminals, houses, shops and stalls grow around busy stations, a road is laid into town, platforms gain lamps, luggage carts and water towers, and signals go up at junctions.
- **The railway manages itself:** stations appear at every town and industry a line reaches (also towns it passes through), lines between big towns are built as double track, and busy lines are doubled later so trains can pass. New trains enter service as the network grows (coaches for towns, wagons for industries), and when a new era arrives, older engines are swapped for the newest kind.
- **Golden spike:** draw a line from one town to another and the game builds a station at each end and sends off a free train, with a headline in the Valley Gazette.
- **Industries and cargo:** sawmills, coal mines, granaries, fisheries and dairies dot the land, each with a sign showing what it makes. Every town shows what it wants in a bubble. Draw a line from an industry to a town that wants its cargo: the train loads up (you can see the logs, coal, hay, fish or milk in its wagons). Towns buy any cargo from elsewhere, but the one they want pays several times more, grows a new house at once and then they ask for something else; everyday trade grows them every few loads. Industries with a station pile up stock you can see (logs, coal, sacks, churns, crates) and smoke away; ones without stand quiet. A town that receives three loads of timber, coal or grain opens a Works, which makes goods: a new cargo that towns start asking for.
- **Years and eras:** the clock shows the year, starting in 1850. As the railway grows (stations, trains, bridges, tunnels, deliveries) the years roll on, and each era brings a new engine: the Kingfisher express in 1862, the Otter diesel in 1878 and the Dragonfly railcar in 1895. The Valley Gazette celebrates every milestone; recent headlines are on the request board.
- Trains find their own way to the station they've visited least recently, stop at the platform while passengers board, and earn coins at every stop: more for longer journeys, bigger towns, and farm produce taken to towns. They wait for each other, turn back at the end of a line, and vanish into tunnels.
- Tap a train to see where it's going, follow it with the camera, repaint it, change its cars, or retire it.
- Tap a station to rename it, rebuild it in another style (country halt, timber, grand brick, seaside or alpine chalet) or give its platform flower boxes.
- **Life:** the valley follows your real clock. Dawn and dusk glow warm, and at night the lamps, cottage windows, stations and train headlamps light up while fireflies drift over summer meadows. Weather changes every couple of hours: cloud shadows, rain, snow, falling petals in spring and leaves in autumn. Birds fly over in flocks, butterflies visit the meadows and ducks paddle on the lakes.
- **Sound** is all made in the browser: a gentle chiptune that changes key with the season and slows at night, birdsong, crickets and owls, wind and rain, steam chuffs in time with the wheels, whistles on departure and a jingle for coins.
- **Town requests** (the scroll at the top): three at a time, from "connect these two towns" and "bring produce to the city market" to "make this station lovely", "bridge a river", "dig a tunnel" or "run three trains at once". Each pays coins, and finishing them unlocks festival lanterns, gold leaf, royal purple and aurora paints, and a cherry blossom station.
- **Festivals** follow the real calendar: the Blossom Festival (late March to mid April), the Midsummer Fair with fireworks (around 21 June), the Harvest Fair (late September) and Winter Lights (12 December to 6 January), with lights on every street and a tree in every square.
- **Settings** (the gear at the top): music, sounds and volume, and you can fix the season, the time of day or the weather.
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
