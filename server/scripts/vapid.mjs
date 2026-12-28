// Macht einen Schlüssel für Mitteilungen im Browser. Er geht direkt weiter an wrangler und wird nirgends angezeigt:
//   node scripts/vapid.mjs | npx wrangler@latest secret put VAPID_KEY
const paar = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const { kty, crv, x, y, d } = await crypto.subtle.exportKey("jwk", paar.privateKey);
process.stdout.write(JSON.stringify({ kty, crv, x, y, d }));
