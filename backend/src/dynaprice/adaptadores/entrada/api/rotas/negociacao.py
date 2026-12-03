from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field

from dynaprice.adaptadores.entrada.api.seguranca import Dependencias, PrincipalAtual, exige
from dynaprice.aplicacao.autorizacao import Acao
from dynaprice.aplicacao.casos_de_uso.movimentacoes import NovoContrato
from dynaprice.aplicacao.casos_de_uso.negociacao import ganho_mensal
from dynaprice.dominio.modelos import Competencia, Regime
from dynaprice.dominio.modelos.movimentacao import MovimentacaoDePreco
from dynaprice.dominio.modelos.recomendacao import Recomendacao

roteador = APIRouter(tags=["negociacao"])

# Começa por letra: barra CNPJ, CPF e nome com espaços no lugar do código.
Codigo = Annotated[str, Field(pattern=r"^[A-Za-z][A-Za-z0-9_-]{0,39}$")]
Valor = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
Texto = Annotated[str, Field(min_length=1, max_length=2000)]


class _Entrada(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CorpoContrato(_Entrada):
    contrato_id: Codigo
    empresa_id: Codigo
    regime: Regime
    preco: Valor
    mes_reajuste: int | None = Field(default=None, ge=1, le=12)
    desde: str = Field(pattern=r"^\d{4}-\d{2}$")


class CorpoPreco(_Entrada):
    preco: Valor
    motivo: Texto


class CorpoTentativa(_Entrada):
    preco_proposto: Valor
    observacao: Texto


class RespostaMovimentacao(BaseModel):
    contrato_id: str
    tipo: str
    preco_anterior: str | None
    preco_novo: str
    variacao_pct: str | None
    observacao: str
    registrada_em: str


def percentual(fracao: Decimal) -> str:
    return str((fracao * 100).quantize(Decimal("0.1")))


def movimentacao(m: MovimentacaoDePreco) -> RespostaMovimentacao:
    return RespostaMovimentacao(
        contrato_id=m.contrato_id,
        tipo=m.tipo.value,
        preco_anterior=None if m.preco_anterior is None else str(m.preco_anterior),
        preco_novo=str(m.preco_novo),
        variacao_pct=None if m.variacao is None else percentual(m.variacao),
        observacao=m.observacao,
        registrada_em=m.registrada_em.isoformat(),
    )


@roteador.post("/contratos", status_code=204, **exige(Acao.GERIR_VINCULOS))
def cadastrar_contrato(corpo: CorpoContrato, deps: Dependencias, principal: PrincipalAtual) -> None:
    novo = NovoContrato(
        corpo.contrato_id,
        corpo.preco,
        corpo.mes_reajuste,
        corpo.empresa_id,
        corpo.regime,
        Competencia.de_texto(corpo.desde),
    )
    deps.casos.cadastrar_contrato.executar(principal, novo)


@roteador.post(
    "/contratos/{contrato_id}/preco", status_code=204, **exige(Acao.DECIDIR_RECOMENDACAO)
)
def alterar_preco(
    contrato_id: str, corpo: CorpoPreco, deps: Dependencias, principal: PrincipalAtual
) -> None:
    deps.casos.alterar_preco.executar(principal, contrato_id, corpo.preco, corpo.motivo)


@roteador.post(
    "/contratos/{contrato_id}/tentativas", status_code=204, **exige(Acao.REGISTRAR_NEGOCIACAO)
)
def registrar_tentativa(
    contrato_id: str, corpo: CorpoTentativa, deps: Dependencias, principal: PrincipalAtual
) -> None:
    deps.casos.registrar_tentativa.executar(
        principal, contrato_id, corpo.preco_proposto, corpo.observacao
    )


class RespostaEtapa(BaseModel):
    estado: str
    contratos: int
    ganho_mensal: str


class RespostaMesDeEfeito(BaseModel):
    efeito: str
    contratos: int
    ganho_mensal: str


class RespostaMotivo(BaseModel):
    motivo: str
    vezes: int


class RespostaItemDaFila(BaseModel):
    id: str
    contrato_id: str
    estado: str
    efeito: str
    preco_vigente: str
    preco_proposto: str
    aumento_pct: str | None
    ganho_mensal: str
    passos: int
    cliente: str | None


class RespostaPainelDeNegociacao(BaseModel):
    etapas: list[RespostaEtapa]
    taxa_de_aceite_pct: str | None
    calendario: list[RespostaMesDeEfeito]
    motivos_de_recusa: list[RespostaMotivo]
    fila: list[RespostaItemDaFila]
    movimentacoes: list[RespostaMovimentacao]


def _item_da_fila(r: Recomendacao, cliente: str | None) -> RespostaItemDaFila:
    vigente = r.preco_vigente.valor
    return RespostaItemDaFila(
        id=str(r.id),
        contrato_id=r.contrato_id,
        estado=r.estado.value,
        efeito=str(r.efeito),
        preco_vigente=str(vigente),
        preco_proposto=str(r.preco_proposto.valor),
        aumento_pct=percentual(ganho_mensal(r) / vigente) if vigente else None,
        ganho_mensal=str(ganho_mensal(r)),
        passos=len(r.trajetoria),
        cliente=cliente,
    )


@roteador.get("/paineis/negociacao", **exige(Acao.VER_CARTEIRA))
def painel_de_negociacao(
    deps: Dependencias, principal: PrincipalAtual
) -> RespostaPainelDeNegociacao:
    p = deps.casos.painel_de_negociacao.executar(principal)
    return RespostaPainelDeNegociacao(
        etapas=[
            RespostaEtapa(estado=e.estado, contratos=e.contratos, ganho_mensal=str(e.ganho_mensal))
            for e in p.etapas
        ],
        taxa_de_aceite_pct=None if p.taxa_de_aceite is None else percentual(p.taxa_de_aceite),
        calendario=[
            RespostaMesDeEfeito(
                efeito=m.efeito, contratos=m.contratos, ganho_mensal=str(m.ganho_mensal)
            )
            for m in p.calendario
        ],
        motivos_de_recusa=[
            RespostaMotivo(motivo=m.motivo, vezes=m.vezes) for m in p.motivos_de_recusa
        ],
        fila=[_item_da_fila(r, p.clientes.get(r.contrato_id)) for r in p.fila],
        movimentacoes=[movimentacao(m) for m in p.movimentacoes],
    )
