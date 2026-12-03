from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import psycopg
from psycopg_pool import ConnectionPool

from dynaprice.adaptadores.saida.postgres import FabricaDeUnidadesPostgres
from dynaprice.aplicacao.casos_de_uso.retencao import AplicarRetencao
from dynaprice.aplicacao.portas import JobReservado
from tests.conftest import Banco
from tests.fakes import RelogioFixo

AGORA = datetime(2027, 2, 10, 12, tzinfo=UTC)


def _dias(n: int) -> datetime:
    return AGORA - timedelta(days=n)


def _extracao(
    s: psycopg.Connection[tuple[object, ...]],
    tenant: UUID,
    versao: int,
    antiga: bool,
    substituida: bool,
) -> UUID:
    identificador = uuid4()
    s.execute(
        """INSERT INTO raw.extracao (tenant_id, id, fonte, competencia, versao, origem,
               hash_conteudo, conteudo, substituida, extraido_em)
           VALUES (%s, %s, 'f', '2024-01-01', %s, 'conector', %s, '{}', %s, %s)""",
        (
            tenant,
            identificador,
            versao,
            str(identificador),
            substituida,
            _dias(800 if antiga else 10),
        ),
    )
    return identificador


def _aplicar(pool: ConnectionPool, tenant: UUID) -> dict[str, int]:
    fabrica = FabricaDeUnidadesPostgres(pool, RelogioFixo(AGORA))
    job = JobReservado(uuid4(), tenant, "retencao", {}, 1)
    return AplicarRetencao(fabrica, RelogioFixo(AGORA)).executar(job)


def test_raw_substituido_ha_mais_de_24_meses_sai_e_o_vigente_fica(
    banco: Banco, pool: ConnectionPool, novo_tenant: UUID
) -> None:
    with psycopg.connect(banco.superusuario, autocommit=True) as s:
        velha = _extracao(s, novo_tenant, 1, antiga=True, substituida=True)
        s.execute(
            "INSERT INTO raw.quarentena (tenant_id, extracao_id, linha, motivo) "
            "VALUES (%s, %s, '{}', 'm')",
            (novo_tenant, velha),
        )
        recente = _extracao(s, novo_tenant, 2, antiga=False, substituida=True)
        vigente_antiga = _extracao(s, novo_tenant, 3, antiga=True, substituida=False)
    resultado = _aplicar(pool, novo_tenant)
    assert resultado["raw"] == 1
    with psycopg.connect(banco.superusuario) as s:
        linhas = s.execute(
            "SELECT id FROM raw.extracao WHERE tenant_id=%s", (novo_tenant,)
        ).fetchall()
    assert {linha[0] for linha in linhas} == {recente, vigente_antiga}
