# THE FACILITY

Browser-based first-person psychological survival horror. You are the sole IT
contractor for MLP — Molloy Park Legal & Procurement — locked inside an
abandoned-looking building from midnight to 6:00 AM while a nightly crew
rearranges the rooms. Something in the building is not on the crew roster.

No audio by design (deprioritized). The horror is visual: bodycam rendering,
grain, darkness, doors that should not be where they are.

## Requirements

- Node.js 18+ (tested on Node 24 / npm 11)
- A WebGL-capable browser (Edge/Chrome/Firefox). Edge/Chrome recommended.
- No audio hardware required.

## Install & Run

From `My STuff\Loose-Scripts\the-facility`:

```bat
npm.cmd install      # three.js is vendored locally; puppeteer-core is dev-only
npm.cmd start        # serves the game at http://localhost:5179
```

Open http://localhost:5179 in your browser, click **New Game (6 hours)**.

Note (Windows): plain `npm` may be blocked by PowerShell execution policy;
use `npm.cmd`.

## Controls

| Input | Action |
| --- | --- |
| Click canvas | Capture the mouse (look around) |
| `W A S D` | Move |
| `Shift` | Sprint (drains stamina) |
| `Mouse` | Look |
| `F` | Toggle flashlight (drains battery; brighter than ambient) |
| `Tab` / `M` | Large map overlay |
| `E` | Interact: pick up batteries / food / hats, use bed, meet IT, security console |
| `A/D` (in feeds) | Sweep between the 8 camera feeds while at the security console |
| `Ctrl+Shift+F` | Dev cheat: refill the flashlight battery (no light toggle) |
| `Esc` | Pause menu (mouse released) |

Interaction prompts appear at screen center when you look at a usable object.

## How It Plays

- **Shift length.** One run is 6 in-game hours (00:00 → 06:00); each game
  minute is 2.5 real seconds (~15 minutes per run of continuous surviving).
- **Hunger.** Rises while awake, faster while sprinting. Eat food pickups.
  Zero hunger triggers the dazed-blackout ending (run over).
- **Stamina.** Sprint drains it; walking regenerates it slowly. Exhausted =
  you walk.
- **Battery.** The flashlight drains 0.28/0.4/0.55 %/s (Casual/Standard/Nightmare
  — reference pacing). Find batteries across desk/shelf/cabinet spots; nine
  spawn per run from 20 rooms, each worth +45%.
- **Beds.** 21 beds are scattered in dorms/infirmary. Sleeping skips ahead
  but hunger keeps ticking — and IT keeps its own schedule during the skip.
- **Security console.** The monitor wall in the Security Office connects to
  8 camera feeds (Main Hall, Storage, Psych, Dorm A, Cafeteria, Medical,
  Lounge, Archive). Sit down and watch live while the night still burns
  real minutes — and while IT keeps its own schedule. A/D sweeps feeds.
- **Cafeteria.** The serving line is always stocked (6 rations, it's the
  reliable food room).
- **Accessories (4).** A hat, gloves(warmth), a photo ID badge and a cane
  are hidden in the building. Each one you carry makes you *eligible* for
  IT to manifest. Fewer accessories = longer safe stretches. The cane door
  (a door with a cane leaning beside it) only opens while you carry the
  cane — do you keep the cane that opens shortcuts, or dump it somewhere
  far from your route?
- **0:00 track events.** Every 10 in-game minutes, the building's nightly
  security system pings active access control tags for 5 seconds and your
  bodycam faithfully uploads your position to whoever is watching. During
  the ping a red marker with a pulsing ring appears on the minimap — it
  moves live with IT's real position (even when IT is hidden), because
  IT is being fed your coordinates every frame during the event. Don't
  be where it stops.
- **IT.** Roams the building permanently (reference mechanics): it
  manifests visibly only while you carry an accessory and your stamina
  is 70+, hides for 10 s if you stare at it from 16 m away, chases when
  it sees you within 14 m, loses interest after 4 s without sight and
  instead probes your last-known position. After each capture it retreats
  to the Psych Ward for a stretch.
- **06:00.** If you make it to dawn (with a grace window for the last
  stretch), the ending rolls: they let you out, re-badge you, and you do
  it again tomorrow. Basic food/lodging is payroll-deductible.

## Layout & Seed

The building has 23 connected rooms. A run seed shuffles door mechanism
`20%` of doors are true portal pairs (walk through, arrive somewhere
*coherent elsewhere* — same topology, non-euclidean traversal to break
repeated-passage mindmaps), one door is the cane door. Room names, signs
and the minimap stay fixed; the horror is *which* door goes where.

## Saves & Settings

Settings and mid-run autosaves (every 25 s) persist in
`localStorage` (`facility.settings.v1`, `facility.save.v1`). Continue
appears on the title screen after an autosave. Reset from the pause menu.

## Tests

```bat
node tests\layout.test.mjs   # layout/A*/LOS/door-geometry guards (no browser)
node tests\smoke.mjs         # headless Edge boot + ping + screenshots
node tests\smoke2.mjs        # minimap ping-forcing, blackout ending, rerun reset
node tests\smoke3.mjs        # door traversal + collision, IT movement/investigation
node tests\check_leafs.mjs   # numeric leaf pose check for all 38 doors
node tests\check_e.mjs       # [E] interact: tap open/toggle + re-press (input bugs)
node tests\check_investigate.mjs  # IT investigate progress + model sync
node tests\check_cam.mjs     # CCTV console + pickup-look freeze + cafeteria food
```

The smoke test screenshots land in `tests\shot_*.png`.

## Project Layout

```
index.html            entry + HUD/screens DOM (importmap → vendored three.js)
css/style.css         bodycam scanlines, HUD, screens
server.mjs            tiny static server, port 5179
src/
  main.js             Game class: loop, saves, track-ping, travel, endings
  core/state.js       constants + settings/state shapes
  core/input.js       keyboard/pointer-lock input
  nav.js              nav grid, A*, line-of-sight
  player.js           movement, stats, interaction ray
  entity.js           IT states (dormant/search/return/encounter)
  world/map.js        room/door/window defs + portal & cane-door seeding
  world/build.js      geometry/materials/instancing for the whole facility
  world/furniture.js  beds, ceiling hats, food/battery spots
  world/pickups.js    battery/food/hat/cane pickups + interaction
  minimap.js          HUD minimap + ping blip + big map overlay
  hud.js              bars, clock, log, prompt, ping banner
  postfx.js           bodycam shader (grain, barrel, vignette, glitch)
  ui.js               title/pause/settings wiring
vendor/three.module.js vendored three.js r160 (importmap 'three')
```

## Known Trade-offs

- Headless/software-GL (SwiftShader) runs at 2–5 fps: movement looks slow
  in `node tests\smoke.mjs` output — that is the renderer, not the game.
  On real GPU hardware it runs full rate.
- No audio, intentionally (deprioritized flag).
- Fog is dense on purpose; far rooms vanishing into black is the point.
