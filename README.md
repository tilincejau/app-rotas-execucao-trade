# Rotas de Campo – Executivo de Chopp e Promotor

App separado do "Rotas de Execução", mesmo modelo: GitHub Pages (telas) + Apps Script (servidor) + Planilha Google (base).
Cada visita gera **1 PDF** na pasta do Drive `1xisKxODZ4GrIGBhBsw1uGhXjjSAFWZfM` (subpastas *Executivo de Chopp* / *Promotor* e o mês). Não envia e-mail.

## 1. Planilha (base)
- A planilha `1BOFfBktfHj-oWaaCoH1UHXoWCQBk_B7V` precisa ser **Planilhas Google**. Se for um arquivo Excel no Drive:
  abra → Arquivo → Salvar como Planilhas Google, e use o ID da planilha nova no `PLANILHA_ID` do Code.gs.
- Abas usadas: `base_clientes`, `chopeiras_giro`, `refrigeracao_comodatos`, `fds`, `produtos`, `_atualizacao`,
  as `vendas_AAAA-MM` e a nova **`exp_chopp`** (ver item 4).
- Aba `usuarios`: login, senha, nome, **perfil** (`Executivo` ou `Promotor`; `ADM`/`STM` veem todas as rotas), ativo (SIM/NAO).

## 2. Apps Script
1. script.google.com → Novo projeto "Rotas de Campo" → cole `apps-script/Code.gs`.
2. Rode `prepararPlanilha` (aceite as permissões) e depois `instalarGatilhos`
   (PDF das visitas a cada 10 min e pacote de dados a cada hora).
3. Implantar → Nova implantação → App da Web: Executar como **Eu**, Acesso **Qualquer pessoa** → copie a URL.

## 3. GitHub
1. Novo repositório (ex.: `app-rotas-campo`) com tudo desta pasta, **menos** `apps-script/`, `python/` e este README.
2. Em `js/config.js` cole a URL do Apps Script.
3. Settings → Pages → branch main / root.

## 4. EXP (rotina Python)
`python/exp_chopp.py` lê `dados/Exp/exp-pedidos-AAAA-MM.xlsx`, fica só com o chopp (DRAFT BEER) e monta a tabela
da aba **exp_chopp**: Mes, Emissao, CodCli, ProdCod, Produto, Marca, Litros, TabPreco, PrecoUnit, PrecoLitro, QtdeBarris, Aderido.
Na rotina `rota_execucao`, depois de baixar o exp:
```python
from exp_chopp import montar_exp_chopp
df = montar_exp_chopp(r"C:\Users\joao.marcelo\Desktop\python\rota_execucao\dados\Exp")
# subir df para a aba "exp_chopp" da planilha nova, igual às outras abas
```
Primeira vez: baixe os 2 meses anteriores + o atual. Depois, só o mês atual (o arquivo do mês é substituído).

## Regras principais
- **Executivo – Rotina chopp:** só PDVs da aba `chopeiras_giro`. Aderido = Tab. Preço 459/349/350. Preço por litro = Preço Unit. ÷ litros do barril (30L/50L).
  Comodato: vermelho = vencido, amarelo = vence em até 60 dias (pede plano de ação).
- **Executivo – PDV Conquista:** qualquer PDV da base (ou PDV sem cadastro).
- **Promotor:** canais Mini A/B, Mini C/D, Super A/B, Super C/D e Hipermercado **+ os PDVs da aba `clientes_fixos`** (CodCli … Visita = dia da semana; um PDV pode aparecer em vários dias).
  Na lista há o filtro **📌 Clientes fixos** (todos ou de um dia); ao abrir a rota, já vem nos fixos de hoje.
  Visita em 7 passos, iguais aos da Rota de Execução: 1 Presença (FDS + gôndola/geladeira) · 2 Visibilidade · 3 Ativos (geladeira da base,
  perguntas, foto e execução da geladeira) · 4 SKUs e preço · 5 Execuções (fluxos de Craft, Premium, Lono, Mainstream e Mamba Protein
  que o PDV comprou no mês atual ou no anterior) · 6 Análise (alavancas, pontos fortes, oportunidades) · 7 Revisão (nota 4Ps).
  Abas usadas também: `skus_pdv`, `refrigeracao_comodatos`, `clientes_fixos` e as vendas do mês atual e anterior (`_atualizacao`).
- Metas: `js/regras.js` → `METAS` (0 = sem meta, só conta).
