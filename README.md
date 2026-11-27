# THE FACILITY

**A browser-based first-person psychological survival horror game.**

You are the sole IT contractor for MLP — Molloy Park Legal & Procurement. Your shift runs from midnight until 6:00 AM inside a building where rooms, doors and familiar routes cannot always be trusted.

The building has a nightly crew. Something else is inside.

No audio by design. The horror is visual: bodycam effects, darkness, strange room layouts, surveillance and an entity that may be closer than you think.

---

## Requirements

- Node.js 18 or newer
- npm
- A modern WebGL-capable browser (Chrome or Edge recommended)
- Windows, Linux or macOS

## Installation & Running

Clone the repository:

```bash
git clone https://github.com/blupix3l/the-facilityOC.git
cd the-facilityOC
```

Install dependencies:

```bash
npm install
```

Start the local server:

```bash
npm start
```

Open:

**http://localhost:5179**

On Windows PowerShell, use `npm.cmd` if the `npm` command is blocked by execution policy.

---

## Gameplay

### The Night Shift

- Your shift runs from **00:00 to 06:00**.
- One in-game minute equals **30 real-world seconds**.
- A complete uninterrupted shift takes approximately **3 real-world hours**.
- The game clock advances during normal gameplay.
- Reaching 06:00 triggers the dawn ending sequence.

### Difficulty

Three difficulty settings are available:

| Difficulty | Flashlight drain | Hunger drain | Sprint drain |
|---|---:|---:|---:|
| Casual | 0.28%/s | 0.10%/s | 18/s |
| Standard | 0.40%/s | 0.13%/s | 22/s |
| Nightmare | 0.55%/s | 0.17%/s | 26/s |

Difficulty also affects stamina regeneration, food effectiveness, capture penalties and IT's movement behaviour.

### Hunger

Hunger decreases over time.

- Food pickups restore hunger.
- Low hunger reduces movement effectiveness.
- Low hunger also affects stamina regeneration.
- Running out of hunger triggers the blackout ending.

### Stamina

- Sprinting consumes stamina.
- Walking and standing allow stamina to regenerate.
- Exhaustion prevents sprinting until stamina recovers.
- Low hunger makes stamina management more difficult.

### Flashlight & Battery

The flashlight consumes battery while switched on.

Battery drain depends on difficulty:

- Casual: 0.28% per second
- Standard: 0.40% per second
- Nightmare: 0.55% per second

Batteries can be found throughout the facility.

### Beds

Beds allow you to sleep and advance the in-game clock.

However, sleeping does not make the building safe. Hunger continues to decrease, and IT continues following its own schedule.

### IT

IT roams the facility permanently.

Its visible manifestation is conditional:

- You must carry at least one accessory.
- Your stamina must be at least 70.

IT can investigate your last known position, pursue you and retreat after encounters.

### Accessories

Accessories include:

- Hat
- Gloves
- Photo ID badge
- Cane

Accessories are hidden throughout the building.

Carrying accessories affects IT's ability to manifest. The cane also interacts with a special door.

### Security & Tracking Events

Every **10 in-game minutes**, a tracking event occurs.

- The event lasts 5 real-world seconds.
- A tracking indicator appears on the minimap.
- IT receives updated information about your position during the event.

Be careful about where you are when the tracking system activates.

### Security Camera System

The Security Office contains a CCTV console connected to eight camera feeds.

You can switch between feeds while using the console.

Camera feeds include areas such as:

- Main Hall
- Storage
- Psych
- Dorm A
- Cafeteria
- Medical
- Lounge
- Archive

### Doors & Portals

The facility contains 23 connected rooms.

Some doors use non-Euclidean portal behaviour, allowing traversal to a different connected location.

A special cane door requires the cane to open.

The building's room names, signs and minimap remain consistent, even when door connections behave unexpectedly.

---

## Controls

| Input | Action |
|---|---|
| W A S D | Movement |
| Mouse | Look around |
| Shift | Sprint |
| F | Toggle flashlight |
| E | Interact |
| M / Tab | Large map |
| Esc | Pause |
| A / D | Switch CCTV feeds while using the console |
| Ctrl + Shift + F | Developer shortcut: refill flashlight battery |

Click the game canvas to capture the mouse.

Interaction prompts appear when looking at usable objects.

---

## Settings

The game includes the following configurable settings:

| Setting | Range / Options | Default |
|---|---|---|
| Brightness | 0.60–1.60 | 1.20 |
| Mouse sensitivity | 0.30–2.20 | 0.60 |
| Field of view | 55–100 | 72 |
| Graphics quality | Low / Medium / High | High |
| Camera effects | Bodycam On / Flat Off | Off |
| Minimap | Always / Events Only / Hidden | Always |

Graphics quality changes take effect on the next run.

Settings are saved locally in your browser.

---

## Saves

The game uses browser `localStorage` for persistence.

Storage keys:

- `facility.settings.v1` — settings
- `facility.save.v1` — game save

Mid-run autosaves occur every 25 seconds.

The Continue option becomes available when a valid autosave exists.

Save data is stored locally in the browser and is not automatically synchronised across devices.

---

## Technology Stack

- JavaScript ES Modules
- Three.js 0.160.1
- HTML5
- CSS3
- Node.js
- Puppeteer Core for automated browser testing

Three.js is included locally through the `vendor/` directory.

No external API credentials are required.

---

## Project Structure

```text
the-facilityOC/
│
├── index.html
├── server.mjs
├── package.json
├── package-lock.json
├── README.md
│
├── css/
│   └── style.css
│
├── src/
│   ├── main.js
│   ├── ui.js
│   ├── hud.js
│   ├── player.js
│   ├── entity.js
│   ├── minimap.js
│   ├── nav.js
│   ├── postfx.js
│   │
│   ├── core/
│   │   ├── input.js
│   │   └── state.js
│   │
│   └── world/
│       ├── build.js
│       ├── furniture.js
│       ├── map.js
│       └── pickups.js
│
├── tests/
│
└── vendor/
    └── three.module.js
```

---

## Testing

The project includes automated layout, gameplay and browser smoke tests.

Run the layout test:

```bash
npm test
```

Additional tests:

```bash
npm run smoke
npm run smoke2
npm run smoke3
npm run checkleafs
npm run checkcam
npm run checkinv
npm run checke
```

The smoke tests use Puppeteer Core and a compatible browser installation.

---

## Known Limitations

- The game intentionally has no audio.
- Performance depends on browser and GPU capabilities.
- Software-rendered environments may experience significantly reduced frame rates.
- Saves and settings are browser-local.
- Graphics quality changes require starting a new run.

---

## Credits

**THE FACILITY**

Built with JavaScript and Three.js.

A silent place. A long night. A building that doesn't always behave.

**Good luck making it to 06:00.**