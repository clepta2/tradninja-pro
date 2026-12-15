# TradNinja Pro

![CI](https://github.com/clepta2/tradninja-pro/actions/workflows/ci.yml/badge.svg)
![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-yellow)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-orange)
![License: MIT](https://img.shields.io/badge/License-MIT-green)

API de tradução em JavaScript para Cloudflare Workers, usada pelo OZPro para traduzir textos da interface.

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

Outras rotas: `GET /health`, `GET /api/translate/languages`, `GET /api/translate/en?q=Bom+dia`.

## Limites públicos

Plano público: 30 requisições/minuto por IP, 500/dia por IP, até 50 frases por lote, texto até 20.000 caracteres e corpo até 128 KB. Chave falsa não eleva o plano. Não envie chave na query string.

## Segurança

Segredos de provedores ficam como secrets/bindings do Worker, nunca no código nem no README. Não traduza senhas, chaves ou dados pessoais desnecessários: o texto pode passar por provedores externos de tradução.

## Licença

MIT. Veja `LICENSE`.
