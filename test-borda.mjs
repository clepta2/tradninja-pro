// Prova do pack na borda: headers de cache + pack completo por idioma.
// Uso: node test-borda.mjs [base]
const base = process.argv[2] || 'https://tradninja-pro-api.sharlanovais.workers.dev';
let fail = 0;
for (const lang of ['es-ES', 'en-US', 'fr-FR', 'de-DE', 'it-IT', 'fr-CA', 'pt-PT']) {
  const r = await fetch(`${base}/api/traduzir/pack?de=pt&para=${lang}&v=20261215`);
  const cc = r.headers.get('cache-control') || '';
  const total = Number(r.headers.get('x-tradninja-pack-total') || 0);
  const ok = r.status === 200 && total >= 3000 && cc.includes('s-maxage=86400');
  console.log(lang, r.status, 'total', total, cc, ok ? 'OK' : 'FAIL');
  if (!ok) fail++;
}
const h = await (await fetch(`${base}/health`)).json();
console.log('health', h.version);
if (!String(h.version).includes('pack-borda')) fail++;
process.exit(fail ? 1 : 0);
