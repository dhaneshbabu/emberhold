# Emberhold

A small real-time strategy game in the spirit of Age of Empires II. You start with a Town Center and a few villagers. Gather food, wood and gold, raise houses, farms and barracks, upgrade your soldiers at the Blacksmith, advance to the Castle Age for Monks and stronger troops, and burn down the enemy Town Center before they burn yours.

**Play it here: https://dhaneshbabu.github.io/emberhold/**

It runs in any recent desktop browser. Nothing to install, no account needed. A mouse is best: right-click to give orders, right-drag to move the camera.

## Playing

**Pick a map** at the top of the menu: Grassland, Black Forest (narrow roads through dense woods), Lakes, River (cross at the fords) or Random. Each button shows a picture of the land, and the menu backdrop shows the map you picked. The picture is the exact layout you will play, start corners included; after each game that map rolls fresh land.

**Against the computer:** pick Easy, Standard or Hard, then press *Start game* (or Enter). The menu remembers your map and difficulty for next time. The first attack comes after about 13, 9 or 7 minutes. Easy keeps things simple. Standard and Hard:
- advance to the Castle Age and buy upgrades
- build armies to counter yours and bring Monks
- raid exposed villagers, pull back from fights they're losing, and ring their own town bell

Your game against the computer is saved in the browser as you play, and when you leave it, close the tab or reload the page. *Continue your game* on the menu picks it up, paused. Only the latest game is kept, and starting a new one replaces it.

**Against a friend over the internet:** both open the link above, type a name if you like, and choose *Online with a room code*. One of you clicks *Host a game* and reads out the 4-letter code. The other types it in and lands in the room. The host sees who joined, picks the map and presses *Start*. When the game ends, *Rematch* takes you both back to the room for another round.

**Together against the computer:** in the room the host can switch the game from *Against each other* to *Both of you against two computers*, and pick how hard the computers play (Standard is a good start). Four towns share the map: you and your friend (Blue and Red) hold two neighbouring corners and see everything the other sees, against Green and Yellow in the other two. On River the water runs between the two teams. Each computer goes after the nearest enemy town. When a Town Center falls, that player's army fights on and their towers keep shooting, but they can't build or train any more, and whatever they have or still gather goes to their ally. A team loses as soon as both its Town Centers are down. If your friend leaves, or doesn't come back within 90 seconds, their army and town become yours.

During a game, press Enter to chat, and Option-click (Alt-click on Windows) the map or the minimap to ping a spot for your friend.

The two browsers talk to each other directly once the code has introduced them. When a network won't allow that, traffic goes through a free relay instead, and the label at the top shows *Relayed (may lag)*. Next to it is the round trip to your friend in milliseconds. If a connection drops, the game pauses for up to 90 seconds while it reconnects. A friend who closed the tab can open the page again and type the same code to get back into the same match.

Both players need the same version of the page. If one of you has an old copy open, joining doesn't start a broken game: the game says who needs to refresh the page (⌘R on a Mac, Ctrl+R on Windows).

**On the same Wi-Fi without the internet:** one computer runs the small server in `server/`:

```
node server/emberhold-server.js
```

It needs only Node.js (version 16 or newer) and no other files: the 3D engine is inside it, so the network doesn't need internet access. (Without internet the page uses your computer's own fonts.) It prints an address like `http://192.168.1.20:8080`. Both players open that address and choose *Two players on this network*. The first one in hosts: they pick the map and press *Start*.

The in-game *How to play* screen lists every control. A few worth knowing: QWER / ASDF / ZXCV press the buttons in the order grid, B rings the town bell (villagers shelter and the Town Center fires more arrows), and G shows the frame rate.

**Queued orders:** hold Shift while you right-click, attack-move or place buildings, and the units do one thing after another: build two houses, then chop wood; or walk around a tower instead of past it. Numbered stops show the route. Gathering has no end, so an order queued after it starts at once.

**Stances:** soldiers who pick a fight by themselves give up after a while and walk back to where they stood. *Aggressive* (A, the default) follows for about 10 tiles, *Defensive* (D) for about 5, and *Stand Ground* (S) never takes a step. Direct orders are always followed to the end.

