from uuid import uuid4

import pytest

from dynaprice.dominio.modelos import Competencia, Dinheiro, TransicaoInvalida
from dynaprice.dominio.modelos.recomendacao import Recomendacao

POR = uuid4()


def _pendente() -> Recomendacao:
    return Recomendacao(
        id=uuid4(),
        contrato_id="C1",
        preco_alvo_id=uuid4(),
        politica_versao=1,
        competencia=Competencia(2027, 1),
        efeito=Competencia(2027, 3),
        preco_vigente=Dinheiro.de(437),
        preco_proposto=Dinheiro.de("502.55"),
        trajetoria=(Dinheiro.de("502.55"), Dinheiro.de("577.93"), Dinheiro.de("614.27")),
    )


def test_aprovada_nao_expira() -> None:
    with pytest.raises(TransicaoInvalida):
        _pendente().aprovar(POR).expirar()
