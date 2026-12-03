import { Anchor, Badge, Button, Card, Grid, SimpleGrid, Stack, Table, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { rotuloDaCompetencia, useCompetencia } from "../../app/competencia";
import { api } from "../../shared/api/cliente";
import { dadosOuErro } from "../../shared/api/resposta";
import { moeda, numero } from "../../shared/lib/formato";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Campo } from "../../shared/ui/Campo";
import { Carregando, Falha } from "../../shared/ui/Estados";
import { Grafico } from "../../shared/ui/Grafico";
import { Historico } from "../../shared/ui/Historico";
import { Kpi } from "../../shared/ui/Kpi";
import { RegistrarNegociacao } from "../negociacao/RegistrarNegociacao";

const DEPARTAMENTO: Record<string, string> = { fiscal: "Fiscal", contabil: "Contábil", folha: "Folha de pagamento" };
const MESES = ["", "janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function valorOuNada(valor: string | null): number | null {
  return valor === null ? null : Number(valor);
}

export function Ficha() {
  const { contratoId = "" } = useParams();
  const { competencia } = useCompetencia();
  const [negociando, setNegociando] = useState(false);
  const { data, isError, isLoading } = useQuery({
    queryKey: ["ficha", contratoId, competencia],
    queryFn: async () =>
      dadosOuErro(await api.GET("/api/v1/clientes/{contrato_id}", {
        params: { path: { contrato_id: contratoId }, query: { competencia } },
      })),
  });
  if (isLoading) return <Carregando />;
  if (isError || !data) return <Falha>Não foi possível carregar a ficha do contrato.</Falha>;

  const { cliente } = data;
  const horas = Object.entries(data.horas_por_departamento);
  const total = horas.reduce((soma, [, h]) => soma + Number(h), 0);
  const historico = {
    tooltip: { trigger: "axis" },
    legend: { bottom: 0 },
    grid: { left: 16, right: 72, top: 16, bottom: 48 },
    xAxis: { type: "category", data: data.historico.map((p) => rotuloDaCompetencia(p.competencia)) },
    yAxis: { type: "value", scale: true, position: "right", axisLabel: { formatter: (v: number) => numero(v) } },
    series: [
      { name: "Preço-alvo", type: "line", step: "end", connectNulls: true, symbol: "circle", symbolSize: 7, data: data.historico.map((p) => valorOuNada(p.preco_alvo)) },
      { name: "Cobrado", type: "line", connectNulls: true, symbol: "circle", symbolSize: 5, data: data.historico.map((p) => valorOuNada(p.cobrado)) },
    ],
  };

  return (
    <Stack gap="lg">
      <Anchor component={Link} to="/clientes" size="sm">← Clientes</Anchor>
      <Cabecalho titulo={`Contrato ${cliente.contrato_id}`} descricao={`Regime ${cliente.regime ?? "não definido"} · ${rotuloDaCompetencia(competencia)}`}>
        {cliente.provisorio && <Badge variant="outline" color="gray">Provisório</Badge>}
        {cliente.recomendacao && <Badge variant="light" tt="capitalize">Recomendação {cliente.recomendacao}</Badge>}
        <Button onClick={() => setNegociando(true)}>Registrar negociação</Button>
      </Cabecalho>
      <SimpleGrid component={Card} className="livro" cols={{ base: 1, xs: 2, md: 4 }}>
        <Kpi rotulo="Preço vigente" valor={moeda(cliente.preco_vigente)} />
        <Kpi rotulo="Preço-alvo" valor={moeda(cliente.preco_alvo)}
          detalhe={cliente.defasagem_pct === null ? undefined : `Defasagem de ${cliente.defasagem_pct}%`} />
        <Kpi rotulo="Cobrado no mês" valor={moeda(cliente.cobrado)} />
        <Kpi rotulo="Horas-padrão por mês" valor={horas.length ? numero(total.toFixed(2)) : "—"}
          detalhe={data.meses === null ? "Sem recálculo nesta competência" : `Média de ${data.meses} meses`} />
      </SimpleGrid>
      <Grid gap="lg">
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Card h="100%">
            <Text fw={600} mb="xs">Preço-alvo e valor cobrado (12 meses)</Text>
            <Grafico opcao={historico} />
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Card h="100%">
            <Text fw={600} mb="md">De onde vem o esforço</Text>
            <Stack gap="md">
              {horas.map(([departamento, h]) => (
                <Campo key={departamento} rotulo={DEPARTAMENTO[departamento] ?? departamento} valor={`${numero(Number(h).toFixed(3))} h`} />
              ))}
              {horas.length === 0 && <Text c="dimmed" size="sm">Ainda não há esforço medido para este contrato.</Text>}
              <Campo rotulo="κ (ajuste comercial)" valor={cliente.kappa} />
              <Campo rotulo="Mês de reajuste" valor={cliente.mes_reajuste ? MESES[cliente.mes_reajuste] : "—"} />
            </Stack>
          </Card>
        </Grid.Col>
      </Grid>
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Card p={0}>
          <Text fw={600} p="md">Empresas do contrato</Text>
          <Table.ScrollContainer minWidth={420}>
          <Table>
            <Table.Thead><Table.Tr><Table.Th>Empresa</Table.Th><Table.Th>Regime</Table.Th><Table.Th>Vinculada desde</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {data.empresas.map((e) => (
                <Table.Tr key={e.id}>
                  <Table.Td fw={600}>{e.id}{e.principal && <Badge ml="xs" size="xs" variant="light">principal</Badge>}</Table.Td>
                  <Table.Td>{e.regime}</Table.Td>
                  <Table.Td>{rotuloDaCompetencia(e.desde)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          </Table.ScrollContainer>
          {data.empresas.length === 0 && <Text className="vazio-tabela">Nenhuma empresa vinculada nesta competência.</Text>}
        </Card>
        <Card p={0}>
          <Text fw={600} p="md">Recomendações</Text>
          <Table.ScrollContainer minWidth={420}>
          <Table>
            <Table.Thead><Table.Tr><Table.Th>Competência</Table.Th><Table.Th ta="right">De</Table.Th><Table.Th ta="right">Para</Table.Th><Table.Th>Situação</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {data.recomendacoes.map((r) => (
                <Table.Tr key={r.id}>
                  <Table.Td>{rotuloDaCompetencia(r.competencia)}</Table.Td>
                  <Table.Td ta="right">{moeda(r.preco_vigente)}</Table.Td>
                  <Table.Td ta="right">{moeda(r.preco_proposto)}</Table.Td>
                  <Table.Td><Badge variant="light" tt="capitalize">{r.estado.replace("_", " ")}</Badge></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          </Table.ScrollContainer>
          {data.recomendacoes.length === 0 && <Text className="vazio-tabela">Nenhuma recomendação para este contrato.</Text>}
        </Card>
      </SimpleGrid>
      <Card p={0}>
        <Text fw={600} p="md">Histórico de negociação</Text>
        <Historico itens={data.movimentacoes} />
      </Card>
      {negociando && <RegistrarNegociacao contratoId={cliente.contrato_id} aoFechar={() => setNegociando(false)} />}
      <Text size="sm" c="dimmed">A identificação é um pseudônimo: o sistema não guarda nome nem CNPJ do cliente.</Text>
    </Stack>
  );
}
