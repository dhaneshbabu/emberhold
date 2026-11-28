# Emberhold

A small real-time strategy game in the spirit of Age of Empires II. You start with a Town Center and a few villagers. Gather food, wood and gold, raise houses, farms and barracks, train an army and burn down the enemy Town Center before they burn yours.

**Play it here: https://dhaneshbabu.github.io/emberhold/**

It runs in any recent desktop browser. Nothing to install, no account needed. A mouse is best: right-click to give orders, right-drag to move the camera.

## Playing

**Against the computer:** pick Easy, Standard or Hard on the main menu. The first attack comes after about 13, 9 or 7 minutes.

**Against a friend over the internet:** both open the link above and choose *Online with a room code*. One of you clicks *Host a game* and reads out the 4-letter code. The other types it in and the match starts.

The two browsers talk to each other directly once the code has introduced them. When a network won't allow that, traffic goes through a free relay instead, and the label at the top shows *Relayed (may lag)*. If a connection drops, the game pauses for up to 90 seconds while it reconnects. A friend who closed the tab can open the page again and type the same code to get back into the same match.

**On the same Wi-Fi without the internet:** one computer runs the small server in `server/`:

```
node server/emberhold-server.js
```

It needs only Node.js (version 16 or newer) and no other files. It prints an address like `http://192.168.1.20:8080`. Both players open that address and choose *Two players on this network*.

The in-game *How to play* screen lists every control. A few worth knowing: QWER / ASDF / ZXCV press the buttons in the order grid, B rings the town bell (villagers shelter and the Town Center fires more arrows), and G shows the frame rate.

## How it's built

The game is a single HTML page with no build step at runtime. The page is assembled from the files in `src/`:

| File | What it holds |
| --- | --- |
| `src/sim.js` | The simulation: map generation, units, buildings, economy, combat, pathfinding, the AI and network snapshots. Plain JavaScript that also runs under Node for tests. |
| `src/tex3.js` | Procedural textures: terrain, water mask, cloth, mail, leaves, panels. |
| `src/mdl3.js` | Building, tree, resource and construction-stage models. |
| `src/units.js` | Villagers, soldiers and horses: body parts, outfits and animation. |
| `src/r3.js` | The Three.js renderer: isometric camera, instanced drawing, shadows, fog of war, effects. |
| `src/net.js` | Networking: PeerJS room codes and the LAN relay behind one small interface. |
| `src/client.js` | Input, the HUD, menus, sound and the game loop. |
| `src/template.html` | The page, its styles and the menus. |
| `src/server.js` | Source of the LAN server; the build embeds the page into it. |

Three.js 0.160 loads from jsDelivr. PeerJS 1.5.5 is bundled in `vendor/`, because the online mode needs it from the same site.

In online games the host's browser runs the simulation. Ten times a second it sends a snapshot of every unit and building to the guest, and the guest sends back its orders. The guest plays snapshots about 110 ms behind the host's clock, which keeps movement smooth when packets arrive unevenly.

## Building and testing

```
node tools/build.mjs        # writes index.html and server/emberhold-server.js
node tests/gameplay.cjs     # farms, group movement, town bell, snapshots
node tests/ai-timing.cjs    # when the AI launches its first attack on each difficulty
```

The browser tests drive headless Chrome with Playwright, using SwiftShader for WebGL. They expect `three@0.160.0`, `peerjs@1.5.5` and `peer@1.0.2` installed from npm, and the paths at the top of `tools/pw.mjs` point to them:

```
node tools/pw.mjs tests/smoke.mjs   # loads the page and plays a few minutes
node tests/online.mjs               # two and three tabs against a local PeerServer: join, orders, full room, stall, drop and rejoin
node tests/lan.mjs                  # two tabs through the LAN server
```

GitHub Pages serves `index.html` from the root of the `main` branch, so rebuild and commit `index.html` along with any change under `src/`.

## Credits

[Three.js](https://threejs.org) for rendering and [PeerJS](https://peerjs.com) for browser-to-browser connections. Both are MIT licensed; the PeerJS licence is in `vendor/`. Online games use the free PeerJS matchmaking server and relays.
