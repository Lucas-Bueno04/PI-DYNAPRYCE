from pathlib import Path
from uuid import UUID

import psycopg
import pytest

from dynaprice.adaptadores.saida.arquivos.ancora import AncoraEmArquivo
from dynaprice.adaptadores.saida.postgres import FabricaDeUnidadesPostgres
from dynaprice.aplicacao.casos_de_uso.ancora import (
    AncorarAuditoria,
    ResultadoDaVerificacao,
    VerificarAuditoria,
)
from tests.conftest import Banco
from tests.fakes import RelogioFixo


@pytest.fixture
def ancora(tmp_path: Path) -> AncoraEmArquivo:
    return AncoraEmArquivo(tmp_path / "ancoras.jsonl")


@pytest.fixture
def relogio() -> RelogioFixo:
    return RelogioFixo()


def _eventos(fabrica: FabricaDeUnidadesPostgres, tenant: UUID, de: int, ate: int) -> None:
    for n in range(de, ate):
        with fabrica.para_tenant(tenant) as uow:
            uow.auditoria.registrar("evento", {"n": n})


def _veredito(
    fabrica: FabricaDeUnidadesPostgres, ancora: AncoraEmArquivo, tenant: UUID
) -> ResultadoDaVerificacao:
    resultados = VerificarAuditoria(fabrica, ancora).executar()
    (resultado,) = [r for r in resultados if r.tenant_id == tenant]
    return resultado


def test_cadeia_reescrita_de_forma_consistente_so_a_ancora_denuncia(
    banco: Banco,
    fabrica: FabricaDeUnidadesPostgres,
    novo_tenant: UUID,
    ancora: AncoraEmArquivo,
    relogio: RelogioFixo,
) -> None:
    """Quem apaga do evento 3 em diante e reescreve com o mesmo mecanismo refaz os hashes."""
    _eventos(fabrica, novo_tenant, 0, 4)
    AncorarAuditoria(fabrica, ancora, relogio).executar()
    with psycopg.connect(banco.superusuario) as s:
        s.execute("DELETE FROM audit.evento WHERE tenant_id = %s AND seq >= 3", (novo_tenant,))
    _eventos(fabrica, novo_tenant, 100, 102)  # seq 3 e 4 com outro conteúdo, cadeia consistente
    with fabrica.para_tenant(novo_tenant) as uow:
        assert uow.auditoria.primeira_quebra() is None  # a cadeia sozinha não vê nada
    r = _veredito(fabrica, ancora, novo_tenant)
    assert r.integro is False and r.quebra_interna is None
    assert [d.seq for d in r.divergencias] == [4]
