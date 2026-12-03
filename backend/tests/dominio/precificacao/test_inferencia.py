"""Cascata de inferência (Quadro 3 adaptado; Eq. 56 e 79)."""

from decimal import Decimal

import pytest
from hypothesis import given
from hypothesis import strategies as st

from dynaprice.dominio.modelos import (
    Dinheiro,
    Horas,
    Kappa,
    Regime,
    ValorInvalido,
    fabricar_politica,
)
from dynaprice.dominio.precificacao import (
    InferenciaDePreco,
    NivelDeInformacao,
    PisoDoRegime,
    PoliticaDePreco,
    fator_de_credibilidade,
)
from tests.dominio.modelos.documentos import documento_tabela_7

POLITICA = fabricar_politica(documento_tabela_7())  # s²/v² = 2
INFERENCIA = InferenciaDePreco(PoliticaDePreco(POLITICA), PisoDoRegime(POLITICA))
horas = st.decimals(min_value=Decimal(0), max_value=Decimal(300), places=3).map(Horas)
kappas = st.decimals(min_value=Decimal(1), max_value=Decimal("1.2"), places=2).map(Kappa)


@given(st.integers(0, 11), st.decimals(min_value=Decimal("0.01"), max_value=Decimal(100), places=2))
def test_credibilidade_cresce_com_os_meses(m: int, razao: Decimal) -> None:
    z, z_mais = fator_de_credibilidade(m, razao), fator_de_credibilidade(m + 1, razao)
    assert 0 <= z < z_mais < 1


def test_sem_historico_e_o_piso_do_regime() -> None:
    preco = INFERENCIA.preco(Regime.LP, None, meses=0)
    assert preco.valor == Dinheiro.de("235")
    assert preco.provisorio
    assert preco.nivel is NivelDeInformacao.SEM_HISTORICO
    assert preco.credibilidade == 0


def test_regime_ausente_e_rejeitado() -> None:
    with pytest.raises(ValorInvalido, match="regime"):
        INFERENCIA.preco(None, Horas.de("1"), meses=3)


@given(st.sampled_from(list(Regime)), horas, st.integers(1, 11), kappas)
def test_parcial_fica_entre_o_piso_e_o_alvo_proprio(
    regime: Regime, h: Horas, m: int, kappa: Kappa
) -> None:
    preco = INFERENCIA.preco(regime, h, meses=m, kappa=kappa)
    piso = POLITICA.piso(regime).valor
    alvo = kappa.valor * max(piso, POLITICA.tarifa * h)
    assert piso <= preco.exato <= alvo  # A1/A2 preservados (seção 6.9)
