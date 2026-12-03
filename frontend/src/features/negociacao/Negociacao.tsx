import { Alert, Badge, Button, Card, Group, SimpleGrid, Stack, Table, Text } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { rotuloDaCompetencia } from "../../app/competencia";
import { api } from "../../shared/api/cliente";
import { dadosOuErro } from "../../shared/api/resposta";
import type { components } from "../../shared/api/esquema";
import { useClaims } from "../../shared/api/sessao";
import { COR_DOS_ESTADOS, ROTULO_DOS_ESTADOS } from "../../shared/lib/estados";
import { moeda } from "../../shared/lib/formato";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Carregando, Falha } from "../../shared/ui/Estados";
import { Grafico } from "../../shared/ui/Grafico";
import { Historico } from "../../shared/ui/Historico";
import { Kpi } from "../../shared/ui/Kpi";
import { Detalhe } from "./Detalhe";
import { RegistrarNegociacao } from "./RegistrarNegociacao";

type Etapa = { estado: string; contratos: number; ganho_mensal: string };

function somar(etapas: Etapa[], estados: string[]) {
  const escolhidas = etapas.filter((e) => estados.includes(e.estado));
  return {
    contratos: escolhidas.reduce((soma, e) => soma + e.contratos, 0),
    ganho: escolhidas.reduce((soma, e) => soma + Number(e.ganho_mensal), 0),
  };
}

function passos(n: number) {
  return n > 1 ? `em ${n} passos` : "de uma vez";
}

