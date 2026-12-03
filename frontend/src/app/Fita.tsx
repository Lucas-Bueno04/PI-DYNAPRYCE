import { useQuery } from "@tanstack/react-query";
import type { components } from "../shared/api/esquema";
import { consultaDoPainel } from "../shared/api/consultas";
import { moeda, percentual } from "../shared/lib/formato";
import { useCompetencia } from "./competencia";

type Painel = components["schemas"]["RespostaPainel"];
interface Cotacao { rotulo: string; valor: string; variacao?: number }

function variacaoMensal(serie: Painel["serie_receita"]): number | undefined {
  const [anterior, atual] = serie.slice(-2).map((ponto) => Number(ponto.valor));
  if (!anterior || atual === undefined) return undefined;
  return atual / anterior - 1;
}

function cotacoes(painel: Painel): Cotacao[] {
  return [
    { rotulo: "RECEITA", valor: moeda(painel.receita_mensal), variacao: variacaoMensal(painel.serie_receita) },
    { rotulo: "ALVO", valor: moeda(painel.receita_alvo) },
    { rotulo: "POTENCIAL", valor: moeda(painel.potencial_de_reajuste), variacao: Number(painel.potencial_de_reajuste) / Number(painel.receita_mensal) || undefined },
    ...painel.por_regime.map((regime) => ({ rotulo: regime.regime, valor: `${moeda(regime.receita)} · ${regime.contratos} ctr` })),
    { rotulo: "CONTRATOS", valor: String(painel.contratos) },
    { rotulo: "PROVISÓRIOS", valor: String(painel.provisorios) },
    { rotulo: "PENDENTES", valor: String(painel.recomendacoes.pendente ?? 0) },
    { rotulo: "ALERTAS", valor: String(painel.alertas) },
  ];
}

function Variacao({ valor }: { valor: number }) {
  const sobe = valor >= 0;
  return <span style={{ color: sobe ? "var(--alta)" : "var(--baixa)" }}>{sobe ? "▲" : "▼"} {percentual(Math.abs(valor))}</span>;
}

export function Fita() {
  const { competencia } = useCompetencia();
  const { data } = useQuery(consultaDoPainel(competencia));
  if (!data) return <div className="fita" />;
  const itens = cotacoes(data);
  return (
    <div className="fita" aria-label="Indicadores da carteira">
      <div className="fita-trilho">
        {[...itens, ...itens].map((item, i) => (
          <span key={`${item.rotulo}${i}`} className="fita-item" aria-hidden={i >= itens.length}>
            <b>{item.rotulo}</b>{item.valor}{item.variacao !== undefined && <Variacao valor={item.variacao} />}
          </span>
        ))}
      </div>
    </div>
  );
}
