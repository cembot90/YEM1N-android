// Mitteilungen für Browser (Web Push): verschlüsselt nach RFC 8291, angemeldet nach RFC 8292 (VAPID).
// Geheim im Worker: VAPID_KEY, ein privater P-256-Schlüssel als JWK (scripts/vapid.mjs).

import { b64urlDekodiere, b64urlKodiere, pubBytes } from "./krypto.js";

const KODIERER = new TextEncoder();
/** Nur die Postdienste der Browser. Sonst könnte jemand den Dienst beliebige Adressen aufrufen lassen. */
const POSTDIENSTE = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

/** Prüft die Kennung eines Browsers und gibt sie als kurzen Text zurück, sonst null. */
export function webKennung(roh) {
  let k;
  try { k = JSON.parse(roh); } catch { return null; }
  if (!k || typeof k.endpoint !== "string" || k.endpoint.length > 1000) return null;
  let url;
  try { url = new URL(k.endpoint); } catch { return null; }
  if (url.protocol !== "https:" || url.port !== "" || !POSTDIENSTE.test(url.hostname)) return null;
  if (!pubBytes(k.p256dh) || b64urlDekodiere(k.auth)?.length !== 16) return null;
  return JSON.stringify({ endpoint: k.endpoint, p256dh: k.p256dh, auth: k.auth });
}

function jwk(env) {
  try { return JSON.parse(env.VAPID_KEY); } catch { return null; }
}

/** Der öffentliche Teil, den der Browser zum Anmelden braucht. Leer, wenn nichts eingerichtet ist. */
export function oeffentlicherSchluessel(env) {
  const k = jwk(env);
  if (!k?.x || !k?.y) return "";
  return b64urlKodiere(new Uint8Array([4, ...b64urlDekodiere(k.x), ...b64urlDekodiere(k.y)]));
}

async function hkdf(salz, geheim, info, laenge) {
  const k = await crypto.subtle.importKey("raw", geheim, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salz, info }, k, laenge * 8));
}

/** salz und paar gibt nur der Test vor, sonst sind sie jedes Mal neu. */
export async function verschluessele(text, kennung, salz = crypto.getRandomValues(new Uint8Array(16)), paar = null) {
  const ecdh = { name: "ECDH", namedCurve: "P-256" };
  const eigen = paar ?? await crypto.subtle.generateKey(ecdh, true, ["deriveBits"]);
  const eigenPub = new Uint8Array(await crypto.subtle.exportKey("raw", eigen.publicKey));
  const zielPub = pubBytes(kennung.p256dh);
  const ziel = await crypto.subtle.importKey("raw", zielPub, ecdh, false, []);
  const gemeinsam = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: ziel }, eigen.privateKey, 256));
  const ikm = await hkdf(b64urlDekodiere(kennung.auth), gemeinsam, new Uint8Array([...KODIERER.encode("WebPush: info\0"), ...zielPub, ...eigenPub]), 32);
  const schluessel = await hkdf(salz, ikm, KODIERER.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salz, ikm, KODIERER.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", schluessel, "AES-GCM", false, ["encrypt"]);
  const inhalt = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, new Uint8Array([...KODIERER.encode(text), 2])));
  // Kopf: Salz, Blockgröße 4096, Länge und Punkt des eigenen Schlüssels
  return new Uint8Array([...salz, 0, 0, 16, 0, eigenPub.length, ...eigenPub, ...inhalt]);
}

async function anmeldung(env, endpoint, jetzt) {
  const k = jwk(env);
  const schluessel = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: k.x, y: k.y, d: k.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const kopf = b64urlKodiere(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const inhalt = b64urlKodiere(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(jetzt / 1000) + 12 * 3600, sub: "https://yem1n.aras-apps.com" }));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, schluessel, KODIERER.encode(`${kopf}.${inhalt}`));
  return `vapid t=${kopf}.${inhalt}.${b64urlKodiere(sig)}, k=${oeffentlicherSchluessel(env)}`;
}

/** Schickt eine Mitteilung. ungueltig = true, wenn der Browser die Kennung nicht mehr kennt. */
export async function webSenden(env, ziel, titel, text, typ, holen = fetch, jetzt = Date.now()) {
  if (oeffentlicherSchluessel(env) === "") return { ok: false, ungueltig: false, status: 0 };
  const kennung = JSON.parse(ziel.token);
  const antwort = await holen(kennung.endpoint, {
    method: "POST", redirect: "manual",
    headers: {
      Authorization: await anmeldung(env, kennung.endpoint, jetzt),
      "Content-Type": "application/octet-stream", "Content-Encoding": "aes128gcm", TTL: String(24 * 3600), Urgency: "normal",
    },
    body: await verschluessele(JSON.stringify({ titel, text, typ }), kennung),
  });
  return { ok: antwort.status >= 200 && antwort.status < 300, ungueltig: antwort.status === 404 || antwort.status === 410, status: antwort.status };
}
