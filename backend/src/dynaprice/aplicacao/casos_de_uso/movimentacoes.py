from dataclasses import dataclass
from decimal import Decimal

from dynaprice.aplicacao.autorizacao import Acao, autorizar
from dynaprice.aplicacao.erros import Conflito, NaoEncontrado
from dynaprice.aplicacao.portas import FabricaDeUnidades, Relogio, UnidadeDeTrabalho
from dynaprice.dominio.modelos import Competencia, Contrato, Dinheiro, Empresa, Regime, Vinculo
from dynaprice.dominio.modelos.autenticacao import Principal
from dynaprice.dominio.modelos.movimentacao import MovimentacaoDePreco, TipoDeMovimentacao
from dynaprice.dominio.modelos.recomendacao import EstadoRecomendacao


@dataclass(frozen=True, slots=True)
class NovoContrato:
    contrato_id: str
    preco: Decimal
    mes_reajuste: int | None
    empresa_id: str
    regime: Regime
    desde: Competencia


def _contrato(uow: UnidadeDeTrabalho, contrato_id: str) -> Contrato:
    contrato = uow.contratos.obter(contrato_id)
    if contrato is None:
        raise NaoEncontrado("contrato")
    return contrato


def _registrar(uow: UnidadeDeTrabalho, movimentacao: MovimentacaoDePreco) -> None:
    uow.movimentacoes.registrar(movimentacao)
    uow.auditoria.registrar(
        f"preco_{movimentacao.tipo.value}",
        {
            "contrato": movimentacao.contrato_id,
            "anterior": str(movimentacao.preco_anterior),
            "novo": str(movimentacao.preco_novo),
            "observacao": movimentacao.observacao,
        },
        usuario_id=movimentacao.registrada_por,
    )


def _recusar_se_ha_reajuste_aprovado(uow: UnidadeDeTrabalho, contrato_id: str) -> None:
    """A exportação aplicaria o valor aprovado por cima do que foi combinado agora."""
    a_exportar = {EstadoRecomendacao.APROVADA, EstadoRecomendacao.FALHA_EXPORTACAO}
    if any(
        r.contrato_id == contrato_id and r.estado in a_exportar for r in uow.recomendacoes.listar()
    ):
        raise Conflito("há reajuste aprovado deste contrato aguardando exportação")


class CadastrarContrato:
    """Cliente novo entra provisório: o preço é revisto quando houver 12 meses de esforço."""

    def __init__(self, fabrica: FabricaDeUnidades, relogio: Relogio) -> None:
        self._fabrica = fabrica
        self._relogio = relogio

    def executar(self, principal: Principal, novo: NovoContrato) -> None:
        autorizar(principal, Acao.GERIR_VINCULOS)
        contrato = Contrato(
            novo.contrato_id,
            Dinheiro.de(novo.preco),
            mes_reajuste=novo.mes_reajuste,
            provisorio=True,
        )
        with self._fabrica.para_tenant(principal.tenant_id) as uow:
            if uow.contratos.obter(contrato.id) is not None:
                raise Conflito("já existe contrato com esse código")
            if any(v.empresa_id == novo.empresa_id for v in uow.vinculos.listar()):
                raise Conflito("a empresa já pertence a um contrato")
            uow.contratos.salvar(contrato)
            if uow.empresas.obter(novo.empresa_id) is None:
                uow.empresas.salvar(Empresa(novo.empresa_id, novo.regime))
            uow.vinculos.salvar(Vinculo(novo.empresa_id, contrato.id, novo.desde, principal=True))
            _registrar(
                uow,
                MovimentacaoDePreco(
                    contrato.id,
                    TipoDeMovimentacao.CADASTRO,
                    None,
                    contrato.preco_vigente,
                    "",
                    self._relogio.agora(),
                    principal.usuario_id,
                ),
            )


class AlterarPreco:
    """A recomendação pendente expira: ela partia do preço que deixou de valer."""

    def __init__(self, fabrica: FabricaDeUnidades, relogio: Relogio) -> None:
        self._fabrica = fabrica
        self._relogio = relogio

    def executar(self, principal: Principal, contrato_id: str, novo: Decimal, motivo: str) -> None:
        autorizar(principal, Acao.DECIDIR_RECOMENDACAO)
        with self._fabrica.para_tenant(principal.tenant_id) as uow:
            contrato = _contrato(uow, contrato_id)
            _recusar_se_ha_reajuste_aprovado(uow, contrato.id)
            movimentacao = MovimentacaoDePreco(
                contrato.id,
                TipoDeMovimentacao.ALTERACAO,
                contrato.preco_vigente,
                Dinheiro.de(novo),
                motivo,
                self._relogio.agora(),
                principal.usuario_id,
            )
            uow.contratos.salvar(contrato.renegociar(movimentacao.preco_novo))
            pendentes = uow.recomendacoes.listar(EstadoRecomendacao.PENDENTE)
            for pendente in (r for r in pendentes if r.contrato_id == contrato.id):
                uow.recomendacoes.salvar(pendente.expirar(), pendente.versao)
            _registrar(uow, movimentacao)


class RegistrarTentativa:
    def __init__(self, fabrica: FabricaDeUnidades, relogio: Relogio) -> None:
        self._fabrica = fabrica
        self._relogio = relogio

    def executar(
        self, principal: Principal, contrato_id: str, proposto: Decimal, observacao: str
    ) -> None:
        autorizar(principal, Acao.REGISTRAR_NEGOCIACAO)
        with self._fabrica.para_tenant(principal.tenant_id) as uow:
            contrato = _contrato(uow, contrato_id)
            _registrar(
                uow,
                MovimentacaoDePreco(
                    contrato.id,
                    TipoDeMovimentacao.TENTATIVA,
                    contrato.preco_vigente,
                    Dinheiro.de(proposto),
                    observacao,
                    self._relogio.agora(),
                    principal.usuario_id,
                ),
            )
