# Who's Who? | Connection test

Two players move colored squares on the same field. There are no accounts, game rules, analytics, or stored player data.

## Play on two phones

1. Put both phones on the same Wi-Fi. Open the game in Safari or Chrome, not inside a messaging app.
2. On phone 1, tap **Make invite** and have phone 2 scan the invite QR code, or share the invite link. Keep the original tab open.
3. On phone 2, open the invite, tap **Join friend**, then show the reply QR code to phone 1 or share the reply link back. Keep this tab open.
4. On phone 1, open the reply link in the same browser as the original tab, then return to the original tab. If the camera opens another app, open or paste the reply link in the browser where you made the invite. **Paste the reply instead** is available on the original tab.
5. Tap or drag on the field to move. Each phone should see the other's square move. On desktop, arrow keys work too.

This version connects the browsers directly with a WebRTC data channel. Phones exchange a short-lived offer and answer via the URL fragments of the two links. Both QR codes are generated in the browser and contain the same pairing links as the buttons. Only share them with the other player. No app backend, signaling service, or STUN/TURN server is used. Some routers, including guest Wi-Fi networks, block devices from reaching one another. Different networks (such as mobile data and Wi-Fi) are not supported by this prototype. If either tab is closed, start again with a new invite.

## Host on GitHub Pages

This is static HTML, CSS and JavaScript. No build step or external runtime services. The browser loads the vendored MIT-licensed `qrcode-generator` 2.0.4 module (upstream tag `js2.0.4`) from this site. For branch-based deployment, publish the root of `main` under **Settings → Pages**. GitHub Pages provides HTTPS for WebRTC. For a local browser check, run `python3 -m http.server 8000` and open `http://localhost:8000`. Use the hosted HTTPS page for tests on actual phones.
