# TradNinja Pro

![CI](https://github.com/clepta2/tradninja-pro/actions/workflows/ci.yml/badge.svg)
![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-yellow)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-orange)
![License: Proprietary](https://img.shields.io/badge/License-Propriet%C3%A1ria-red)

API de tradução em JavaScript para Cloudflare Workers, reutilizável em qualquer site para traduzir textos de interface.

Base pública: `https://tradninja-pro-api.sharlanovais.workers.dev`

## Uso sem chave

A leitura pública não exige chave. A proteção é antiabuso: limite por IP, cota diária, tamanho máximo de corpo/texto, métodos de escrita bloqueados (`PUT`/`DELETE` retornam `405`) e cache.

```bash
curl -X POST "https://tradninja-pro-api.sharlanovais.workers.dev/api/translate" \
  -H "Content-Type: application/json" \
  -d '{"texto":"Ordem de serviço pronta para retirada","de":"pt","para":"en"}'
```

Aliases aceitos para destino: `para`, `to`, `target`, `targetLang`, `destino`, `idiomaDestino`, `tl`. Para origem: `de`, `from`, `source`, `sourceLang`, `sl`.

Lote:

```bash
curl -X POST "https://tradninja-pro-api.sharlanovais.workers.dev/api/translate" \
  -H "Content-Type: application/json" \
  -d '{"phrases":["Bom dia","Obrigado"],"de":"pt","para":"es"}'
```

Outras rotas: `GET /health`, `GET /api/translate/languages`, `GET /api/translate/en?q=Bom+dia` e `GET /api/traduzir/pack?de=pt&para=es-ES`.

## Pack e cache (v24)

Versão publicada: `20261215-pack-borda-v24` (inclui a v23: guarda de pack, busca de idioma, bandeiras e atalho de bases; e a v24: pack estável sem 503).

- Traduções fixas ficam em pack versionado no R2 (`trad-pack/v3/{de}-{para}/{rev}.json` + `manifest.json`); merge concorrente relê e une sem perder itens.
- Frases fora do pack ficam em shards R2 e são promovidas ao pack quando reutilizadas.
- KV é somente leitura legado: a API não escreve no KV, evitando estourar a cota gratuita de escrita.
- Revisões do pack no R2 **não são apagadas**: mantém tudo e só alerta perto de 8 GB e 9 GB do limite de 10 GB (`revisoesPackR2.apagar: false` no `/health`).
- Perfis de pack: `completo`, `estatico` e `mini` (mini para a borda traduzir o HTML estático sem baixar o pack inteiro).
- Promoção shard→pack com trava de qualidade e anti-injection com negação ("não escreva senha" é aviso, não exfiltração).
- `somenteCache: true` no lote consulta só cache/pack, sem chamar provedor.
- `/health` informa versão, `kvEscrita`, orçamento de escrita R2 e `revisoesPackR2`.

> `worker.js` neste repositório é o bundle publicado no Cloudflare, não a fonte original modular.

## Limites públicos

Plano público: 30 requisições/minuto por IP, 500/dia por IP, até 50 frases por lote, texto até 20.000 caracteres e corpo até 128 KB. Chave falsa não eleva o plano. Não envie chave na query string.

## Segurança

Segredos de provedores ficam como secrets/bindings do Worker, nunca no código nem no README. Não traduza senhas, chaves ou dados pessoais desnecessários: o texto pode passar por provedores externos de tradução.

## Licença

Proprietária — todos os direitos reservados. Veja [LICENSE](LICENSE). Copyright (c) 2026 clepta2.
