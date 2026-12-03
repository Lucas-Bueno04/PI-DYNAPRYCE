"""Protocolo de ocultação (artigo 5.15/10.5): oculta-se a informação de clientes conhecidos,
infere-se o preço e mede-se o EPAM contra o preço-alvo conhecido.

Política da Tabela 7: π_LP = 235, π_SN = 185, τ = 103,5, s²/v² = 2.
"""

from decimal import Decimal

import pytest

from dynaprice.dominio.estimacao.ocultacao import (
    ContratoConhecido,
    LinhaDeEpam,
    ResultadoDaOcultacao,
    executar_ocultacao,
)
from dynaprice.dominio.modelos import Departamento, Horas, Regime, ValorInvalido, fabricar_politica
from tests.dominio.modelos.documentos import documento_tabela_7

POLITICA = fabricar_politica(documento_tabela_7())
TODOS = frozenset(Departamento)


def _contrato(
    i: int, regime: Regime, horas: Decimal | int | str, deptos: frozenset[Departamento] = TODOS
) -> ContratoConhecido:
    return ContratoConhecido(f"C{i:02d}", regime, deptos, tuple(Horas.de(horas) for _ in range(12)))


def _lp(n: int = 10) -> list[ContratoConhecido]:
    return [_contrato(i, Regime.LP, 3) for i in range(n)]  # alvo = max(235; 310,5) = 310,5


def _linha(resultado: ResultadoDaOcultacao, estimador: str, meses: int) -> LinhaDeEpam:
    (linha,) = [x for x in resultado.linhas if x.estimador == estimador and x.meses == meses]
    return linha


def test_recusa_poucos_contratos_e_dobras_invalidas() -> None:
    with pytest.raises(ValorInvalido, match="contratos"):
        executar_ocultacao(_lp(3), POLITICA, dobras=5)
    with pytest.raises(ValorInvalido, match="dobras"):
        executar_ocultacao(_lp(10), POLITICA, dobras=1)
    with pytest.raises(ValorInvalido, match="meses"):
        executar_ocultacao(_lp(10), POLITICA, meses_ocultos=(12,), dobras=5)


def test_recusa_contrato_sem_12_meses() -> None:
    curto = ContratoConhecido("X", Regime.LP, TODOS, (Horas.de(3),) * 11)
    with pytest.raises(ValorInvalido, match="12 meses"):
        executar_ocultacao([*_lp(9), curto], POLITICA, dobras=5)
