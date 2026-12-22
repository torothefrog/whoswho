# Who's Who? | Connection test

Two players move colored squares on the same field. There are no accounts, game rules, analytics, or stored player data.

## Play on two phones

1. Put both phones on the same Wi-Fi. Open the game in Safari or Chrome, not inside a messaging app.
2. On phone 1, tap **Make invite** and share the invite link with phone 2. Keep the original tab open.
3. On phone 2, open the invite, tap **Join friend**, and share the reply link back to phone 1. Keep this tab open.
4. On phone 1, open the reply link in the same browser as the original tab, then return to the original tab. If opening it doesn't connect the tabs, use **Paste the reply instead** in the original tab.
5. Tap or drag on the field to move. Each phone should see the other's square move. On desktop, arrow keys work too.

This version connects the browsers directly with a WebRTC data channel. Phones exchange a short-lived offer and answer via the URL fragments of the two links. Only share these links with the other player. No app backend, signaling service, or STUN/TURN server is used. Some routers, including guest Wi-Fi networks, block devices from reaching one another. Different networks (such as mobile data and Wi-Fi) are not supported by this prototype. If either tab is closed, start again with a new invite.

## Host on GitHub Pages

This is static HTML, CSS and JavaScript. No build or dependencies. For branch-based deployment, publish the root of `main` under **Settings → Pages**. GitHub Pages provides HTTPS for WebRTC. For a local browser check, run `python3 -m http.server 8000` and open `http://localhost:8000`. Use the hosted HTTPS page for tests on actual phones.
