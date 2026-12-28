// Browser fragen vor jeder Anfrage nach, ob die Web-App diesen Dienst benutzen darf (CORS).

/** Adressen der Web-App. Nur diese dürfen aus einem Browser heraus anfragen. */
const WEB_APP = ["https://yem1n.aras-apps.com", "https://entwicklung.yem1n.pages.dev"];

/** Ergänzt für die Web-App die Erlaubnis. Alle anderen Anfragen bleiben, wie sie sind. */
export async function mitErlaubnis(request, behandeln) {
  const herkunft = request.headers.get("Origin") || "";
  if (!WEB_APP.includes(herkunft)) return behandeln();
  const kopf = { "Access-Control-Allow-Origin": herkunft, "Vary": "Origin" };
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      ...kopf, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Max-Age": "86400",
      "Access-Control-Allow-Headers": "Content-Type, Y-Familie, Y-Geraet, Y-Zeit, Y-Signatur",
    } });
  }
  const a = await behandeln();
  const neu = new Response(a.body, a);
  for (const [k, v] of Object.entries(kopf)) neu.headers.set(k, v);
  return neu;
}
