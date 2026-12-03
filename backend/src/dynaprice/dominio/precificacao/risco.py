"""Acima do alvo além do gatilho, a transição congela o preço nominal (Eq. 72) e o alvo só o
alcança pela inflação, em ⌈ln(P/P*) / ln(1 + π)⌉ ciclos anuais (Prop. 8e).
"""

from dataclasses import dataclass
from decimal import Decimal

from dynaprice.dominio.modelos import Dinheiro
from dynaprice.dominio.precificacao.gatilho import GatilhoDeRevisao
from dynaprice.dominio.precificacao.transicao import ciclos_ate_o_alvo

MESES_DO_ANO = 12


@dataclass(frozen=True, slots=True)
class RiscoDePerda:
    excesso: Decimal  # P / P* − 1
    excesso_anual: Decimal  # 12 · (P − P*)
    anos_ate_o_alvo: int | None  # None: sem inflação, o alvo não alcança o preço


def avaliar_risco_de_perda(
    vigente: Dinheiro, alvo: Dinheiro, gatilho: GatilhoDeRevisao, inflacao_anual: Decimal | None
) -> RiscoDePerda | None:
    if vigente <= alvo or not gatilho.avaliar(vigente, alvo).dispara:
        return None
    distancia = vigente.valor / alvo.valor
    anos = None
    if inflacao_anual is not None and inflacao_anual > 0:
        anos = ciclos_ate_o_alvo(distancia, inflacao_anual)
    return RiscoDePerda(distancia - 1, MESES_DO_ANO * (vigente.valor - alvo.valor), anos)
