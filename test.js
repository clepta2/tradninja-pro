import worker, {
  TRADNINJA_PLANS,
  NOMES_IDIOMAS,
  resolverPlanoToken,
  checkRateLimit,
  resetRateLimits,
  isolarTagsHtml,
  restaurarTagsHtml,
  traduzirTextoCompleto
} from './worker.js';

// CI deterministico e offline: nao chama provedor externo nem depende de
// chave/plano. O contrato atual e leitura publica sem chave obrigatoria,
// com antiabuso; prefixo de chave nao eleva plano sem validacao no servidor.
let pass = 0;
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
  pass++;
  console.log(`  ok - ${msg}`);
}

console.log('--- 1. Sem chave obrigatoria / prefixo nao eleva plano ---');
assert(resolverPlanoToken(null, null).plan.key === 'free', 'sem token resolve free');
for (const prefixo of ['tn_start_', 'tn_pro_', 'tn_biz_', 'tn_master_', 'invalido_']) {
  const r = resolverPlanoToken(`Bearer ${prefixo}teste`, null);
  assert(r.plan.key === 'free' && !r.error, `prefixo ${prefixo} nao eleva plano`);
}
assert(resolverPlanoToken(null, 'tn_pro_teste').plan.key === 'free', 'x-api-key nao eleva plano');
assert(TRADNINJA_PLANS.free.maxPhrases === 120, 'limite publico de lote e 120 frases');

console.log('--- 2. Isolamento de tags HTML ---');
const html = '<p>Ola <strong>mundo</strong>, visite <a href="https://ozpro.com.br">o site</a>.</p>';
const { textoLimpo, tags } = isolarTagsHtml(html);
assert(tags.length === 6, 'isolou as 6 tags');
assert(!textoLimpo.includes('<p>') && !textoLimpo.includes('<strong>'), 'texto limpo sem tags');
assert(restaurarTagsHtml(textoLimpo, tags) === html, 'restauracao preserva o HTML');

console.log('--- 3. Health, idiomas e metodo bloqueado ---');
const health = await worker.fetch(new Request('https://api.test/health'), {});
assert(health.status === 200, 'health responde 200');
const healthBody = await health.json();
assert(healthBody.ok === true && healthBody.service === 'tradninja-pro', 'health identifica o servico');
assert(healthBody.kvEscrita === undefined || healthBody.kvEscrita === 'desligada-somente-leitura', 'KV somente leitura quando declarado');

const idiomas = await worker.fetch(new Request('https://api.test/api/traduzir/idiomas?q=Brasil'), {});
assert(idiomas.status === 200, 'catalogo de idiomas responde 200');
const idiomasBody = await idiomas.json();
assert(idiomasBody.ok === true && idiomasBody.totalIdiomas > 0, 'busca Brasil encontra idioma');
assert(Object.keys(NOMES_IDIOMAS).length >= 20, 'matriz de idiomas presente');

const deleteRes = await worker.fetch(new Request('https://api.test/health', { method: 'DELETE' }), {});
assert(deleteRes.status === 405, 'DELETE retorna 405');

console.log('--- 4. Rate limit ---');
resetRateLimits();
assert(checkRateLimit('ci-test', 2).allowed === true, 'primeira requisicao permitida');
assert(checkRateLimit('ci-test', 2).allowed === true, 'segunda requisicao permitida');
const bloqueado = checkRateLimit('ci-test', 2);
assert(bloqueado.allowed === false && bloqueado.retryAfter > 0, 'excesso bloqueia com Retry-After');

console.log('--- 5. Lote somenteCache offline e limite de frases ---');
resetRateLimits();
const lote = await worker.fetch(new Request('https://api.test/api/traduzir', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '203.0.113.10' },
  body: JSON.stringify({ textos: ['Bom dia', 'Boa tarde', 'Boa noite'], de: 'pt', para: 'en', somenteCache: true })
}), {});
assert(lote.status === 200, 'lote somenteCache responde 200');
assert(lote.headers.get('x-tradninja-plan') === 'free', 'header de plano publico presente');
const loteBody = await lote.json();
assert(loteBody.ok === true && loteBody.totalProcessado === 3, 'processou 3 frases');
assert(loteBody.kvEscritas === undefined || loteBody.kvEscritas === 0, 'zero escrita KV quando declarado');
assert(loteBody.provedorChamadas === undefined || loteBody.provedorChamadas === 0, 'somenteCache nao chama provedor');

resetRateLimits();
const excesso = await worker.fetch(new Request('https://api.test/api/traduzir', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '203.0.113.11' },
  body: JSON.stringify({
    textos: Array(TRADNINJA_PLANS.free.maxPhrases + 1).fill('Frase de teste'),
    de: 'pt', para: 'en', somenteCache: true
  })
}), {});
assert(excesso.status === 400, 'excesso de frases retorna 400');
assert((await excesso.json()).error === 'PHRASE_LIMIT_EXCEEDED', 'erro tipado de limite');

console.log('--- 6. Mesmo idioma nao chama provedor ---');
const identico = await traduzirTextoCompleto('Obrigado', { de: 'pt', para: 'pt', env: {} });
assert(identico.textoTraduzido === 'Obrigado' && identico.provedor === 'identico', 'pt->pt retorna o texto');

console.log(`\nTODOS OS TESTES PASSARAM (${pass} aprovados)`);
