from collections.abc import Mapping
from dataclasses import dataclass
from decimal import Decimal

from dynaprice.aplicacao.autorizacao import Acao, autorizar
from dynaprice.aplicacao.casos_de_uso.carteira import LinhaDeCliente, linhas_da_carteira
from dynaprice.aplicacao.erros import NaoEncontrado
from dynaprice.aplicacao.portas import FabricaDeUnidades, PrecoAlvoRegistrado, UnidadeDeTrabalho
from dynaprice.dominio.modelos import Competencia
from dynaprice.dominio.modelos.autenticacao import Principal
from dynaprice.dominio.modelos.movimentacao import MovimentacaoDePreco
from dynaprice.dominio.modelos.recomendacao import Recomendacao

MESES_DO_HISTORICO = 12


@dataclass(frozen=True, slots=True)
class EmpresaDoContrato:
    id: str
    regime: str
    principal: bool
    desde: str


@dataclass(frozen=True, slots=True)
class PontoDoHistorico:
    competencia: str
    preco_alvo: Decimal | None
    cobrado: Decimal | None


@dataclass(frozen=True, slots=True)
class FichaDoCliente:
    cliente: LinhaDeCliente
    empresas: tuple[EmpresaDoContrato, ...]
    horas_por_departamento: Mapping[str, Decimal]
    meses: int | None
    historico: tuple[PontoDoHistorico, ...]
    recomendacoes: tuple[Recomendacao, ...]
    movimentacoes: tuple[MovimentacaoDePreco, ...]


class ConsultarFicha:
    def __init__(self, fabrica: FabricaDeUnidades) -> None:
        self._fabrica = fabrica

    def executar(
        self, principal: Principal, contrato_id: str, competencia: Competencia
    ) -> FichaDoCliente:
        autorizar(principal, Acao.VER_CARTEIRA)
        with self._fabrica.para_tenant(principal.tenant_id) as uow:
            cliente = next(
                (c for c in linhas_da_carteira(uow, competencia) if c.contrato_id == contrato_id),
                None,
            )
            if cliente is None:
                raise NaoEncontrado("contrato")
            atual = _alvo(uow, contrato_id, competencia)
            return FichaDoCliente(
                movimentacoes=tuple(uow.movimentacoes.do_contrato(contrato_id)),
                cliente=cliente,
                empresas=_empresas(uow, contrato_id, competencia),
                horas_por_departamento=_horas(atual),
                meses=None if atual is None else int(atual.entradas["meses"]),
                historico=_historico(uow, contrato_id, competencia),
                recomendacoes=tuple(
                    sorted(
                        (r for r in uow.recomendacoes.listar() if r.contrato_id == contrato_id),
                        key=lambda r: r.competencia,
                        reverse=True,
                    )
                ),
            )


def _alvo(
    uow: UnidadeDeTrabalho, contrato_id: str, competencia: Competencia
) -> PrecoAlvoRegistrado | None:
    return next(
        (a for a in uow.precos_alvo.da_competencia(competencia) if a.contrato_id == contrato_id),
        None,
    )


def _horas(alvo: PrecoAlvoRegistrado | None) -> dict[str, Decimal]:
    if alvo is None:
        return {}
    return {d: Decimal(h) for d, h in alvo.entradas.get("horas_por_departamento", {}).items()}


def _empresas(
    uow: UnidadeDeTrabalho, contrato_id: str, competencia: Competencia
) -> tuple[EmpresaDoContrato, ...]:
    regimes = {e.id: e.regime.value for e in uow.empresas.listar()}
    return tuple(
        EmpresaDoContrato(v.empresa_id, regimes.get(v.empresa_id, "N/D"), v.principal, str(v.desde))
        for v in sorted(uow.vinculos.listar(), key=lambda v: (not v.principal, v.empresa_id))
        if v.contrato_id == contrato_id and v.vigente_em(competencia)
    )


def _historico(
    uow: UnidadeDeTrabalho, contrato_id: str, competencia: Competencia
) -> tuple[PontoDoHistorico, ...]:
    meses = (competencia.somar(-i) for i in reversed(range(MESES_DO_HISTORICO)))
    return tuple(_ponto(uow, contrato_id, mes) for mes in meses)


def _ponto(uow: UnidadeDeTrabalho, contrato_id: str, mes: Competencia) -> PontoDoHistorico:
    alvo = _alvo(uow, contrato_id, mes)
    cobrado = next(
        (
            h.valor.valor
            for h in uow.fatos.honorarios_da_competencia(mes)
            if h.contrato_id == contrato_id
        ),
        None,
    )
    return PontoDoHistorico(str(mes), None if alvo is None else alvo.preco_alvo, cobrado)
