from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from dynaprice.dominio.modelos.autenticacao import Papel, Principal


def _admin(cliente: TestClient, tenant: UUID) -> dict[str, str]:
    principal = Principal(uuid4(), tenant, frozenset({Papel.ADMINISTRAR}), True)
    emissor = cliente.app.state.servicos.auth.emissor  # type: ignore[attr-defined]
    return {"Authorization": f"Bearer {emissor.emitir(principal)}"}


def test_metricas_de_requisicao_usam_a_rota_e_nao_o_id(
    cliente: TestClient, novo_tenant: UUID
) -> None:
    cabecalho = _admin(cliente, novo_tenant)
    cliente.get("/api/v1/saude")
    cliente.get(f"/api/v1/usuarios/{uuid4()}/redefinicao", headers=cabecalho)
    corpo = cliente.get("/api/v1/metricas", headers=cabecalho).json()
    assert corpo["GET /api/v1/saude 200"]["quantidade"] >= 1
    assert corpo["GET /api/v1/saude 200"]["duracao_total_s"] >= 0
    assert not any(str(novo_tenant) in chave for chave in corpo)


def test_job_falho_aparece_nos_alertas(cliente: TestClient, novo_tenant: UUID) -> None:
    auth = cliente.app.state.servicos.auth  # type: ignore[attr-defined]
    with auth.fabrica.para_tenant(novo_tenant) as uow:
        uow.alertas.registrar("job_falhou", "abc")
    (alerta,) = cliente.get("/api/v1/alertas", headers=_admin(cliente, novo_tenant)).json()
    assert (alerta["tipo"], alerta["referencia"]) == ("job_falhou", "abc")
