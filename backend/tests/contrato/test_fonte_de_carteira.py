"""Teste de contrato da porta FonteDeCarteira.

Os mesmos testes rodam em todas as implementações: gerador sintético e leitor de CSV
(e, nos passos seguintes, planilha e Domínio).
"""

from collections.abc import Callable
from pathlib import Path

import pytest

from dynaprice.adaptadores.saida.arquivos import EscritorDeCarteiraCsv, LeitorDeCarteiraCsv
from dynaprice.adaptadores.saida.planilha import LeitorDePlanilhaDoEscritorio, Pseudonimizador
from dynaprice.adaptadores.saida.sintetico import GeradorDeCarteiraSintetica, ParametrosSinteticos
from dynaprice.aplicacao.portas import FonteDeCarteira
from dynaprice.dominio.modelos import Competencia, ValorInvalido
from tests.adaptadores.planilha_exemplo import escrever_planilha

INICIO, FIM = Competencia(2025, 1), Competencia(2025, 12)
type Fabrica = Callable[[Path], FonteDeCarteira]


def _sintetica(_: Path) -> FonteDeCarteira:
    return GeradorDeCarteiraSintetica(ParametrosSinteticos(semente=9, contratos=40))


def _csv(pasta: Path) -> FonteDeCarteira:
    EscritorDeCarteiraCsv(pasta).escrever(_sintetica(pasta).extrair(INICIO, FIM))
    return LeitorDeCarteiraCsv(pasta)


def _planilha(pasta: Path) -> FonteDeCarteira:
    escrever_planilha(_sintetica(pasta).extrair(INICIO, FIM), pasta)
    return LeitorDePlanilhaDoEscritorio(pasta, Pseudonimizador(b"chave-de-teste-de-contrato-123"))


@pytest.fixture(params=[_sintetica, _csv, _planilha], ids=["sintetica", "csv", "planilha"])
def fonte(request: pytest.FixtureRequest, tmp_path: Path) -> FonteDeCarteira:
    fabrica: Fabrica = request.param
    return fabrica(tmp_path)


def test_janela_invertida_e_recusada(fonte: FonteDeCarteira) -> None:
    with pytest.raises(ValorInvalido):
        fonte.extrair(FIM, INICIO)


def test_csv_pasta_inexistente(tmp_path: Path) -> None:
    with pytest.raises(ValorInvalido):
        LeitorDeCarteiraCsv(tmp_path / "nada").extrair(INICIO, FIM)
