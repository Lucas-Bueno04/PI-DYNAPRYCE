from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import cast
from uuid import UUID, uuid4

import psycopg
import pyotp
import pytest
from psycopg_pool import ConnectionPool

from dynaprice.adaptadores.saida.postgres import FabricaDeUnidadesPostgres
from dynaprice.adaptadores.saida.seguranca import (
    CifradorAesGcm,
    EmissorJwtEs256,
    HashDeSenhaArgon2,
    VerificadorTotpPyotp,
)
from dynaprice.aplicacao.casos_de_uso.autenticacao import (
    CadastrarMfa,
    ConcluirMfa,
    DependenciasDeAutenticacao,
    Entrar,
    ParDeTokens,
    RenovarSessao,
    Sair,
    TrocarInquilino,
)
from dynaprice.aplicacao.casos_de_uso.autenticacao.base import contexto_totp
from dynaprice.aplicacao.erros import (
    AcessoNegado,
    MuitasTentativas,
    NaoAutenticado,
    RenovacaoConcorrente,
)
from dynaprice.aplicacao.portas import HashDeSenha
from dynaprice.dominio.modelos.autenticacao import (
    Papel,
    Principal,
    Usuario,
)
from tests.api.conftest import chaves_de_teste
from tests.conftest import Banco
from tests.fakes import RelogioFixo

SENHA = "senha-bem-longa-123"
IP = "203.0.113.7"


@dataclass
class Cenario:
    deps: DependenciasDeAutenticacao
    relogio: RelogioFixo
    fabrica: FabricaDeUnidadesPostgres
    tenant: UUID
    banco: Banco

    def criar_usuario(
        self, papeis: frozenset[Papel] = frozenset({Papel.ANALISAR}), *, mfa: bool = False
    ) -> tuple[Usuario, str]:
        usuario = Usuario(uuid4(), f"{uuid4()}@teste.com", self.deps.hash_de_senha.gerar(SENHA))
        segredo = ""
        if mfa:
            segredo = pyotp.random_base32()
            usuario = replace(
                usuario,
                mfa_ativo=True,
                totp_cifrado=self.deps.cifrador.cifrar(segredo.encode(), contexto_totp(usuario.id)),
            )
        with self.fabrica.sem_tenant() as uow:
            uow.usuarios.criar(usuario)
            uow.usuarios.definir_papeis(usuario.id, self.tenant, papeis)
        return usuario, segredo

    def excluir_usuario(self, usuario_id: UUID) -> None:
        with psycopg.connect(self.banco.superusuario, autocommit=True) as s:
            s.execute("DELETE FROM auth.usuario WHERE id = %s", (usuario_id,))

    def novo_inquilino(self) -> UUID:
        with psycopg.connect(self.banco.superusuario, autocommit=True) as s:
            linha = s.execute("INSERT INTO core.tenant (nome) VALUES ('B') RETURNING id").fetchone()
        assert linha is not None
        tenant: UUID = linha[0]
        return tenant

    def codigo(self, segredo: str) -> str:
        return pyotp.TOTP(segredo).at(self.relogio.agora())

    def entrar(self, usuario: Usuario, ip: str = IP) -> ParDeTokens:
        tokens = Entrar(self.deps).executar(usuario.email, SENHA, ip).tokens
        assert tokens is not None
        return tokens

    def consulta(self, sql: str, *args: object) -> list[tuple[object, ...]]:
        with psycopg.connect(self.banco.superusuario) as s:
            return s.execute(sql.encode(), args).fetchall()


@pytest.fixture
def cenario(pool: ConnectionPool, novo_tenant: UUID, banco: Banco) -> Cenario:
    relogio = RelogioFixo()
    fabrica = FabricaDeUnidadesPostgres(pool, relogio)
    deps = DependenciasDeAutenticacao(
        fabrica=fabrica,
        relogio=relogio,
        hash_de_senha=HashDeSenhaArgon2(tempo=1, memoria_kib=1024, paralelismo=1),
        totp=VerificadorTotpPyotp(),
        emissor=EmissorJwtEs256(chaves_de_teste(), relogio, "dynaprice", "dynaprice-api"),
        cifrador=CifradorAesGcm({"k1": bytes(range(32))}),
        pseudonimo_ip=lambda ip: ip.encode(),
    )
    return Cenario(deps, relogio, fabrica, novo_tenant, banco)


