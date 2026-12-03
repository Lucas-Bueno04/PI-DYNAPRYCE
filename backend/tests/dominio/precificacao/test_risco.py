from decimal import Decimal

from hypothesis import given
from hypothesis import strategies as st

from dynaprice.dominio.modelos import Dinheiro
from dynaprice.dominio.precificacao import GatilhoDeRevisao, avaliar_risco_de_perda

GATILHO = GatilhoDeRevisao(Decimal("0.15"))


@given(
    st.decimals(min_value=Decimal("1.16"), max_value=Decimal(20), places=2),
    st.decimals(min_value=Decimal("0.001"), max_value=Decimal("0.5"), places=3),
)
def test_anos_e_o_menor_inteiro_em_que_o_alvo_alcanca_o_preco(
    distancia: Decimal, inflacao: Decimal
) -> None:
    risco = avaliar_risco_de_perda(Dinheiro(distancia * 100), Dinheiro.de("100"), GATILHO, inflacao)
    assert risco is not None and risco.anos_ate_o_alvo is not None
    anos = risco.anos_ate_o_alvo
    assert (1 + inflacao) ** anos >= Dinheiro(distancia * 100).valor / 100
    assert (1 + inflacao) ** (anos - 1) < Dinheiro(distancia * 100).valor / 100
