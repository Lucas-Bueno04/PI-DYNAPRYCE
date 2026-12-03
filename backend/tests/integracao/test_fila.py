from collections.abc import Iterator
from datetime import timedelta
from uuid import UUID

import psycopg
import pytest
from psycopg_pool import ConnectionPool

from dynaprice.adaptadores.entrada.worker import LacoDoWorker
from dynaprice.adaptadores.saida.postgres import FabricaDeUnidadesPostgres, FilaPostgres
from dynaprice.aplicacao.portas import LeasePerdido
from dynaprice.dominio.modelos.fila import ParametrosDeFila
from tests.conftest import Banco
from tests.fakes import RelogioFixo

PARAMETROS = ParametrosDeFila(max_tentativas=3, variacao=0.0)


@pytest.fixture
def relogio() -> RelogioFixo:
    return RelogioFixo()


@pytest.fixture
def fila(pool: ConnectionPool, relogio: RelogioFixo) -> Iterator[FilaPostgres]:
    yield FilaPostgres(pool, relogio, PARAMETROS, dono="w1")


@pytest.fixture(autouse=True)
def fila_vazia(banco: Banco) -> None:
    """A fila distribui entre inquilinos: cada teste começa sem jobs dos anteriores."""
    with psycopg.connect(banco.superusuario, autocommit=True) as s:
        s.execute("DELETE FROM job.job")


def _enfileirar(
    fabrica: FabricaDeUnidadesPostgres, relogio: RelogioFixo, tenant: UUID, chave: str = "k"
) -> bool:
    with fabrica.para_tenant(tenant) as uow:
        return uow.fila.enfileirar("extrair", chave, {"a": 1}, relogio.agora())


def _linha(banco: Banco, tenant: UUID) -> tuple[str, int, str | None]:
    with psycopg.connect(banco.superusuario) as s:
        linha = s.execute(
            "SELECT estado, tentativas, lease_dono FROM job.job WHERE tenant_id = %s", (tenant,)
        ).fetchone()
    assert linha is not None
    return linha


def test_cada_job_roda_com_o_tenant_dele(
    fabrica: FabricaDeUnidadesPostgres,
    fila: FilaPostgres,
    relogio: RelogioFixo,
    novo_tenant: UUID,
    pool: ConnectionPool,
    banco: Banco,
) -> None:
    from dynaprice.dominio.modelos import Contrato, Dinheiro

    with psycopg.connect(banco.superusuario, autocommit=True) as s:
        linha = s.execute("INSERT INTO core.tenant (nome) VALUES ('B') RETURNING id").fetchone()
    assert linha is not None
    outro: UUID = linha[0]
    with fabrica.para_tenant(novo_tenant) as uow:
        uow.contratos.salvar(Contrato("C-A", Dinheiro.de(1)))
    with fabrica.para_tenant(outro) as uow:
        uow.contratos.salvar(Contrato("C-B", Dinheiro.de(1)))
    _enfileirar(fabrica, relogio, novo_tenant)
    _enfileirar(fabrica, relogio, outro)
    vistos: dict[UUID, list[str]] = {}

    def manipular(job_tenant: UUID) -> None:
        with fabrica.para_tenant(job_tenant) as uow:
            vistos[job_tenant] = [c.id for c in uow.contratos.listar()]

    laco = LacoDoWorker(fila, {"extrair": lambda job: manipular(job.tenant_id)}, relogio)
    assert laco.executar_um() is True
    assert laco.executar_um() is True
    assert vistos == {novo_tenant: ["C-A"], outro: ["C-B"]}


class TestSimulacaoWorkerQueMorre:
    def test_cinco_passos(
        self,
        fabrica: FabricaDeUnidadesPostgres,
        pool: ConnectionPool,
        relogio: RelogioFixo,
        novo_tenant: UUID,
        banco: Banco,
    ) -> None:
        w1 = FilaPostgres(pool, relogio, PARAMETROS, dono="w1")
        w2 = FilaPostgres(pool, relogio, PARAMETROS, dono="w2")
        _enfileirar(fabrica, relogio, novo_tenant)
        job_w1 = w1.reservar()
        assert job_w1 is not None
        assert _linha(banco, novo_tenant) == ("em_execucao", 1, "w1")
        relogio.avancar(200)
        w1.heartbeat(job_w1)
        assert w2.recuperar_orfaos() == 0
        relogio.avancar(timedelta(seconds=PARAMETROS.lease_s + 1).total_seconds())
        assert w2.recuperar_orfaos() == 1
        assert _linha(banco, novo_tenant) == ("pendente", 1, None)
        job_w2 = w2.reservar()
        assert job_w2 is not None
        w2.concluir(job_w2)
        assert _linha(banco, novo_tenant) == ("concluido", 2, "w2")
        with pytest.raises(LeasePerdido):
            w1.concluir(job_w1)
        assert _linha(banco, novo_tenant) == ("concluido", 2, "w2")
