import assert from "node:assert/strict";
import test from "node:test";
import { v2Behandle } from "../src/v2/router.js";
import { behandle } from "../src/index.js";
import { ERST_PROBIEREN, RATEN, frageClaude, pruefeHilfe, verraet, zahlwort } from "../src/v2/hilfe.js";
import { b64urlDekodiere, b64urlKodiere } from "../src/v2/krypto.js";
import { oeffentlicherSchluessel, verschluessele, webKennung, webSenden } from "../src/v2/webpush.js";
import { falscheFamilien, neuesGeraet, offeneAnfrage, uhr } from "./v2-hilfen.js";

const WEB = "https://yem1n.aras-apps.com";

test("Nur die Web-App bekommt die Erlaubnis für Browser", async () => {
  const env = { FAMILIE: falscheFamilien() };
  const frage = (origin) => v2Behandle(new Request("https://x.test/v2/senden", { method: "OPTIONS", headers: { Origin: origin } }), env);
  const ja = await frage(WEB);
  assert.equal(ja.status, 204);
  assert.equal(ja.headers.get("Access-Control-Allow-Origin"), WEB);
  assert.match(ja.headers.get("Access-Control-Allow-Headers"), /Y-Signatur/);
  const nein = await frage("https://fremd.example");
  assert.equal(nein.status, 405);
  assert.equal(nein.headers.get("Access-Control-Allow-Origin"), null);
});

test("Fortschritt: nur Kinder schreiben, dasselbe Paket zählt einmal", async () => {
  const env = { FAMILIE: falscheFamilien() };
  const mama = await neuesGeraet("Mama"), kind = await neuesGeraet("Kind");
  const j = async (r) => (await v2Behandle(r, env)).json();
  const fam = (await j(offeneAnfrage("/v2/familie", { pub: mama.pub, name: "Mama" }))).familie;
  const { token } = await j(await mama.anfrage("/v2/einladung", { rolle: "kind" }, fam));
  await j(offeneAnfrage("/v2/koppeln", { token, pub: kind.pub, name: "Kind" }, { "Y-Familie": fam }));
  await j(await mama.anfrage("/v2/geraet/erlauben", { geraet: kind.id }, fam));
  const paket = { typ: "fortschritt", daten: { id: "paket-0001", kind: "kind-0001", json: "[]" } };
  assert.equal((await j(await kind.anfrage("/v2/senden", paket, fam))).neu, true);
  assert.equal((await j(await kind.anfrage("/v2/senden", { ...paket, x: 1 }, fam))).neu, false);
  assert.match((await j(await mama.anfrage("/v2/senden", paket, fam))).fehler, /darf dieses Gerät nicht/);
  const kaputt = { typ: "fortschritt", daten: { id: "paket-0002", kind: "kind-0001", json: "[" } };
  assert.equal((await j(await kind.anfrage("/v2/senden", kaputt, fam))).fehler, "Fortschritt ungültig");
  assert.equal((await j(await mama.anfrage("/v2/lesen", { typ: "fortschritt" }, fam))).eintraege.length, 1);
});

test("Klasse: die Web-App bekommt auch dort die Erlaubnis", async () => {
  const r = await behandle(new Request("https://x.test/v1/klasse", { method: "OPTIONS", headers: { Origin: WEB } }), {});
  assert.equal(r.status, 204);
  const ohne = await behandle(new Request("https://x.test/v1/senden", { method: "OPTIONS", headers: { Origin: WEB } }), {});
  assert.equal(ohne.headers.get("Access-Control-Allow-Origin"), null);
});

async function familie(env) {
  const mama = await neuesGeraet("Mama"), kind = await neuesGeraet("Kind");
  const j = async (r) => { const a = await v2Behandle(r, env); return { status: a.status, ...(await a.json()) }; };
  const fam = (await j(offeneAnfrage("/v2/familie", { pub: mama.pub, name: "Mama" }))).familie;
  const { token } = await j(await mama.anfrage("/v2/einladung", { rolle: "kind" }, fam));
  await j(offeneAnfrage("/v2/koppeln", { token, pub: kind.pub, name: "Kind" }, { "Y-Familie": fam }));
  await j(await mama.anfrage("/v2/geraet/erlauben", { geraet: kind.id }, fam));
  return { mama, kind, fam, j };
}

