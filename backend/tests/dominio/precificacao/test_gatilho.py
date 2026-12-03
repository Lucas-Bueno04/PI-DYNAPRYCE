"""Gatilho de revisão com zona morta simétrica em log (Eq. 74)."""

from decimal import Decimal

from hypothesis import given
from hypothesis import strategies as st

from dynaprice.dominio.modelos import Dinheiro
from dynaprice.dominio.precificacao import GatilhoDeRevisao

GATILHO = GatilhoDeRevisao(Decimal("0.15"))
precos = st.decimals(min_value=Decimal(10), max_value=Decimal(10000), places=2).map(Dinheiro)


@given(precos, precos)
def test_simetria_multiplicativa(p: Dinheiro, alvo: Dinheiro) -> None:
    """|ln(P/P*)| = |ln(P*/P)|: subir ou descer pelo mesmo fator dispara igual."""
    assert GATILHO.avaliar(p, alvo).dispara == GATILHO.avaliar(alvo, p).dispara


@given(precos)
def test_preco_no_alvo_nunca_dispara(p: Dinheiro) -> None:
    assert not GATILHO.avaliar(p, p).dispara
