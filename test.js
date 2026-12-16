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

console.log('🧪 Iniciando Bateria de Testes do TradNinja Pro API (Cloudflare Workers AI)...\n');

let pass = 0;
let fail = 0;

function assert(cond, msg) {
  if (cond) {
    pass++;
    console.log(`  ✅ ${msg}`);
  } else {
    fail++;
    console.error(`  ❌ FALHA: ${msg}`);
    throw new Error(msg);
  }
}

// Mock determinístico: CI não depende de cota/rede de provedor externo.
const mockEnv = {
  AI: {
    run: async () => ({
      translated_text: 'Olá',
      response: '[0] Good morning\n[1] Good afternoon\n[2] Good night'
    })
  }
};

// 1. Autenticação e Resolução de Nível
console.log('--- 1. Padrão de Autenticação RFC 6750 & Resolução de Nível ---');
const rFree = resolverPlanoToken(null, null);
assert(rFree.plan.key === 'free', 'Requisição sem token resolve para o plano Free');

const rStart = resolverPlanoToken('Bearer tn_start_live_sandbox', null);
assert(rStart.plan.key === 'free', 'Prefixo tn_start_ falso não eleva plano');

const rPro = resolverPlanoToken(null, 'tn_pro_live_sandbox');
assert(rPro.plan.key === 'free', 'Header x-api-key tn_pro_ falso não eleva plano');

const rBiz = resolverPlanoToken('Bearer tn_biz_live_production', null);
assert(rBiz.plan.key === 'free', 'Prefixo tn_biz_ falso não eleva plano');

const rMaster = resolverPlanoToken('Bearer tn_master_admin_root', null);
assert(rMaster.plan.key === 'free', 'Prefixo tn_master_ falso não eleva plano');

const rInvalido = resolverPlanoToken('Bearer token_invalido_xyz', null);
assert(rInvalido.plan.key === 'free' && !rInvalido.error, 'Token inválido segue no plano free sem chave obrigatória');

// 2. Isolamento de Tags HTML e W3C
console.log('\n--- 2. Isolamento de Tags HTML e W3C ---');
const htmlExemplo = '<p>Olá <strong>mundo</strong>, visite nosso <a href="https://ponte.ozpro.com.br">site</a>.</p>';
const { textoLimpo, tags } = isolarTagsHtml(htmlExemplo);
assert(tags.length === 6, 'Isolou todas as 6 tags HTML');
assert(!textoLimpo.includes('<p>') && !textoLimpo.includes('<strong>'), 'Texto limpo não possui tags');
const restaurado = restaurarTagsHtml(textoLimpo, tags);
assert(restaurado === htmlExemplo, 'Restauração de tags HTML preserva 100% da estrutura original');

// 3. Teste de Worker HTTP e Headers de Telemetria
console.log('\n--- 3. Telemetria e Matriz de Planos no Worker ---');
const reqTest = new Request('https://api.test/api/translate?q=Hello&para=pt', {
  headers: { 'Authorization': 'Bearer tn_pro_live_sandbox' }
});
const resTest = await worker.fetch(reqTest, mockEnv);
assert(resTest.status === 200, 'Worker responde 200 OK');
assert(resTest.headers.get('x-tradninja-plan') === 'free', 'Header x-tradninja-plan: free (chave falsa não eleva)');
assert(Number(resTest.headers.get('x-tradninja-max-phrases')) >= TRADNINJA_PLANS.free.maxPhrases, 'Header x-tradninja-max-phrases expandido para páginas completas');

const bodyTest = await resTest.json();
assert(bodyTest.ok === true, 'JSON de resposta tem ok: true');
assert(bodyTest.textoTraduzido.length > 0, `Tradução gerada com sucesso: "${bodyTest.textoTraduzido}"`);
assert(bodyTest.provedor.includes('cloudflare') || bodyTest.provedor.includes('google'), `Provedor neural ativo: ${bodyTest.provedor}`);

