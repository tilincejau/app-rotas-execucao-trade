"""
EXP -> aba "exp_chopp" da planilha da Rota Chopp / Promotor
-----------------------------------------------------------
Lê todos os arquivos  exp-pedidos-AAAA-MM.xlsx  da pasta  dados/Exp,  fica só com as linhas de CHOPP
(produto "DRAFT BEER ...") e monta a tabela que o app usa:

  Mes | Emissao | CodCli | ProdCod | Produto | Marca | Litros | TabPreco | PrecoUnit | PrecoLitro | QtdeBarris | Aderido

- Aderido = Tab. Preço 459, 349 ou 350.
- Litros sai do nome do produto (ex.: "905321 - DRAFT BEER AMSTEL DARK 30L" -> 30). Preço por litro = Preço Unit. / Litros.
- Mantém só os 3 meses mais recentes (mês atual + 2 anteriores).

Como usar na rotina rota_execucao:
    from exp_chopp import montar_exp_chopp
    df = montar_exp_chopp(r"C:\\Users\\joao.marcelo\\Desktop\\python\\rota_execucao\\dados\\Exp")
    # ... e sobe "df" para a aba  exp_chopp  da planilha nova, do mesmo jeito que as outras abas.

Rodando direto (python exp_chopp.py) ele grava  dados/Exp/exp_chopp.xlsx  para conferência.
"""
import glob
import os
import re
import sys

import pandas as pd

ADERIDO = {459, 349, 350}
PASTA_PADRAO = r"C:\Users\joao.marcelo\Desktop\python\rota_execucao\dados\Exp"


def _marca(produto: str) -> str:
    nome = re.sub(r"^\s*\d+\s*-\s*", "", str(produto)).upper()          # tira o código
    nome = re.sub(r"^DRAFT\s+BEER\s+", "", nome)                           # tira "DRAFT BEER"
    nome = re.sub(r"\s*\d+\s*L?\s*$", "", nome).strip()                    # tira a litragem do fim
    return nome.title()


def _litros(produto: str):
    m = re.search(r"(\d+)\s*L?\s*$", str(produto).strip(), re.I)
    return int(m.group(1)) if m else None


def _num(v):
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return 0.0


def montar_exp_chopp(pasta: str = PASTA_PADRAO, meses: int = 3) -> pd.DataFrame:
    arquivos = sorted(glob.glob(os.path.join(pasta, "exp-pedidos-*.xlsx")))
    if not arquivos:
        raise FileNotFoundError(f"Nenhum exp-pedidos-*.xlsx em {pasta}")
    partes = []
    for arq in arquivos:
        df = pd.read_excel(arq, dtype=str)
        df = df[df["Produto"].astype(str).str.upper().str.contains("DRAFT BEER", na=False)]
        if not df.empty:
            partes.append(df)
    if not partes:
        return pd.DataFrame(columns=["Mes", "Emissao", "CodCli", "ProdCod", "Produto", "Marca", "Litros",
                                     "TabPreco", "PrecoUnit", "PrecoLitro", "QtdeBarris", "Aderido"])
    d = pd.concat(partes, ignore_index=True)
    emissao = pd.to_datetime(d["Emissão"], dayfirst=True, errors="coerce")
    out = pd.DataFrame({
        "Mes": emissao.dt.strftime("%Y-%m"),
        "Emissao": emissao.dt.strftime("%d/%m/%Y"),
        "CodCli": d["Cliente"].astype(str).str.extract(r"^\s*(\d{4}-\d{4})", expand=False),
        "ProdCod": d["Produto"].astype(str).str.extract(r"^\s*(\d+)", expand=False),
        "Produto": d["Produto"].astype(str).str.replace(r"^\s*\d+\s*-\s*", "", regex=True).str.strip(),
        "Marca": d["Produto"].map(_marca),
        "Litros": d["Produto"].map(_litros),
        "TabPreco": pd.to_numeric(d["Tab. Preço"], errors="coerce").astype("Int64"),
        "PrecoUnit": d["Preço Unit."].map(_num).round(2),
        "QtdeBarris": d["Qtde. CX"].map(_num) + d["Qtde. Unit."].map(_num),
    })
    out["PrecoLitro"] = (out["PrecoUnit"] / out["Litros"]).round(2)
    out["Aderido"] = out["TabPreco"].isin(ADERIDO).map({True: "SIM", False: "NAO"})
    out = out.dropna(subset=["CodCli", "Mes"])
    # só os últimos N meses (o arquivo do mês atual é baixado de novo todo dia)
    ultimos = sorted(out["Mes"].unique())[-meses:]
    out = out[out["Mes"].isin(ultimos)]
    cols = ["Mes", "Emissao", "CodCli", "ProdCod", "Produto", "Marca", "Litros", "TabPreco", "PrecoUnit",
            "PrecoLitro", "QtdeBarris", "Aderido"]
    return out[cols].sort_values(["CodCli", "Mes", "Emissao"]).reset_index(drop=True)


if __name__ == "__main__":
    pasta = sys.argv[1] if len(sys.argv) > 1 else PASTA_PADRAO
    df = montar_exp_chopp(pasta)
    destino = os.path.join(pasta, "exp_chopp.xlsx")
    df.to_excel(destino, sheet_name="exp_chopp", index=False)
    print(f"{len(df)} linhas de chopp ({', '.join(sorted(df['Mes'].unique()))}) -> {destino}")
