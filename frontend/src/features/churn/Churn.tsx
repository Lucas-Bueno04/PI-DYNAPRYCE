import { Anchor, Card, Group, Pagination, SimpleGrid, Stack, Table, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { rotuloDaCompetencia, useCompetencia } from "../../app/competencia";
import { api } from "../../shared/api/cliente";
import { dadosOuErro } from "../../shared/api/resposta";
import { moeda } from "../../shared/lib/formato";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Carregando, Falha } from "../../shared/ui/Estados";
import { Grafico } from "../../shared/ui/Grafico";
import { Kpi } from "../../shared/ui/Kpi";

const POR_PAGINA = 15;
const TONS_DAS_FAIXAS = ["#f5a524", "#ea6c71", "#e02f36", "#a3161c"];

function prazo(anos: number | null): string {
  if (anos === null) return "Sem inflação no período";
  return anos === 1 ? "1 ano" : `${anos} anos`;
}

function barras(rotulos: string[], valores: number[], cores?: string[]) {
  return {
    tooltip: { trigger: "axis" },
    grid: { left: 140, right: 24, top: 8, bottom: 24 },
    yAxis: { type: "category", inverse: true, data: rotulos },
    xAxis: { type: "value", minInterval: 1 },
    series: [{ type: "bar", barWidth: "55%", itemStyle: { borderRadius: [0, 3, 3, 0] },
      data: valores.map((value, i) => ({ value, itemStyle: cores ? { color: cores[i] } : undefined })) }],
  };
}

export function Churn() {
  const { competencia } = useCompetencia();
  const navegar = useNavigate();
  const [pagina, setPagina] = useState(1);
  const { data, isError, isLoading } = useQuery({
    queryKey: ["painel-de-churn", competencia],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/paineis/churn", { params: { query: { competencia } } })),
  });
  if (isLoading) return <Carregando />;
  if (isError || !data) return <Falha>Não foi possível carregar o risco de churn.</Falha>;

  const paginas = Math.max(1, Math.ceil(data.contratos.length / POR_PAGINA));
  const fatia = data.contratos.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const emRisco = Number(data.receita_em_risco);

  return (
    <Stack gap="lg">
      <Cabecalho titulo="Risco de churn"
        descricao={`Quem tem motivo para sair: paga bem acima do alvo ou parou de ser cobrado · ${rotuloDaCompetencia(competencia)}`} />
      <SimpleGrid component={Card} className="livro" cols={{ base: 1, xs: 2, md: 4 }} data-testid="indicadores">
        <Kpi rotulo="Receita em risco" valor={`${moeda(data.receita_em_risco)}/mês`} cor={emRisco > 0 ? "baixa" : undefined}
          detalhe={data.participacao_pct === null ? undefined : `${data.participacao_pct}% da receita mensal`} />
        <Kpi rotulo="Pago acima do alvo por ano" valor={moeda(data.excesso_anual)}
          detalhe="O que um concorrente pode oferecer de desconto" />
        <Kpi rotulo="Contratos acima do alvo" valor={data.contratos.length}
          detalhe="Além do gatilho: o preço fica congelado e só a inflação fecha a distância" />
        <Kpi rotulo="Cobrança interrompida" valor={data.cobranca_interrompida.length} cor={data.cobranca_interrompida.length > 0 ? "ambar" : undefined}
          detalhe="Cobrados no mês anterior e não neste" />
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Card>
          <Text fw={600} mb="xs">Quanto acima do alvo</Text>
          <Grafico opcao={barras(data.faixas.map((f) => f.rotulo), data.faixas.map((f) => f.contratos), TONS_DAS_FAIXAS)} />
        </Card>
        <Card>
          <Text fw={600} mb="xs">Contratos em risco por regime</Text>
          <Grafico opcao={barras(data.por_regime.map((r) => r.rotulo), data.por_regime.map((r) => r.contratos))} />
        </Card>
      </SimpleGrid>
      <Card p={0}>
        <Text fw={600} p="md">Contratos acima do alvo, do maior excesso ao menor</Text>
        <Table.ScrollContainer minWidth={760}>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Contrato</Table.Th><Table.Th>Regime</Table.Th><Table.Th ta="right">Vigente</Table.Th><Table.Th ta="right">Alvo</Table.Th>
                <Table.Th ta="right">Acima do alvo</Table.Th><Table.Th ta="right">Excesso por ano</Table.Th><Table.Th ta="right">Até o alvo alcançar</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {fatia.map((c) => (
                <Table.Tr key={c.contrato_id} data-clicavel onClick={() => navegar(`/clientes/${c.contrato_id}`)}>
                  <Table.Td fw={600}>{c.contrato_id}</Table.Td>
                  <Table.Td>{c.regime ?? "—"}</Table.Td>
                  <Table.Td ta="right">{moeda(c.preco_vigente)}</Table.Td>
                  <Table.Td ta="right" c="dimmed">{moeda(c.preco_alvo)}</Table.Td>
                  <Table.Td ta="right" c="baixa" fw={600}>+{c.excesso_pct}%</Table.Td>
                  <Table.Td ta="right">{moeda(c.excesso_anual)}</Table.Td>
                  <Table.Td ta="right">{prazo(c.anos_ate_o_alvo)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        {data.contratos.length === 0 && <Text className="vazio-tabela">Nenhum contrato pagando acima do alvo além do gatilho.</Text>}
      </Card>
      {paginas > 1 && <Pagination value={pagina} onChange={setPagina} total={paginas} />}
      <Card>
        <Text fw={600} mb="xs">Cobrança interrompida</Text>
        <Group gap="md">
          {data.cobranca_interrompida.map((id) => <Anchor key={id} component={Link} to={`/clientes/${id}`} fw={600}>{id}</Anchor>)}
        </Group>
        {data.cobranca_interrompida.length === 0 && (
          <Text c="dimmed" size="sm">Todo contrato cobrado no mês anterior também foi cobrado neste, ou o mês ainda não foi faturado.</Text>
        )}
      </Card>
    </Stack>
  );
}
