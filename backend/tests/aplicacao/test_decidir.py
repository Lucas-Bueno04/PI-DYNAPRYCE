from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from uuid import UUID, uuid4

import pytest

from dynaprice.aplicacao.casos_de_uso.decidir import (
    AjustarKappa,
    Aprovar,
    DecidirRecomendacao,
    Rejeitar,
)
from dynaprice.aplicacao.casos_de_uso.recalibrar import Recalibrar
from dynaprice.aplicacao.erros import AcessoNegado, Conflito, NaoEncontrado
from dynaprice.dominio.modelos import ValorInvalido
from dynaprice.dominio.modelos.autenticacao import Papel, Principal
from tests.aplicacao.preco_apoio import REFERENCIA, CenarioDePreco
from tests.aplicacao.preco_apoio import preco as preco


def _pendente(preco: CenarioDePreco) -> UUID:
    preco.publicar_politica()
    preco.contrato_tabela_7()
    Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, REFERENCIA)
    (linha,) = preco.consulta("SELECT id FROM core.recomendacao WHERE tenant_id=%s", preco.tenant)
    identificador: UUID = linha[0]
    return identificador


def _decidir(preco: CenarioDePreco) -> DecidirRecomendacao:
    return DecidirRecomendacao(preco.fabrica, preco.relogio)


def _estado(preco: CenarioDePreco) -> tuple[object, ...]:
    (linha,) = preco.consulta(
        "SELECT estado, preco_proposto, kappa, motivo, versao FROM core.recomendacao "
        "WHERE tenant_id=%s",
        preco.tenant,
    )
    return linha


def test_rejeitar_exige_motivo(preco: CenarioDePreco) -> None:
    rec = _pendente(preco)
    with pytest.raises(ValorInvalido):
        _decidir(preco).executar(preco.aprovador, rec, 1, Rejeitar("  "))
    _decidir(preco).executar(preco.aprovador, rec, 1, Rejeitar("cliente em renegociação"))
    assert _estado(preco)[0] == "rejeitada"


def test_kappa_acima_do_maximo_e_recusado(preco: CenarioDePreco) -> None:
    rec = _pendente(preco)
    with pytest.raises(ValorInvalido):
        _decidir(preco).executar(preco.aprovador, rec, 1, AjustarKappa(Decimal("1.21"), "texto"))


def test_kappa_acima_de_cinco_por_cento_exige_justificativa(preco: CenarioDePreco) -> None:
    rec = _pendente(preco)
    with pytest.raises(ValorInvalido):
        _decidir(preco).executar(preco.aprovador, rec, 1, AjustarKappa(Decimal("1.06"), " "))
    _decidir(preco).executar(preco.aprovador, rec, 1, AjustarKappa(Decimal("1.06"), "complexo"))
    assert _estado(preco)[0] == "aprovada"


def test_dois_gestores_um_vence(preco: CenarioDePreco) -> None:
    rec = _pendente(preco)

    def decidir(_: int) -> str:
        try:
            _decidir(preco).executar(preco.aprovador, rec, 1, Aprovar())
        except Conflito:
            return "conflito"
        return "ok"

    with ThreadPoolExecutor(4) as executor:
        resultados = sorted(executor.map(decidir, range(4)))
    assert resultados == ["conflito", "conflito", "conflito", "ok"]
    assert _estado(preco)[4] == 2


def test_aprovar_exige_totp_na_sessao(preco: CenarioDePreco) -> None:
    rec = _pendente(preco)
    sem_mfa = Principal(preco.aprovador.usuario_id, preco.tenant, frozenset({Papel.APROVAR}), False)
    with pytest.raises(AcessoNegado):
        _decidir(preco).executar(sem_mfa, rec, 1, Aprovar())


def test_recomendacao_de_outro_inquilino_nao_existe(preco: CenarioDePreco) -> None:
    rec = _pendente(preco)
    outro = Principal(uuid4(), uuid4(), frozenset({Papel.APROVAR}), True)
    with pytest.raises(NaoEncontrado):
        _decidir(preco).executar(outro, rec, 1, Aprovar())


def test_detalhe_sem_preco_alvo_ou_politica_e_nao_encontrado(preco: CenarioDePreco) -> None:
    from dynaprice.aplicacao.casos_de_uso.consultas import _decomposicao

    rec = _pendente(preco)
    with preco.fabrica.para_tenant(preco.tenant) as uow:
        recomendacao = uow.recomendacoes.obter(rec)
        assert recomendacao is not None
        uow.precos_alvo.obter = lambda _id: None  # type: ignore[assignment]
        with pytest.raises(NaoEncontrado):
            _decomposicao(uow, recomendacao)