def _ip_unico() -> str:
    return f"ip-{uuid4()}"


def test_analista_entra_sem_mfa(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario()
    principal = cenario.deps.emissor.verificar(cenario.entrar(usuario, _ip_unico()).acesso)
    assert principal.usuario_id == usuario.id
    assert principal.tenant_id == cenario.tenant
    assert principal.papeis == {Papel.ANALISAR}
    assert principal.mfa_verificado is False


def test_bloqueio_progressivo_por_conta(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario()
    for _ in range(5):
        with pytest.raises(NaoAutenticado):
            Entrar(cenario.deps).executar(usuario.email, "errada", _ip_unico())
    # A senha certa não entra durante o bloqueio de 30 s.
    with pytest.raises(MuitasTentativas) as erro:
        Entrar(cenario.deps).executar(usuario.email, SENHA, _ip_unico())
    assert 0 < erro.value.espera_s <= 31
    cenario.relogio.avancar(31)
    with pytest.raises(NaoAutenticado):
        Entrar(cenario.deps).executar(usuario.email, "errada", _ip_unico())
    # A sexta falha dobra a espera.
    with pytest.raises(MuitasTentativas) as erro:
        Entrar(cenario.deps).executar(usuario.email, SENHA, _ip_unico())
    assert 30 < erro.value.espera_s <= 61


def test_bloqueio_por_ip_entre_contas(cenario: Cenario) -> None:
    ip = _ip_unico()
    for _ in range(cenario.deps.parametros.falhas_antes_do_bloqueio_ip):
        with pytest.raises(NaoAutenticado):
            Entrar(cenario.deps).executar(f"{uuid4()}@teste.com", "errada", ip)
    usuario, _ = cenario.criar_usuario()
    with pytest.raises(MuitasTentativas):
        Entrar(cenario.deps).executar(usuario.email, SENHA, ip)


def test_mfa_ativo_exige_codigo(cenario: Cenario) -> None:
    usuario, segredo = cenario.criar_usuario(frozenset({Papel.APROVAR}), mfa=True)
    resultado = Entrar(cenario.deps).executar(usuario.email, SENHA, _ip_unico())
    assert resultado.tokens is None
    assert resultado.desafio is not None
    tokens = ConcluirMfa(cenario.deps).executar(
        resultado.desafio, cenario.codigo(segredo), _ip_unico()
    )
    assert cenario.deps.emissor.verificar(tokens.acesso).mfa_verificado is True


def test_codigo_errado_conta_para_o_bloqueio(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario(frozenset({Papel.APROVAR}), mfa=True)
    desafio = Entrar(cenario.deps).executar(usuario.email, SENHA, _ip_unico()).desafio
    assert desafio is not None
    for _ in range(5):
        with pytest.raises(NaoAutenticado):
            ConcluirMfa(cenario.deps).executar(desafio, "000000", _ip_unico())
    with pytest.raises(MuitasTentativas):
        ConcluirMfa(cenario.deps).executar(desafio, "000000", _ip_unico())


def test_desafio_nao_troca_mfa_ativo(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario(frozenset({Papel.APROVAR}), mfa=True)
    desafio = Entrar(cenario.deps).executar(usuario.email, SENHA, _ip_unico()).desafio
    assert desafio is not None
    with pytest.raises(AcessoNegado):
        CadastrarMfa(cenario.deps).executar(desafio)


class TestSimulacaoReusoDeRefresh:
    def test_cinco_passos(self, cenario: Cenario) -> None:
        usuario, _ = cenario.criar_usuario()
        r1 = cenario.entrar(usuario, _ip_unico()).refresh
        r2 = RenovarSessao(cenario.deps).executar(r1).refresh
        assert r2 != r1
        cenario.relogio.avancar(5)
        with pytest.raises(RenovacaoConcorrente):
            RenovarSessao(cenario.deps).executar(r1)
        assert cenario.consulta(
            "SELECT revogada_em FROM auth.sessao_familia WHERE usuario_id = %s", usuario.id
        ) == [(None,)]
        cenario.relogio.avancar(6)
        with pytest.raises(NaoAutenticado):
            RenovarSessao(cenario.deps).executar(r1)
        linhas = cenario.consulta(
            "SELECT motivo_revogacao FROM auth.sessao_familia WHERE usuario_id = %s", usuario.id
        )
        assert linhas == [("reuso",)]
        auditoria = cenario.consulta(
            "SELECT tipo FROM audit.evento WHERE usuario_id = %s", usuario.id
        )
        assert auditoria == [("refresh_reusado",)]
        with pytest.raises(NaoAutenticado):
            RenovarSessao(cenario.deps).executar(r2)


def test_refresh_expira_com_doze_horas_de_inatividade(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario()
    r1 = cenario.entrar(usuario, _ip_unico()).refresh
    cenario.relogio.avancar(12 * 3600 + 1)
    with pytest.raises(NaoAutenticado):
        RenovarSessao(cenario.deps).executar(r1)


def test_troca_de_inquilino_so_onde_tem_papel(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario()
    tokens = cenario.entrar(usuario, _ip_unico())
    principal = cenario.deps.emissor.verificar(tokens.acesso)
    with pytest.raises(AcessoNegado):
        TrocarInquilino(cenario.deps).executar(principal, tokens.refresh, uuid4())


def test_troca_de_inquilino_emite_token_do_novo(cenario: Cenario, banco: Banco) -> None:
    usuario, _ = cenario.criar_usuario()
    with psycopg.connect(banco.superusuario, autocommit=True) as s:
        linha = s.execute("INSERT INTO core.tenant (nome) VALUES ('B') RETURNING id").fetchone()
    assert linha is not None
    outro: UUID = linha[0]
    with cenario.fabrica.sem_tenant() as uow:
        uow.usuarios.definir_papeis(usuario.id, outro, frozenset({Papel.ANALISAR}))
    tokens = cenario.entrar(usuario, _ip_unico())
    principal = cenario.deps.emissor.verificar(tokens.acesso)
    novos = TrocarInquilino(cenario.deps).executar(principal, tokens.refresh, outro)
    assert cenario.deps.emissor.verificar(novos.acesso).tenant_id == outro
    with pytest.raises(NaoAutenticado):
        RenovarSessao(cenario.deps).executar(tokens.refresh)


class _HashComEfeito:
    """Executa uma ação durante a verificação: reproduz corridas de forma determinística."""

    def __init__(self, base: object, efeito: Callable[[], None]) -> None:
        self._base = base
        self._efeito = efeito

    def __getattr__(self, nome: str) -> object:
        return getattr(self._base, nome)

    def verificar(self, guardado: str, senha: str) -> bool:
        resultado = bool(self._base.verificar(guardado, senha))  # type: ignore[attr-defined]
        efeito, self._efeito = self._efeito, lambda: None
        efeito()
        return resultado


def _com_efeito(cenario: Cenario, efeito: Callable[[], None]) -> HashDeSenha:
    return cast(HashDeSenha, _HashComEfeito(cenario.deps.hash_de_senha, efeito))


def _principal(cenario: Cenario, tokens: ParDeTokens) -> Principal:
    return cenario.deps.emissor.verificar(tokens.acesso)


def test_troca_com_familia_revogada_e_recusada(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario()
    tokens = cenario.entrar(usuario, _ip_unico())
    Sair(cenario.deps).executar(tokens.refresh)
    with pytest.raises(NaoAutenticado):
        TrocarInquilino(cenario.deps).executar(
            _principal(cenario, tokens), tokens.refresh, cenario.tenant
        )


def test_troca_com_usuario_desativado_e_recusada(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario()
    tokens = cenario.entrar(usuario, _ip_unico())
    with cenario.fabrica.sem_tenant() as uow:
        uow.usuarios.desativar(usuario.id)
    with pytest.raises(NaoAutenticado):
        TrocarInquilino(cenario.deps).executar(
            _principal(cenario, tokens), tokens.refresh, cenario.tenant
        )


def test_login_em_andamento_nao_desfaz_desativacao(cenario: Cenario) -> None:
    usuario, _ = cenario.criar_usuario()

    def desativar() -> None:
        with cenario.fabrica.sem_tenant() as uow:
            uow.usuarios.desativar(usuario.id)

    deps = replace(cenario.deps, hash_de_senha=_com_efeito(cenario, desativar))
    with pytest.raises(NaoAutenticado):
        Entrar(deps).executar(usuario.email, SENHA, _ip_unico())
    assert cenario.consulta("SELECT ativo FROM auth.usuario WHERE id=%s", usuario.id) == [(False,)]
