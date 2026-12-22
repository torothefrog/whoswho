# Who's Who?

The project menu is at the GitHub Pages root. **Start game** opens a new catcher room with a QR code. Friends scan the same QR to join as mimics, including after the room has started. The room still uses colored squares; the hills on the menu are a still render from the solo terrain, not the multiplayer map.

- [`mqtt-room/`](mqtt-room/README.md): one-scan rooms using a public MQTT broker. Room traffic is not private. No account, names, chat, game rules, or analytics.
- [`Creeper solo prototype`](castle-hill/?mode=creeper): blend into the flock, then detonate (button or `F`). The 0.8-second fuse reveals the creeper and a seven-unit ground-radius ring. Sheep inside that circle at detonation are taken out, regardless of terrain height. The result splits player stand-ins (bots, not real people) from ordinary NPC sheep. After 1.8 seconds you reappear at the center and can detonate again; hit sheep return and the others keep moving. Solo only.
- [`castle-hill/`](castle-hill/): solo 3D hills with a behind-character camera, limited sight distance, and an optional overhead view.
- [`wifi/`](wifi/README.md): the two-player, same-Wi-Fi WebRTC test. Old links with `#pair=` at the root still open the correct test.
- [`characters/`](characters/): a solo 3D gallery with three people, three original animals and three Minecraft-inspired farm animals, with orbit and zoom controls; when live 3D is unavailable, each card has an eight-angle turntable.
- [`tests/`](tests/): the menu's footer links here so the experiments remain easy to find.

## Hosting

Publish `main` from `/` with GitHub Pages. No build step. For a local check, run `python3 -m http.server 8000` from a parent directory with the repo at `whoswho/` and visit `http://localhost:8000/whoswho/`. Use the hosted HTTPS page on actual phones. The menu uses local WebP stills of the existing solo terrain so it does not need WebGL or a render loop.