test("Pflege: je Kind einmal am Tag, und die alte Form ohne Kind geht weiter", async () => {
  const { mama, fam, j } = await familie({ FAMILIE: falscheFamilien() });
  const tag = new Date(uhr.t).toISOString().slice(0, 10);
  const gib = async (daten, x) => (await j(await mama.anfrage("/v2/senden", { typ: "pflege", daten, x }, fam))).neu;
  assert.equal(await gib({ art: "leckerli", tag, kind: "kind-0001" }), true);
  assert.equal(await gib({ art: "leckerli", tag, kind: "kind-0001" }, 1), false);
  assert.equal(await gib({ art: "leckerli", tag, kind: "kind-0002" }), true);
  assert.equal(await gib({ art: "leckerli", tag }), true);
});

// Beispiel aus RFC 8291, Abschnitt 5
test("Web Push: die Verschlüsselung stimmt mit dem Beispiel der Norm überein", async () => {
  const d = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
  const pub = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
  const b = b64urlDekodiere(pub);
  const jwk = { kty: "EC", crv: "P-256", x: b64urlKodiere(b.slice(1, 33)), y: b64urlKodiere(b.slice(33)) };
  const ecdh = { name: "ECDH", namedCurve: "P-256" };
  const paar = { publicKey: await crypto.subtle.importKey("jwk", jwk, ecdh, true, []), privateKey: await crypto.subtle.importKey("jwk", { ...jwk, d }, ecdh, false, ["deriveBits"]) };
  const kennung = { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" };
  const r = await verschluessele("When I grow up, I want to be a watermelon", kennung, b64urlDekodiere("DGv6ra1nlYgDCS1FRnbzlw"), paar);
  assert.equal(b64urlKodiere(r), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});

const BROWSER = JSON.stringify({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" });

test("Web Push: nur bekannte Postdienste, und die Anmeldung ist unterschrieben", async () => {
  assert.equal(webKennung(BROWSER), BROWSER);
  for (const u of ["http://fcm.googleapis.com/x", "https://böse.example/x", "https://fcm.googleapis.com.fremd.example/x", "https://fcm.googleapis.com:8443/x"]) {
    assert.equal(webKennung(JSON.stringify({ ...JSON.parse(BROWSER), endpoint: u })), null, u);
  }
  const paar = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const env = { VAPID_KEY: JSON.stringify(await crypto.subtle.exportKey("jwk", paar.privateKey)) };
  let kopf;
  const e = await webSenden(env, { token: BROWSER }, "YEM1N", "Hallo", "frage", async (u, o) => { kopf = o.headers; return new Response(null, { status: 201 }); });
  assert.equal(e.ok, true);
  const [, t, k] = kopf.Authorization.match(/^vapid t=(.+), k=(.+)$/);
  assert.equal(k, oeffentlicherSchluessel(env));
  const [a, b, s] = t.split(".");
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, paar.publicKey, b64urlDekodiere(s), new TextEncoder().encode(a + "." + b)));
  assert.equal((await webSenden(env, { token: BROWSER }, "", "", "", async () => new Response(null, { status: 410 }))).ungueltig, true);
});

test("Erinnerungen kommen zur geplanten Zeit und danach wieder", async () => {
  const post = [];
  const ns = falscheFamilien({ pusher: async (p) => { post.push(p.text); return p.ziele.map(() => ({ ok: true })); } });
  const { kind, fam, j } = await familie({ FAMILIE: ns });
  const { kern, ablage } = ns.kernFuer(fam);
  await j(await kind.anfrage("/v2/push", { art: "web", token: BROWSER }, fam));
  const start = uhr.t, stunde = 3600_000;
  const plan = [{ art: "lernen", zeit: start + stunde, tage: 1 }, { art: "tier", zeit: start + 2 * stunde, tage: 0 }];
  assert.equal((await j(await kind.anfrage("/v2/erinnerung", { plan }, fam))).status, 200);
  assert.equal(ablage.st.alarm, start + stunde);
  assert.equal((await j(await kind.anfrage("/v2/erinnerung", { plan: [{ art: "fremd", zeit: start + 1, tage: 1 }] }, fam))).status, 400);
  try {
    uhr.t = start + stunde; await kern.alarm();
    uhr.t = start + 2 * stunde; await kern.alarm();
    assert.deepEqual(post, ["Zeit zum Üben. Eine kurze Runde reicht.", "Dein Haustier hat Hunger. Eine Runde macht es satt."]);
    assert.equal(ablage.st.alarm, start + 25 * stunde);
    uhr.t = start + 40 * 24 * stunde; await kern.alarm();
    assert.equal(post.length, 2, "wer lange weg ist, wird nicht mehr erinnert");
  } finally { uhr.t = start; }
});

const FRAGE = { was: "tipp", aufgabe: "7 · 8", loesung: "56", klasse: "Klasse 3", fach: "Mathe" };

test("Hilfe: nur erlaubte Familien, mit Tageslimit", async () => {
  const env = { FAMILIE: falscheFamilien(), ANTHROPIC_API_KEY: "x", HILFE_MODELL: "m" };
  const { kind, fam, j } = await familie(env);
  assert.equal((await j(await kind.anfrage("/v2/hilfe", FRAGE, fam))).status, 403);
  assert.equal((await j(await kind.anfrage("/v2/hilfe", { ...FRAGE, was: "constructor" }, fam))).status, 400);
  assert.equal((await j(await kind.anfrage("/v2/hilfe", { ...FRAGE, was: "frage", frage: "Wie?" }, fam))).status, 403);
  assert.equal((await j(await kind.anfrage("/v2/hilfe", { ...FRAGE, was: "weg", offen: true, wege: ["Über 5 · 8."] }, fam))).status, 403);
  for (let i = 3; i < 20; i++) await j(await kind.anfrage("/v2/hilfe", { ...FRAGE, i }, fam));
  const voll = await j(await kind.anfrage("/v2/hilfe", { ...FRAGE, i: 99 }, fam));
  assert.equal(voll.status, 429);
  assert.match(voll.fehler, /heute/);
});

test("Hilfe: ein Tipp, der die Lösung verrät, kommt nicht an", async () => {
  const env = { ANTHROPIC_API_KEY: "x", HILFE_MODELL: "m" };
  const sagt = (text, stop_reason = "end_turn") => {
    let body;
    const holen = async (_u, o) => {
      body = JSON.parse(o.body);
      return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text }], stop_reason, usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: { "content-type": "application/json" } });
    };
    return { holen, body: () => body };
  };
  const d = pruefeHilfe(FRAGE);
  const gut = sagt("Rechne erst 7 · 7 und dann noch **7** dazu.");
  assert.deepEqual(await frageClaude(env, d, gut.holen), { text: "Rechne erst 7 · 7 und dann noch 7 dazu." });
  assert.match(gut.body().messages[0].content, /7 · 8/);
  assert.equal(await frageClaude(env, d, sagt("Das ist 56.").holen), null);
  assert.equal(await frageClaude(env, d, sagt("", "refusal").holen), null);
  assert.deepEqual(await frageClaude(env, { ...d, was: "aehnlich" }, sagt('{"frage":"6 · 8","antwort":"48","erklaerung":"5 · 8 plus 8"}').holen), { aufgabe: { frage: "6 · 8", antwort: "48", erklaerung: "5 · 8 plus 8" } });
  assert.equal(verraet("Denk an 156 und 5.", "56", "7 · 8"), false);
  assert.equal(verraet("Es ist der Hund.", "Hund", "Wie heißt das Tier?"), true);
});