export function Negociacao() {
  const navegar = useNavigate();
  const consultas = useQueryClient();
  const podeExportar = useClaims()?.roles.includes("aprovar") ?? false;
  const [decidindo, setDecidindo] = useState<components["schemas"]["RespostaRecomendacao"] | null>(null);
  const [registrando, setRegistrando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const { data: pendentesCompletas } = useQuery({
    queryKey: ["recomendacoes"],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/recomendacoes", { params: { query: { estado: "pendente" } } })),
  });
  const { data, isError, isLoading } = useQuery({
    queryKey: ["painel-de-negociacao"],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/paineis/negociacao")),
  });
  if (isLoading) return <Carregando />;
  if (isError || !data) return <Falha>Não foi possível carregar a negociação.</Falha>;

  const pendentes = somar(data.etapas, ["pendente"]);
  const aExportar = somar(data.etapas, ["aprovada", "falha_exportacao"]);
  const realizado = somar(data.etapas, ["exportada"]);
  const funil = {
    tooltip: { trigger: "axis" },
    grid: { left: 140, right: 24, top: 8, bottom: 24 },
    yAxis: { type: "category", inverse: true, data: data.etapas.map((e) => ROTULO_DOS_ESTADOS[e.estado] ?? e.estado) },
    xAxis: { type: "value", minInterval: 1 },
    series: [{ type: "bar", barWidth: "55%", itemStyle: { borderRadius: [0, 3, 3, 0] }, data: data.etapas.map((e) => e.contratos) }],
  };
  const calendario = {
    tooltip: { trigger: "axis" },
    grid: { left: 16, right: 72, top: 16, bottom: 28 },
    xAxis: { type: "category", data: data.calendario.map((m) => rotuloDaCompetencia(m.efeito)) },
    yAxis: { type: "value", position: "right" },
    series: [{ name: "Ganho mensal", type: "bar", barWidth: "50%", barMaxWidth: 48, data: data.calendario.map((m) => Number(m.ganho_mensal)) }],
  };

  async function exportar() {
    const { data: lote, response } = await api.POST("/api/v1/exportacoes");
    if (!response.ok) return setAviso("Não foi possível exportar. Entre com TOTP e tente de novo.");
    setAviso(lote?.lote_id ? "Exportação solicitada. O valor vigente muda quando ela terminar." : "Não há recomendações aprovadas.");
    void consultas.invalidateQueries();
  }

  function decidido() {
    setDecidindo(null);
    void consultas.invalidateQueries();
  }

  return (
    <Stack gap="lg">
      <Cabecalho titulo="Negociação" descricao="Decida os reajustes recomendados, registre o que foi combinado ou recusado e acompanhe a variação dos preços.">
        {podeExportar && <Button variant="default" onClick={() => void exportar()}>Exportar aprovadas</Button>}
        <Button onClick={() => setRegistrando(true)}>Registrar negociação</Button>
      </Cabecalho>
      {aviso && <Alert color="cyan" variant="light">{aviso}</Alert>}
      <SimpleGrid component={Card} className="livro" cols={{ base: 1, xs: 2, md: 4 }} data-testid="indicadores">
        <Kpi rotulo="Em negociação" valor={pendentes.contratos} cor={pendentes.contratos > 0 ? "ambar" : undefined}
          detalhe={`${moeda(pendentes.ganho)}/mês se aprovadas`} />
        <Kpi rotulo="Aprovadas a exportar" valor={aExportar.contratos} detalhe={`${moeda(aExportar.ganho)}/mês`} />
        <Kpi rotulo="Reajuste realizado" valor={`${moeda(realizado.ganho)}/mês`} cor={realizado.ganho > 0 ? "alta" : undefined}
          detalhe={`${realizado.contratos} contratos exportados · ${moeda(realizado.ganho * 12)}/ano`} />
        <Kpi rotulo="Taxa de aceite" valor={data.taxa_de_aceite_pct === null ? "—" : `${data.taxa_de_aceite_pct}%`}
          detalhe="Aceitas sobre aceitas e rejeitadas" />
      </SimpleGrid>
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Card>
          <Text fw={600} mb="xs">Contratos em cada etapa</Text>
          <Grafico opcao={funil} />
        </Card>
        <Card>
          <Text fw={600} mb="xs">Ganho mensal por mês de efeito</Text>
          {data.calendario.length > 0 ? <Grafico opcao={calendario} /> : <Text c="dimmed" size="sm">Nenhum reajuste em aberto.</Text>}
        </Card>
      </SimpleGrid>
      <Card p={0}>
        <Text fw={600} p="md">Reajustes em aberto, pela data de efeito</Text>
        <Table.ScrollContainer minWidth={960}>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Contrato</Table.Th><Table.Th>Cliente</Table.Th><Table.Th>Situação</Table.Th><Table.Th>Efeito</Table.Th><Table.Th ta="right">De</Table.Th>
                <Table.Th ta="right">Para</Table.Th><Table.Th ta="right">Aumento</Table.Th><Table.Th ta="right">Ganho/mês</Table.Th><Table.Th>Aplicação</Table.Th><Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.fila.map((r) => (
                <Table.Tr key={r.id} data-clicavel onClick={() => navegar(`/clientes/${r.contrato_id}`)}>
                  <Table.Td fw={600}>{r.contrato_id}</Table.Td>
                  <Table.Td c="dimmed" maw={180}><Text size="sm" truncate title={r.cliente ?? undefined}>{r.cliente ?? "—"}</Text></Table.Td>
                  <Table.Td><Badge variant="light" tt="capitalize" color={COR_DOS_ESTADOS[r.estado] ?? "gray"}>{r.estado.replace("_", " ")}</Badge></Table.Td>
                  <Table.Td>{rotuloDaCompetencia(r.efeito)}</Table.Td>
                  <Table.Td ta="right" c="dimmed">{moeda(r.preco_vigente)}</Table.Td>
                  <Table.Td ta="right">{moeda(r.preco_proposto)}</Table.Td>
                  <Table.Td ta="right">{r.aumento_pct === null ? "—" : `${r.aumento_pct}%`}</Table.Td>
                  <Table.Td ta="right" c="alta" fw={600}>{moeda(r.ganho_mensal)}</Table.Td>
                  <Table.Td>{passos(r.passos)}</Table.Td>
                  <Table.Td ta="right">
                    {r.estado === "pendente" && (
                      <Button size="xs" aria-label={`Decidir ${r.contrato_id}`}
                        onClick={(e) => { e.stopPropagation(); setDecidindo(pendentesCompletas?.find((p) => p.id === r.id) ?? null); }}>
                        Decidir
                      </Button>
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        {data.fila.length === 0 && <Text className="vazio-tabela">Nada em negociação agora.</Text>}
      </Card>
      <Card p={0}>
        <Text fw={600} p="md">Movimentações recentes de preço</Text>
        <Historico itens={data.movimentacoes} comContrato />
      </Card>
      <Card>
        <Text fw={600} mb="xs">Por que os reajustes foram recusados</Text>
        <Stack gap={6}>
          {data.motivos_de_recusa.map((m) => (
            <Group key={m.motivo} justify="space-between"><Text size="sm">{m.motivo}</Text><Badge variant="outline">{m.vezes}</Badge></Group>
          ))}
        </Stack>
        {data.motivos_de_recusa.length === 0 && <Text c="dimmed" size="sm">Nenhuma recomendação recusada.</Text>}
      </Card>
      {decidindo && <Detalhe item={decidindo} aoFechar={() => setDecidindo(null)} aoDecidir={decidido} />}
      {registrando && <RegistrarNegociacao aoFechar={() => setRegistrando(false)} />}
    </Stack>
  );
}
