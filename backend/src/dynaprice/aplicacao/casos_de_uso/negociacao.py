from collections import Counter, defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from decimal import Decimal

from dynaprice.aplicacao.autorizacao import Acao, autorizar
from dynaprice.aplicacao.portas import FabricaDeUnidades
from dynaprice.dominio.modelos.autenticacao import Principal
from dynaprice.dominio.modelos.movimentacao import MovimentacaoDePreco
from dynaprice.dominio.modelos.recomendacao import EstadoRecomendacao, Recomendacao

MOTIVOS_DE_RECUSA = 5
MOVIMENTACOES_RECENTES = 30
_ZERO = Decimal(0)
_E = EstadoRecomendacao
EM_ABERTO = frozenset({_E.PENDENTE, _E.APROVADA, _E.FALHA_EXPORTACAO})
ACEITAS = frozenset({_E.APROVADA, _E.EXPORTADA, _E.FALHA_EXPORTACAO})


@dataclass(frozen=True, slots=True)
class Etapa:
    estado: str
    contratos: int
    ganho_mensal: Decimal


@dataclass(frozen=True, slots=True)
class MesDeEfeito:
    efeito: str
    contratos: int
    ganho_mensal: Decimal


@dataclass(frozen=True, slots=True)
class MotivoDeRecusa:
    motivo: str
    vezes: int


@dataclass(frozen=True, slots=True)
class PainelDeNegociacao:
    etapas: tuple[Etapa, ...]
    taxa_de_aceite: Decimal | None
    calendario: tuple[MesDeEfeito, ...]
    motivos_de_recusa: tuple[MotivoDeRecusa, ...]
    fila: tuple[Recomendacao, ...]
    clientes: Mapping[str, str]
    movimentacoes: tuple[MovimentacaoDePreco, ...]


class ConsultarPainelDeNegociacao:
    def __init__(self, fabrica: FabricaDeUnidades) -> None:
        self._fabrica = fabrica

    def executar(self, principal: Principal) -> PainelDeNegociacao:
        autorizar(principal, Acao.VER_CARTEIRA)
        with self._fabrica.para_tenant(principal.tenant_id) as uow:
            recomendacoes = tuple(uow.recomendacoes.listar())
            clientes = {v.contrato_id: v.empresa_id for v in uow.vinculos.listar() if v.principal}
            movimentacoes = tuple(uow.movimentacoes.recentes(MOVIMENTACOES_RECENTES))
        em_aberto = [r for r in recomendacoes if r.estado in EM_ABERTO]
        return PainelDeNegociacao(
            etapas=tuple(_etapa(estado, recomendacoes) for estado in _E),
            taxa_de_aceite=_taxa_de_aceite(recomendacoes),
            calendario=_calendario(em_aberto),
            motivos_de_recusa=_motivos(recomendacoes),
            fila=tuple(sorted(em_aberto, key=lambda r: (r.efeito, -ganho_mensal(r)))),
            clientes=clientes,
            movimentacoes=movimentacoes,
        )


def ganho_mensal(recomendacao: Recomendacao) -> Decimal:
    return recomendacao.preco_proposto.valor - recomendacao.preco_vigente.valor


def _soma(recomendacoes: Iterable[Recomendacao]) -> Decimal:
    return sum((ganho_mensal(r) for r in recomendacoes), _ZERO)


def _etapa(estado: EstadoRecomendacao, recomendacoes: Sequence[Recomendacao]) -> Etapa:
    da_etapa = [r for r in recomendacoes if r.estado is estado]
    return Etapa(estado.value, len(da_etapa), _soma(da_etapa))


def _taxa_de_aceite(recomendacoes: Sequence[Recomendacao]) -> Decimal | None:
    """Só o que alguém decidiu: a expirada não foi aceita nem recusada."""
    aceitas = sum(r.estado in ACEITAS for r in recomendacoes)
    decididas = aceitas + sum(r.estado is _E.REJEITADA for r in recomendacoes)
    if decididas == 0:
        return None
    return Decimal(aceitas) / Decimal(decididas)


def _calendario(em_aberto: Sequence[Recomendacao]) -> tuple[MesDeEfeito, ...]:
    por_mes: dict[str, list[Recomendacao]] = defaultdict(list)
    for recomendacao in em_aberto:
        por_mes[str(recomendacao.efeito)].append(recomendacao)
    return tuple(
        MesDeEfeito(efeito, len(itens), _soma(itens)) for efeito, itens in sorted(por_mes.items())
    )


def _motivos(recomendacoes: Sequence[Recomendacao]) -> tuple[MotivoDeRecusa, ...]:
    contagem = Counter(
        r.motivo.strip() or "Sem motivo informado"
        for r in recomendacoes
        if r.estado is _E.REJEITADA
    )
    return tuple(MotivoDeRecusa(m, n) for m, n in contagem.most_common(MOTIVOS_DE_RECUSA))
