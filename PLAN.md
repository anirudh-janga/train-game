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


## Part two: the Railroad Tycoon pass

### What players loved in Railroad Tycoon (and Railway Empire, Transport Tycoon)

1. **Supply chains you can see.** Farms, forests, mines and fisheries make
   goods; mills and towns want them. Linking a producer to the place that
   wants its cargo, and watching a train of logs or coal roll in, is the
   heart of those games.
2. **Towns that grow because of you.** A sleepy village served by your line
   turns into a busy town: new houses, more passengers, a bigger station.
3. **Train-watching.** Long mixed trains with their loads on show, crossing
   viaducts and plunging into tunnels: players spend hours just watching.
4. **A first train fast.** Build a line, place two stations, and a train is
   earning within a minute.
5. **Eras and a locomotive roster.** Old 4-4-0s give way to Pacifics and
   diesels; each new engine is an event.
6. **The newspaper.** Headlines celebrating your railway ("Golden spike
   driven at Foxbury!") made every milestone feel historic.
7. **Grand engineering.** Viaducts, trestles, tunnels and big terminals made
   the railway feel heroic.

What we leave out, to stay cozy: stock markets, rival companies, bankruptcy,
crashes and timetables.

### Stories

| # | Story | Contents |
|---|-------|----------|
| 8 | Grand railways | Bold, readable track: warm ballast embankment with outline and shadow, chunky sleepers, bright steel rails; timber trestles and stone viaducts with piers in the water; tunnel portals; default zoom shows the detail |
| 9 | Golden spike | Drag a line from one town to another and the game builds a station at each end and sends off a train, with a newspaper headline |
| 10 | Industries & cargo | Farms, sawmills, mines, fisheries and dairies across the land; towns show what they want in bubbles; trains carry the right cargo (loads visible in the wagons) and deliveries pay well and grow towns (new houses pop up) |
| 11 | The Gazette & eras | A newspaper with headlines for milestones; years pass as the railway grows, and each era brings a new locomotive with a celebration |

## Part three: a world that builds itself

You draw lines; the land answers. Every story turns something the player
does into something the world grows by itself.

| # | Story | Contents |
|---|-------|----------|
| 12 | Living stations | Stations count their calls and upgrade themselves (halt → station → grand terminal) with scaffolding and a Gazette headline; new houses, shops and stalls grow into a district around each busy station; a dirt road is laid from the station into town; water towers, luggage carts and lamps appear on busy platforms; signals stand at junctions |
| 13 | Relax mode | A film-camera button hands the camera over: it drifts between trains (preferring bridges, tunnels and stations), eases the zoom, hides the toolbar; a tap gives control back |
| 14 | Busy industries | Served industries pile up stock you can see (log piles, coal heaps, sacks, crates, churns) and puff smoke; unserved ones stand idle. Towns that receive raw materials found a Works that makes goods, a new cargo other towns ask for |
| 15 | Works trains & landmarks | New lines are laid in front of your eyes by a little works train with survey pegs ahead of it; long bridges become named viaducts and long tunnels named tunnels, labelled on the map with a Gazette headline |
