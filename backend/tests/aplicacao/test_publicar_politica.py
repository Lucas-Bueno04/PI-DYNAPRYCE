"""Política como dado, publicação com aprovar + TOTP, imutabilidade no banco."""

from typing import Any
from uuid import uuid4

import pytest

from dynaprice.aplicacao.casos_de_uso.politicas import CriarRascunhoDePolitica, PublicarPolitica
from dynaprice.aplicacao.erros import AcessoNegado, Conflito
from dynaprice.dominio.modelos import ValorInvalido
from dynaprice.dominio.modelos.autenticacao import Papel, Principal
from tests.aplicacao.preco_apoio import CenarioDePreco
from tests.aplicacao.preco_apoio import preco as preco
from tests.dominio.modelos.documentos import documento_tabela_7


def _publicar(preco: CenarioDePreco) -> PublicarPolitica:
    return PublicarPolitica(preco.fabrica, preco.relogio)


def _rascunho(preco: CenarioDePreco, documento: dict[str, Any] | None = None) -> int:
    return CriarRascunhoDePolitica(preco.fabrica).executar(
        preco.aprovador, documento or documento_tabela_7()
    )


def test_rascunho_valida_o_documento(preco: CenarioDePreco) -> None:
    documento = documento_tabela_7()
    del documento["kappa_maximo"]
    with pytest.raises(ValorInvalido):
        _rascunho(preco, documento)


@pytest.mark.parametrize(
    "principal",
    [
        Principal(uuid4(), uuid4(), frozenset({Papel.APROVAR}), mfa_verificado=False),
        Principal(uuid4(), uuid4(), frozenset({Papel.ANALISAR}), mfa_verificado=True),
    ],
)
def test_publicar_exige_aprovar_com_totp(preco: CenarioDePreco, principal: Principal) -> None:
    with pytest.raises(AcessoNegado):
        _publicar(preco).executar(principal, 1)


def test_publicada_nao_republica(preco: CenarioDePreco) -> None:
    versao = _rascunho(preco)
    _publicar(preco).executar(preco.aprovador, versao)
    with pytest.raises(Conflito):
        _publicar(preco).executar(preco.aprovador, versao)
