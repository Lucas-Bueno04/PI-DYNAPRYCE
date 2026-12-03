from decimal import Decimal

import pytest

from dynaprice.dominio.modelos import (
    Competencia,
    Direcionadores,
    Empresa,
    Regime,
    Vinculo,
    fabricar_politica,
)
from dynaprice.dominio.precificacao import (
    AgregadorDeContratos,
    EquacoesDeTempo,
    MotivoPendencia,
)
from tests.dominio.modelos.documentos import documento_tabela_7

REF = Competencia(2025, 12)
TABELA_7 = {
    "notas_entrada": Decimal(30),
    "lancamentos_manuais": Decimal(40),
    "empregados": Decimal(2),
}


def _meses(empresa_id: str, quantos: int = 12) -> list[Direcionadores]:
    return [Direcionadores(empresa_id, REF.somar(-i), TABELA_7) for i in range(quantos)]


@pytest.fixture
def agregador() -> AgregadorDeContratos:
    return AgregadorDeContratos(EquacoesDeTempo(fabricar_politica(documento_tabela_7())))


def test_contrato_sem_principal_fica_pendente(agregador: AgregadorDeContratos) -> None:
    resultado = agregador.agregar(
        REF, [Empresa("a", Regime.SN)], [Vinculo("a", "c1", desde=REF)], _meses("a")
    )
    assert resultado.contratos == ()
    assert resultado.pendencias[0].referencia == "c1"
    assert resultado.pendencias[0].motivo is MotivoPendencia.SEM_PRINCIPAL
