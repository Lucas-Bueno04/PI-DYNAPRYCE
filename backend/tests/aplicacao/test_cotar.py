"""Cotação de cliente novo pela cascata de inferência.

Política de referência: π_LP = 235, τ = 103,5, κ̄ = 1,2, s²/v² = 2, arredondamento em centavos.
"""

from uuid import uuid4

import pytest

from dynaprice.aplicacao.casos_de_uso.cotar import (
    CotarServico,
    PedidoDeCotacao,
    ReproduzirCotacao,
)
from dynaprice.aplicacao.erros import AcessoNegado, NaoEncontrado
from dynaprice.aplicacao.politica_em_memoria import PoliticaEmMemoria
from dynaprice.dominio.modelos import Regime, ValorInvalido
from dynaprice.dominio.modelos.autenticacao import Principal
from tests.aplicacao.preco_apoio import CenarioDePreco
from tests.aplicacao.preco_apoio import preco as preco


@pytest.fixture
def memoria() -> PoliticaEmMemoria:
    return PoliticaEmMemoria()


@pytest.fixture
def cotar(preco: CenarioDePreco, memoria: PoliticaEmMemoria) -> CotarServico:
    return CotarServico(preco.fabrica, preco.relogio, memoria)


def _pedido(regime: Regime = Regime.LP, **campos: object) -> PedidoDeCotacao:
    return PedidoDeCotacao(regime=regime, **campos)  # type: ignore[arg-type]


def test_meses_negativos_sao_recusados(preco: CenarioDePreco, cotar: CotarServico) -> None:
    preco.publicar_politica()
    with pytest.raises(ValorInvalido):
        cotar.executar(preco.aprovador, _pedido(meses=-1))


def test_cotacao_de_outro_inquilino_nao_existe(preco: CenarioDePreco, cotar: CotarServico) -> None:
    preco.publicar_politica()
    cotacao = cotar.executar(preco.aprovador, _pedido())
    estranho = Principal(uuid4(), uuid4(), preco.aprovador.papeis)
    with pytest.raises(NaoEncontrado):
        ReproduzirCotacao(preco.fabrica).executar(estranho, cotacao.id)


def test_principal_sem_papel_e_negado(preco: CenarioDePreco, cotar: CotarServico) -> None:
    preco.publicar_politica()
    sem_papel = Principal(uuid4(), preco.tenant, frozenset())
    with pytest.raises(AcessoNegado):
        cotar.executar(sem_papel, _pedido())
