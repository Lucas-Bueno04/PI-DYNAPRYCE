from dataclasses import dataclass
from uuid import uuid4

import pytest

from dynaprice.aplicacao.casos_de_uso.autenticacao import ResultadoDeEntrada
from dynaprice.aplicacao.casos_de_uso.autenticacao.federacao import (
    ConcluirFederacao,
    IniciarFederacao,
)
from dynaprice.aplicacao.erros import NaoAutenticado
from dynaprice.aplicacao.portas import TokenInvalido
from dynaprice.aplicacao.portas.oidc import IdentidadeFederada
from dynaprice.dominio.modelos.autenticacao import Papel, Usuario
from tests.aplicacao.test_autenticar import IP, Cenario
from tests.aplicacao.test_autenticar import cenario as cenario


@dataclass
class ProvedorFalso:
    email: str = ""
    verificado: bool = True
    recusa: bool = False
    chamadas: list[tuple[str, str, str]] = None  # type: ignore[assignment]

    def __post_init__(self) -> None:
        self.chamadas = []

    def url_de_autorizacao(self, state: str, nonce: str, desafio_pkce: str) -> str:
        return f"https://idp.teste/authorize?state={state}&nonce={nonce}&cc={desafio_pkce}"

    def identidade(self, codigo: str, verificador_pkce: str, nonce: str) -> IdentidadeFederada:
        self.chamadas.append((codigo, verificador_pkce, nonce))
        if self.recusa:
            raise TokenInvalido("recusado")
        return IdentidadeFederada("idp|1", self.email, self.verificado)


def _fluxo(
    cenario: Cenario, provedor: ProvedorFalso, state: str | None = None
) -> ResultadoDeEntrada:
    inicio = IniciarFederacao(cenario.deps, provedor).executar()
    estado = cenario.deps.emissor.verificar_estado_de_federacao(inicio.estado)
    return ConcluirFederacao(cenario.deps, provedor).executar(
        "codigo", state or estado.state, inicio.estado, IP
    )


def test_aprovador_sem_mfa_precisa_cadastrar(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario(frozenset({Papel.APROVAR}))
    resultado = _fluxo(cenario, ProvedorFalso(email=usuario.email))
    assert resultado.desafio and resultado.cadastro_mfa_requerido
    assert resultado.tokens is None


@pytest.mark.parametrize(
    "provedor",
    [
        ProvedorFalso(email="desconhecido@teste.com"),  # o IdP não cria conta
        ProvedorFalso(email="", verificado=True),
        ProvedorFalso(email="x@teste.com", verificado=False),
        ProvedorFalso(recusa=True),
    ],
)
def test_identidade_recusada(cenario: Cenario, provedor: ProvedorFalso) -> None:
    with pytest.raises(NaoAutenticado):
        _fluxo(cenario, provedor)


def test_estado_adulterado_ou_de_outro_tipo_e_recusado(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario()
    provedor = ProvedorFalso(email=usuario.email)
    acesso = cenario.entrar(usuario).acesso
    for estado in ("lixo", acesso):
        with pytest.raises(NaoAutenticado):
            ConcluirFederacao(cenario.deps, provedor).executar("c", "s", estado, IP)
    assert provedor.chamadas == []


def test_usuario_sem_inquilino_nao_abre_sessao(cenario: Cenario) -> None:
    sem_acesso = Usuario(
        uuid4(), f"{uuid4()}@teste.com", cenario.deps.hash_de_senha.gerar("x" * 12)
    )
    with cenario.fabrica.sem_tenant() as uow:
        uow.usuarios.criar(sem_acesso)
    resultado = _fluxo(cenario, ProvedorFalso(email=sem_acesso.email))
    assert resultado.tokens is None and resultado.desafio is None