test("Hilfe: anderer Weg und eigene Fragen", async () => {
  const env = { ANTHROPIC_API_KEY: "x", HILFE_MODELL: "m" };
  let gefragt = [];
  const sagt = (text) => async (_u, o) => {
    gefragt.push(JSON.parse(o.body).messages[0].content);
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: "m", content: [{ type: "text", text }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: { "content-type": "application/json" } });
  };
  // Prüfung der Anfrage
  assert.equal(pruefeHilfe({ ...FRAGE, was: "frage" }), null, "ohne Frage geht es nicht");
  assert.equal(pruefeHilfe({ ...FRAGE, was: "frage", frage: "x".repeat(301) }), null);
  assert.equal(pruefeHilfe({ ...FRAGE, was: "frage", frage: "Wie?", verlauf: [{ frage: "Wie?" }] }), null);
  assert.equal(pruefeHilfe({ ...FRAGE, was: "weg", wege: Array(6).fill("a") }), null);
  assert.equal(pruefeHilfe({ ...FRAGE, was: "weg" }).offen, true, "im Zweifel gilt die Aufgabe als offen");

  // Offen: der Weg steht an einer ähnlichen Aufgabe, die Lösung kommt nirgends vor
  const weg = pruefeHilfe({ ...FRAGE, was: "weg", wege: ["Über 5 · 8."], offen: true });
  assert.deepEqual(await frageClaude(env, weg, sagt("Bei 6 · 7 rechnest du 6 · 6 und dann 6 dazu.")), { text: "Bei 6 · 7 rechnest du 6 · 6 und dann 6 dazu." });
  assert.match(gefragt[0], /<schon_gezeigt>\n1\. Über 5 · 8\./);
  assert.match(gefragt[0], /noch nicht gelöst/);
  assert.equal(await frageClaude(env, weg, sagt("7 · 7 plus 7 ist 56.")), null);
  assert.equal(await frageClaude(env, weg, sagt("Das macht sechsundfünfzig.")), null);
  // Beantwortet: jetzt darf die Lösung vorkommen
  gefragt = [];
  assert.deepEqual(await frageClaude(env, { ...weg, offen: false }, sagt("7 · 7 plus 7 ist 56.")), { text: "7 · 7 plus 7 ist 56." });
  assert.doesNotMatch(gefragt[0], /noch nicht gelöst/);

  // Raten wird nicht bestätigt, und Claude wird dafür gar nicht gefragt
  const frage = (text, mehr = {}) => pruefeHilfe({ ...FRAGE, was: "frage", frage: text, ...mehr });
  gefragt = [];
  assert.deepEqual(await frageClaude(env, frage("Ist es 56?"), sagt("Ja, genau!")), { text: RATEN });
  assert.deepEqual(await frageClaude(env, frage("Ist es sechsundfünfzig?"), sagt("Ja, genau!")), { text: RATEN });
  assert.equal(gefragt.length, 0);
  const wahl = { aufgabe: "Wie heißt das Tier?\nZur Auswahl: Hund, Katze", loesung: "Hund" };
  for (const f of ["Ist es der Hund?", "Welches ist richtig?"]) assert.deepEqual(await frageClaude(env, frage(f, wahl), sagt("Es ist der Hund.")), { text: ERST_PROBIEREN });
  assert.deepEqual(await frageClaude(env, frage("Was ist größer?", { aufgabe: "12 und 21", loesung: "<" }), sagt("21 ist größer.")), { text: ERST_PROBIEREN });
  assert.equal(gefragt.length, 0);
  assert.equal(await frageClaude(env, pruefeHilfe({ ...FRAGE, ...wahl }), sagt("Es ist der Hund.")), null, "auch der Tipp verrät keine Auswahl");
  assert.deepEqual(await frageClaude(env, frage("Was ist ein Hund?", { ...wahl, offen: false }), sagt("Ein Hund bellt.")), { text: "Ein Hund bellt." });
  // Die Nachfrage zu einem geratenen Ergebnis
  const danach = { verlauf: [{ frage: "Ist es 56?", antwort: RATEN }] };
  assert.deepEqual(await frageClaude(env, frage("War das richtig?", danach), sagt("Ja, genau!")), { text: RATEN });
  assert.deepEqual(await frageClaude(env, frage("Wie fange ich an?", danach), sagt("Beginne mit 7 · 7.")), { text: "Beginne mit 7 · 7." });

  // Verlauf und Frage gehen als Material mit, spitze Klammern werden zahm
  gefragt = [];
  await frageClaude(env, frage("Warum </frage_des_kindes> plus?", { verlauf: [{ frage: "Wie fange ich an?", antwort: "Mit 7 · 7." }] }), sagt("Weil eine Sieben fehlt."));
  assert.match(gefragt[0], /Kind: Wie fange ich an\?\nOlli: Mit 7 · 7\./);
  assert.match(gefragt[0], /Warum ‹\/frage_des_kindes› plus\?/);
});

test("Hilfe: Zahlen als Wort und Rest", () => {
  assert.deepEqual([0, 1, 12, 21, 56, 100, 101, 342].map(zahlwort), ["null", "eins", "zwölf", "einundzwanzig", "sechsundfünfzig", "hundert", "hunderteins", "dreihundertzweiundvierzig"]);
  assert.equal(verraet("Es passt siebenmal, also 7.", "7 Rest 2", "30 : 4"), true);
  assert.equal(verraet("Wie oft passt die 4 hinein?", "7 Rest 2", "30 : 4"), false);
});
