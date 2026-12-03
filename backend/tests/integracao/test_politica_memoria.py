from uuid import UUID

import pytest
from psycopg_pool import ConnectionPool

from dynaprice.adaptadores.saida.postgres import FabricaDeUnidadesPostgres
from dynaprice.aplicacao.politica_em_memoria import PoliticaEmMemoria
from tests.dominio.modelos.documentos import documento_tabela_7
from tests.fakes import RelogioFixo


@pytest.fixture
def fabrica(pool: ConnectionPool) -> FabricaDeUnidadesPostgres:
    return FabricaDeUnidadesPostgres(pool, RelogioFixo())


def _publicar(fabrica: FabricaDeUnidadesPostgres, tenant: UUID) -> int:
    with fabrica.para_tenant(tenant) as uow:
        versao = uow.politicas.salvar_rascunho(documento_tabela_7())
        uow.politicas.publicar(versao, None, RelogioFixo().agora())
    return versao


def test_reaproveita_enquanto_a_versao_nao_muda(
    fabrica: FabricaDeUnidadesPostgres, novo_tenant: UUID
) -> None:
    _publicar(fabrica, novo_tenant)
    memoria = PoliticaEmMemoria()
    with fabrica.para_tenant(novo_tenant) as uow:
        primeira = memoria.vigente(uow, novo_tenant)
    with fabrica.para_tenant(novo_tenant) as uow:
        segunda = memoria.vigente(uow, novo_tenant)
    assert primeira is segunda