**Castle Age:** research it at the Town Center (500 food, 200 gold) once you have two of Barracks, Archery Range, Stable and Blacksmith. It unlocks:
- the Monastery
- the second tier of Blacksmith upgrades
- the Pikeman, Long Swordsman and Crossbowman upgrades

**Monks** heal wounded units near them. Right-click an enemy unit to convert it; afterwards the monk needs about 40 seconds to recover.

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

Three.js 0.160 loads from jsDelivr on the website; the LAN server carries its own copy (`vendor/`). PeerJS 1.5.5 is bundled in `vendor/`, because the online mode needs it from the same site.

In online games the host's browser runs the simulation and sends the guest a snapshot of every unit and building: 20 times a second when both browsers are on the same network, 10 times a second over the internet. The guest sends back its orders. The guest plays snapshots a little behind the host's clock so that movement stays smooth when they arrive unevenly; how far behind adapts to how unevenly they arrive, from about 40 ms on a quiet home network to a few hundred when the link is jittery or the host's frame rate drops. The host's game clock follows the wall clock even when its frame rate drops, so a slow laptop doesn't slow the match down for both players.

On the same Wi-Fi, *Online with a room code* connects the two browsers directly inside your home network (the top bar says *Direct over Wi-Fi*): the internet is only used for the first handshake. *Relayed* appears only when the browsers can't reach each other directly, typically when the players are on different internet connections and a provider shares one public address among many customers (carrier-grade NAT, common on mobile data). Wi-Fi networks that stop devices from seeing each other, such as many guest networks, block same-network play altogether.

The build stamps a version (a fingerprint of the whole page) into a meta tag. Both browsers send it when they meet; on a mismatch, each one fetches the live page past the cache to find out which side is out of date.

## Building and testing

```
node tools/build.mjs        # writes index.html and server/emberhold-server.js
node tests/gameplay.cjs     # farms, group movement, town bell, snapshots
node tests/batch2.cjs       # research, Castle Age, upgrades, monks, snapshots, 600 generated maps
node tests/orders.cjs       # the chase limit, stances, queued orders
node tests/save.cjs         # saved games go on exactly as they would have
node tests/ai-timing.cjs    # when the AI launches its first attack on each difficulty
node tests/ai-behaviour.cjs hard 4 28   # what the AI does over long games: age, research, monks, raids, bells
node tests/playback.cjs     # the guest's adaptive snapshot delay on made-up local, internet, bursty and stalled links
node tests/teams.cjs        # team games: four-town maps, allies, the defeat rules, handing a side over, games between computer teams
```

The browser tests drive headless Chrome with Playwright, using SwiftShader for WebGL. They expect `three@0.160.0`, `peerjs@1.5.5` and `peer@1.0.2` installed from npm, and the paths at the top of `tools/pw.mjs` point to them:

```
node tools/pw.mjs tests/smoke.mjs   # loads the page and plays a few minutes
node tools/pw.mjs tests/previews.mjs # the main menu: map pictures, the backdrop follows the pick, difficulty then Start game or Enter
node tools/pw.mjs tests/control.mjs # stances and queued orders with real clicks and keys, reload and Continue
node tests/online.mjs               # tabs against a local PeerServer: lobby and its shared map layout, host speed, round trip, chat, pings, orders, full room, stall, drop and rejoin, rematch
node tests/coop.mjs                 # two tabs together against two computers: room, shared layout, shared vision, a fallen Town Center, a friend who leaves
node tests/version.mjs              # old, out-of-date and current pages meeting each other
node tests/lan.mjs                  # two tabs through the LAN server: lobby, orders, chat, rematch
node tests/lan-offline.mjs          # the LAN page with no internet access
```

A GitHub Action (`.github/workflows/test.yml`) runs on every push: it checks that `index.html` and the LAN server match `src/`, and runs the Node tests. It reports problems but doesn't hold back the Pages deploy.

GitHub Pages serves `index.html` from the root of the `main` branch, so rebuild and commit `index.html` along with any change under `src/`.

## Credits

[Three.js](https://threejs.org) for rendering and [PeerJS](https://peerjs.com) for browser-to-browser connections. Both are MIT licensed; their licences are in `vendor/`. Online games use the free PeerJS matchmaking server and relays.
