"""Transição limitada com congelamento (Eq. 72, Algoritmo 3) e Proposição 8."""

from decimal import Decimal

import pytest
from hypothesis import assume, given
from hypothesis import strategies as st

from dynaprice.dominio.modelos import Dinheiro, ValorInvalido
from dynaprice.dominio.precificacao import (
    ArredondamentoAoCentavo,
    ArredondamentoComercial,
    RegraDeTransicao,
    ciclos_ate_o_alvo,
)

THETA = Decimal("0.15")
REGRA = RegraDeTransicao(THETA, ArredondamentoAoCentavo())
precos = st.decimals(min_value=Decimal(50), max_value=Decimal(5000), places=2).map(Dinheiro)
inflacoes = st.decimals(min_value=Decimal(0), max_value=Decimal("0.12"), places=3)


def test_inflacao_negativa_recusada() -> None:
    with pytest.raises(ValorInvalido):
        REGRA.proximo(Dinheiro.de("100"), Dinheiro.de("200"), inflacao=Decimal("-0.01"))


def test_theta_negativo_recusado() -> None:
    with pytest.raises(ValorInvalido):
        RegraDeTransicao(Decimal("-0.1"), ArredondamentoAoCentavo())


@given(precos, precos, inflacoes)
def test_a_nominal_nunca_diminui(vigente: Dinheiro, alvo: Dinheiro, pi: Decimal) -> None:
    assert REGRA.proximo(vigente, alvo, inflacao=pi).novo >= vigente


@given(precos, precos, inflacoes)
def test_b_alta_real_limitada(vigente: Dinheiro, alvo: Dinheiro, pi: Decimal) -> None:
    passo = REGRA.proximo(vigente, alvo, inflacao=pi)
    assert passo.novo.valor <= passo.corrigido * (1 + THETA) + Decimal("0.005")


@given(precos, precos, inflacoes)
def test_c_nunca_ultrapassa_o_alvo_partindo_de_baixo(
    vigente: Dinheiro, alvo: Dinheiro, pi: Decimal
) -> None:
    assume(vigente <= alvo)
    assert REGRA.proximo(vigente, alvo, inflacao=pi).novo <= alvo


@given(precos, st.decimals(min_value=Decimal("1.01"), max_value=Decimal(4), places=3))
def test_d_chega_em_teto_de_ln_g_sobre_ln_1_mais_theta(inicial: Dinheiro, g: Decimal) -> None:
    alvo = Dinheiro.de(inicial.valor * g)
    distancia = alvo.valor / inicial.valor
    t = ciclos_ate_o_alvo(distancia, THETA)
    # fora da vizinhança de (1+θ)^t = G, onde o centavo decide o ciclo
    assume(all(abs((1 + THETA) ** k / distancia - 1) > Decimal("0.001") for k in (t - 1, t)))
    preco, ciclos = inicial, 0
    while preco < alvo:
        preco, ciclos = REGRA.proximo(preco, alvo).novo, ciclos + 1
    assert ciclos == t


@given(precos, precos)
def test_comercial_preserva_a_e_c(vigente: Dinheiro, alvo: Dinheiro) -> None:
    regra = RegraDeTransicao(THETA, ArredondamentoComercial(Decimal(5)))
    novo = regra.proximo(vigente, alvo).novo
    assert novo >= vigente
    if vigente <= alvo:
        assert novo <= alvo