// 4. Teste de Rate Limiting (429)
console.log('\n--- 4. Rate Limiting Dinâmico & Bloqueio HTTP 429 ---');
resetRateLimits();
const rl1 = checkRateLimit('key_test_direct', 2);
assert(rl1.allowed === true, 'Primeira requisição permitida');
const rl2 = checkRateLimit('key_test_direct', 2);
assert(rl2.allowed === true, 'Segunda requisição permitida');
const rl3 = checkRateLimit('key_test_direct', 2);
assert(rl3.allowed === false, 'Rate limit bloqueia quando limite RPM é excedido');
assert(rl3.retryAfter > 0, 'Cabeçalho Retry-After presente: ' + rl3.retryAfter + 's');

// 5. Teste de Lote com limite de frases
console.log('\n--- 5. Processamento em Lote & Limite de Frases ---');
const reqLote = new Request('https://api.test/api/translate', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer tn_free_lote_test',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    phrases: ['Bom dia', 'Boa tarde', 'Boa noite'],
    para: 'en'
  })
});
const resLote = await worker.fetch(reqLote, mockEnv);
assert(resLote.status === 200, 'Lote processado com status 200');
const bodyLote = await resLote.json();
assert(bodyLote.totalProcessado === 3, 'Processou 3 frases em lote');

// Excesso de frases
const reqExcesso = new Request('https://api.test/api/translate', {
  method: 'POST',
  headers: {
    'Authorization': 'Bearer tn_free_lote_test',
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    phrases: Array(TRADNINJA_PLANS.free.maxPhrases + 10).fill('Frase de teste'),
    para: 'en'
  })
});
const resExcesso = await worker.fetch(reqExcesso, mockEnv);
assert(resExcesso.status === 400, 'Excesso de frases rejeitado com HTTP 400');
const bodyExcesso = await resExcesso.json();
assert(bodyExcesso.error === 'PHRASE_LIMIT_EXCEEDED', 'Erro tipado PHRASE_LIMIT_EXCEEDED retornado');

// 6. Teste de Rotas Dedicadas por Idioma (/api/translate/:target)
console.log('\n--- 6. Rotas Dedicadas de Idiomas (/api/translate/:target) ---');
const rotasDedicadas = ['en', 'es', 'fr', 'de', 'it', 'ja', 'zh'];
for (const lang of rotasDedicadas) {
  const reqDedicada = new Request(`https://api.test/api/translate/${lang}?q=Bom+dia`, {
    headers: { 'x-api-key': 'tn_pro_test_key' }
  });
  const resDedicada = await worker.fetch(reqDedicada, mockEnv);
  assert(resDedicada.status === 200, `Rota dedicada /api/translate/${lang} respondeu 200 OK`);
  const bodyDedicada = await resDedicada.json();
  assert(bodyDedicada.ok === true && bodyDedicada.idiomaDestino === lang, `Rota /api/translate/${lang} traduziu diretamente para ${lang}: "${bodyDedicada.textoTraduzido}"`);
}

// 7. Teste de Matriz Global de Idiomas
console.log('\n--- 7. Teste da Matriz Global de Idiomas ---');
const idiomasTeste = ['pt', 'en', 'es', 'fr', 'de', 'it', 'ja', 'zh', 'ru', 'ar', 'ko', 'nl', 'tr', 'sv', 'hi'];
let idiomasSucesso = 0;
for (const tgt of idiomasTeste) {
  const t = await traduzirTextoCompleto('Obrigado', { de: 'pt', para: tgt, env: mockEnv });
  if (t && t.textoTraduzido) {
    idiomasSucesso++;
  }
}
assert(idiomasSucesso === idiomasTeste.length, `Todos os ${idiomasTeste.length} idiomas mundiais traduzidos com sucesso!`);

console.log(`\n========================================`);
console.log(`🎉 TODOS OS TESTES PASSARAM COM 100% DE SUCESSO! (${pass} aprovados)`);
console.log(`========================================\n`);

