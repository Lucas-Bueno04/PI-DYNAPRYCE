from decimal import Decimal
from pathlib import Path

import pytest
from typer.testing import CliRunner

from dynaprice.adaptadores.saida.arquivos import LeitorDeCarteiraCsv
from dynaprice.adaptadores.saida.sintetico import GeradorDeCarteiraSintetica, ParametrosSinteticos
from dynaprice.dominio.estimacao.diagnostico import AnalisadorDoLaboratorio
from dynaprice.dominio.modelos import Competencia, Relatorio
from dynaprice.principal import app

SECOES = (
    "Carteira",
    "Curva preço × esforço",
    "Concentração (Lorenz e Gini)",
    "Desalinhamento entre preço e esforço",
    "Equações de tempo (Huber)",
    "Modelo de esforço (Ridge)",
    "Pisos propostos por regime",
    "Tarifa",
    "Sensibilidade de θ e δ",
    "Credibilidade s²/v²",
    "Validação por ocultação (EPAM)",
    "Contratos mistos",
    "Mudanças de regime na janela",
    "Dias de fechamento",
)
REF = Competencia(2025, 12)


@pytest.fixture(scope="module")
def relatorio() -> Relatorio:
    carteira = GeradorDeCarteiraSintetica(ParametrosSinteticos(semente=42)).extrair(
        Competencia(2025, 1), REF
    )
    return AnalisadorDoLaboratorio().analisar(carteira, REF)


def test_numeros_na_forma_do_artigo(relatorio: Relatorio) -> None:
    tarifa = {i.rotulo: i.valor for i in relatorio.secao("Tarifa").itens}
    tau = Decimal(tarifa["τ̂ (preço revelado)"].replace(".", "").replace(",", "."))
    assert Decimal(80) <= tau <= Decimal(130)
    curva = {i.rotulo: i.valor for i in relatorio.secao("Curva preço × esforço").itens}
    assert "b" in curva and "a" in curva


def test_cli_lab_relatorio(tmp_path: Path) -> None:
    entrada, saida = tmp_path / "sintetico-42", tmp_path / "relatorio"
    runner = CliRunner()
    gerar = runner.invoke(
        app, ["lab", "sintetico", "--semente", "42", "--contratos", "60", "--saida", str(entrada)]
    )
    assert gerar.exit_code == 0, gerar.output
    assert LeitorDeCarteiraCsv(entrada).extrair(Competencia(2025, 1), REF).contratos
    resultado = runner.invoke(
        app, ["lab", "relatorio", "--entrada", str(entrada), "--saida", str(saida)]
    )
    assert resultado.exit_code == 0, resultado.output
    texto = (saida / "relatorio.md").read_text(encoding="utf-8")
    assert all(f"## {titulo}" in texto for titulo in SECOES)
    assert (saida / "politica_rascunho.json").exists()
