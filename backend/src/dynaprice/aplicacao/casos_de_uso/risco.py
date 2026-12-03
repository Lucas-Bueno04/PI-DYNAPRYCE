"""Provisórios ficam fora do risco de preço: a revisão integral em ℓ = 2 os leva ao alvo
nos dois sentidos.
"""

from collections import defaultdict
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from decimal import Decimal

from dynaprice.aplicacao.autorizacao import Acao, autorizar
from dynaprice.aplicacao.casos_de_uso.carteira import LinhaDeCliente, linhas_da_carteira
from dynaprice.aplicacao.portas import FabricaDeUnidades, UnidadeDeTrabalho
from dynaprice.dominio.modelos import Competencia, Dinheiro
from dynaprice.dominio.modelos.autenticacao import Principal
from dynaprice.dominio.precificacao import GatilhoDeRevisao, avaliar_risco_de_perda

JANELA_DA_INFLACAO_MESES = 12
_ZERO = Decimal(0)
_FAIXAS_DE_EXCESSO: tuple[tuple[str, Decimal | None], ...] = (
    ("Até 30% acima", Decimal("0.3")),
    ("30% a 50% acima", Decimal("0.5")),
    ("50% a 100% acima", Decimal(1)),
    ("Mais de 100% acima", None),
)


@dataclass(frozen=True, slots=True)
class ContratoEmRisco:
    contrato_id: str
    regime: str | None
    preco_vigente: Decimal
    preco_alvo: Decimal
    excesso: Decimal
    excesso_anual: Decimal
    anos_ate_o_alvo: int | None


@dataclass(frozen=True, slots=True)
class Agrupamento:
    rotulo: str
    contratos: int
    receita: Decimal


@dataclass(frozen=True, slots=True)
class PainelDeChurn:
    receita_mensal: Decimal
    receita_em_risco: Decimal
    excesso_anual: Decimal
    contratos: tuple[ContratoEmRisco, ...]
    faixas: tuple[Agrupamento, ...]
    por_regime: tuple[Agrupamento, ...]
    cobranca_interrompida: tuple[str, ...]


class ConsultarPainelDeChurn:
    def __init__(self, fabrica: FabricaDeUnidades) -> None:
        self._fabrica = fabrica

    def executar(self, principal: Principal, competencia: Competencia) -> PainelDeChurn:
        autorizar(principal, Acao.VER_CARTEIRA)
        with self._fabrica.para_tenant(principal.tenant_id) as uow:
            linhas = linhas_da_carteira(uow, competencia)
            em_risco = _em_risco(uow, linhas, competencia)
            interrompida = _cobranca_interrompida(uow, linhas, competencia)
        return PainelDeChurn(
            receita_mensal=sum((linha.preco_vigente for linha in linhas), _ZERO),
            receita_em_risco=sum((c.preco_vigente for c in em_risco), _ZERO),
            excesso_anual=sum((c.excesso_anual for c in em_risco), _ZERO),
            contratos=em_risco,
            faixas=_faixas(em_risco),
            por_regime=_agrupar(em_risco, lambda c: c.regime or "N/D"),
            cobranca_interrompida=interrompida,
        )


def _em_risco(
    uow: UnidadeDeTrabalho, linhas: Sequence[LinhaDeCliente], competencia: Competencia
) -> tuple[ContratoEmRisco, ...]:
    politica = uow.politicas.publicada()
    if politica is None:
        return ()
    gatilho = GatilhoDeRevisao(politica.gatilho_delta)
    inflacao = uow.fatos.inflacao_acumulada(
        competencia.somar(1 - JANELA_DA_INFLACAO_MESES), competencia
    )
    itens = (
        _avaliar(linha, linha.preco_alvo, gatilho, inflacao)
        for linha in linhas
        if linha.preco_alvo is not None and not linha.provisorio
    )
    return tuple(
        sorted((i for i in itens if i is not None), key=lambda i: i.excesso_anual, reverse=True)
    )


def _avaliar(
    linha: LinhaDeCliente, alvo: Decimal, gatilho: GatilhoDeRevisao, inflacao: Decimal | None
) -> ContratoEmRisco | None:
    risco = avaliar_risco_de_perda(Dinheiro(linha.preco_vigente), Dinheiro(alvo), gatilho, inflacao)
    if risco is None:
        return None
    return ContratoEmRisco(
        linha.contrato_id,
        linha.regime,
        linha.preco_vigente,
        alvo,
        risco.excesso,
        risco.excesso_anual,
        risco.anos_ate_o_alvo,
    )


def _faixa(excesso: Decimal) -> str:
    return next(
        rotulo for rotulo, limite in _FAIXAS_DE_EXCESSO if limite is None or excesso < limite
    )


def _faixas(contratos: Sequence[ContratoEmRisco]) -> tuple[Agrupamento, ...]:
    presentes = {g.rotulo: g for g in _agrupar(contratos, lambda c: _faixa(c.excesso))}
    return tuple(
        presentes.get(rotulo, Agrupamento(rotulo, 0, _ZERO)) for rotulo, _ in _FAIXAS_DE_EXCESSO
    )


def _agrupar(
    contratos: Iterable[ContratoEmRisco], chave: Callable[[ContratoEmRisco], str]
) -> tuple[Agrupamento, ...]:
    grupos: dict[str, list[Decimal]] = defaultdict(list)
    for contrato in contratos:
        grupos[chave(contrato)].append(contrato.preco_vigente)
    return tuple(
        Agrupamento(rotulo, len(valores), sum(valores, _ZERO))
        for rotulo, valores in sorted(grupos.items())
    )


def _cobranca_interrompida(
    uow: UnidadeDeTrabalho, linhas: Sequence[LinhaDeCliente], competencia: Competencia
) -> tuple[str, ...]:
    """Só com o mês já faturado: antes da importação, todo contrato pareceria interrompido."""
    if all(linha.cobrado is None for linha in linhas):
        return ()
    anterior = {h.contrato_id for h in uow.fatos.honorarios_da_competencia(competencia.somar(-1))}
    return tuple(
        linha.contrato_id
        for linha in linhas
        if linha.cobrado is None and linha.contrato_id in anterior
    )
