# Docão Party 🎲🐷

Jogo de tabuleiro estilo Mario Party do Docão: até **10 jogadores** por sala, dado, casas, **Coroa da Porca Véia** e minigames bobos entre as rodadas.

- **Conta:** a mesma do Docão Shooter. O login chama a API de contas do Shooter direto do navegador e a sala confere o token pelo `/api/me` do Worker `docao-shooter-server` (service binding). Nada de Docoins aqui, só a conta e as skins.
- **Skins:** as mesmas do Shooter (modelo 3D e dados copiados de `valentimm/docao-shooter`, pasta `src/shooter/`, sem alterar nada). Para atualizar: `node scripts/sync-shooter.mjs ../docao-shooter`. O visual personalizado da conta (Brechó) também aparece, se estiver equipado no Shooter.
- **Servidor:** Cloudflare Worker `docao-party` + Durable Object `PartyRoom` (uma sala por código de 4 letras).

## Regras (versão 1)
- Cada um joga o dado (1 a 6) na sua vez. Casa azul +3 🌽, vermelha −3 🌽, lamaçal −5 🌽, casa da sorte sorteia um evento.
- Passou pela Coroa com 20 🌽? Compra a Coroa 👑 e ela muda de lugar.
- Depois que todo mundo joga, tem minigame: 1º +10 🌽, 2º +6 🌽, 3º +3 🌽.
- Ganha quem tiver mais Coroas no fim (desempate: milho). 5, 10 ou 15 rodadas.

## Minigames
| | Minigame | Situação |
|---|---|---|
| 🥓 | Bacon Equilibrista | pronto |
| 🌽 | Chuva de Comida | pronto |
| 🟤 | Lama Escorregadia | pronto (física no servidor, 20x/s) |
| 🌀 | Corrida do Rabicho | pronto |
| 😴 | Ronco da Porca Véia | pronto |
| 💣 | Barro Batata Quente | pronto (servidor decide quem está com a bola e quando explode) |
| 🎳 | Boliche (adaptado do docao-boliche: 2 frames, todos ao mesmo tempo; arremesso em 3 toques: mira → força → efeito/curva) | pronto |
| 🏎️ | Kart (pista, física e caixas de `src/kart/`, do docao-kart; 1 volta; turbo de largada, setas de turbo, drift com mini-turbo, itens 🌶️/🥓/🟤 — armadilhas controladas pelo servidor; botões na tela pro celular) | pronto |

Cada minigame é um módulo em `src/client/minigames/` (`create(ctx)` → `update`, `draw`, `score`) e entra na lista de `src/shared/minigames.js`.

## Desenvolvimento
```bash
npm install
npm run build && node scripts/make-worker.mjs   # gera dist/worker.js e o código de deploy (/tmp/deploy-docao-party.js)
node scripts/mock-auth.mjs &                    # contas FALSAS só pra teste local
npx wrangler dev --port 8787                    # abre http://127.0.0.1:8787/?auth=http://127.0.0.1:8799
node scripts/smoke.mjs                          # 3 jogadores, dado e 2 minigames (Playwright)
```
O deploy roda o arquivo gerado no `execute` da API da Cloudflare (bindings: Durable Object `ROOM` e service `SHOOTER` → `docao-shooter-server`).
node scripts/smoke2.mjs                         # fase 2: Ronco, Rabicho e Barro (wrangler dev usa MG_ORDER do wrangler.jsonc)
node scripts/smoke3.mjs                         # fase 3: Lama, Boliche e Kart (troque o MG_ORDER no wrangler.jsonc)
node scripts/smoke4.mjs                         # ajustes: Boliche novo e Kart com itens (MG_ORDER=boliche,kart)
