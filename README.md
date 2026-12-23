# Who's Who?

The project menu is at the GitHub Pages root. **Start game** opens a Creeper Room in the 3D hills. The room opens in a full-viewport view behind your character. Drag the center stick up or down to walk and left or right to turn. Guests have Eat grass on the left and Lie down and Hearts on the right. The Creeper has Detonate on the right. Keyboard controls still work: arrows or WASD; E to eat and Q to lie down and H for hearts for guests; F to light the Creeper's fuse. The host menu has the QR invite, Close room and Start next round. Both roles can switch to the wider overhead Desktop view in the menu. This is a local camera setting, and a new round returns to behind view.

The host plays as a visible Creeper from the start. Friends scan the same QR or open the same link to join. Each guest and each of the eight NPCs gets an independently random chicken, sheep or pig; the same model and motions are used for both. Guests can join after play starts. Use **Hearts** within nine ground units of the Creeper for one point. Hearts float above a guest for two seconds no matter the distance, and NPCs never make them. Try it from out of sight: seeing the hearts is up to the Creeper, not a condition for scoring. Each guest can see their own points, which reset at the next round. The score does not change the Creeper’s win condition.

- [`Creeper Room`](castle-hill/play-v5.html?mode=room): the host runs the shared flock, blast and hit counts over the existing public MQTT service. The blast has a 0.8-second fuse and seven-unit ground radius. Hit a real guest to win the round. An NPC-only blast does not count; the Creeper respawns at the center after 1.8 seconds and can try again. On a win the round stops, and the host can start a new round with fresh animal assignments. Up to 12 guests, no names, no chat. Keep the host tab open. The broker is public and the room is for casual testing, not private or cheat-resistant play.
- [`mqtt-room/`](mqtt-room/README.md): the original one-scan colored-square test, using a public MQTT broker. Room traffic is not private. No account, names, chat, game rules, or analytics.
- [`Creeper solo prototype`](castle-hill/play-v5.html?mode=creeper): blend into the flock, then detonate (button or `F`). The 0.8-second fuse reveals the creeper and a seven-unit ground-radius ring. Sheep inside that circle at detonation are taken out, regardless of terrain height. The result splits player stand-ins (bots, not real people) from ordinary NPC sheep. After 1.8 seconds you reappear at the center and can detonate again; hit sheep return and the others keep moving. Solo only.
- [`Explore the terrain`](castle-hill/play-v5.html): solo 3D hills with a behind-character camera, limited sight distance, and an optional overhead view.
- [`wifi/`](wifi/README.md): the two-player, same-Wi-Fi WebRTC test. Old links with `#pair=` at the root still open the correct test.
- [`characters/`](characters/): a solo 3D gallery with three people, three original animals and three Minecraft-inspired farm animals, with orbit and zoom controls; when live 3D is unavailable, each card has an eight-angle turntable.
- [`tests/`](tests/): the menu's footer links here so the experiments remain easy to find.

## Checks

Run `node --test tests/flock-rules.test.mjs` to check species choices, blast and heart rules, and the host snapshot contract.

## Hosting

Publish `main` from `/` with GitHub Pages. No build step. For a local check, run `python3 -m http.server 8000` from a parent directory with the repo at `whoswho/` and visit `http://localhost:8000/whoswho/`. Use the hosted HTTPS page on actual phones. The menu uses local WebP stills of the existing solo terrain so it does not need WebGL or a render loop.

The launch page points at a versioned game document (`castle-hill/play-v5.html`). When changing the in-game layout, give the game document and changed assets fresh URLs and update the menu, test links, and compatibility redirects together. The old hill entries keep their query and fragment when opening the current client. The room protocol changed for heart events and points, so a room already open before this update needs to be recreated.
