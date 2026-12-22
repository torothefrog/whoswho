# One-scan MQTT room

Disposable connection test for two squares. One player opens this GitHub Pages route and makes a room. The other scans the link or opens a copy of it. Each browser uses MQTT 3.1.1 over secure WebSockets to `broker.emqx.io:8084/mqtt`. No direct phone-to-phone connection, backend of our own, account, or reply link. The existing WebRTC and Castle Hill prototypes are independent.

EMQX's public broker is for testing only: https://www.emqx.com/en/mqtt/public-mqtt5-broker. Browser clients publish two numeric coordinates to role-specific topics under a random room prefix. No private data, retained messages, or application histories are sent. The identifier is for routing, not access control: other broker users can observe and publish to public topics. The two roles are fixed; share each invite with one other player. Clients expire stale peer positions and refresh their own when connected. There is no service guarantee, and a Wi-Fi or mobile network may block the broker's WebSocket port.

`mqtt-5.18.1.min.js` is the unmodified browser distribution from the npm `mqtt@5.18.1` package (see `MQTT-LICENSE.md` and the bundle's dependency notices). The QR uses the existing local QR generator. No third-party QR service is used.
