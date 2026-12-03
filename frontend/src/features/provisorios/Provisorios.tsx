import { Card, Stack, Table } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { rotuloDaCompetencia } from "../../app/competencia";
import { api } from "../../shared/api/cliente";
import { dadosOuErro } from "../../shared/api/resposta";
import { moeda } from "../../shared/lib/formato";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Carregando, Falha } from "../../shared/ui/Estados";
import { Kpi } from "../../shared/ui/Kpi";

export function Provisorios({ referencia }: { referencia: string }) {
  const { data, isError, isLoading } = useQuery({
    queryKey: ["provisorios", referencia],
    queryFn: async () =>
      dadosOuErro(await api.GET("/api/v1/relatorios/provisorios", { params: { query: { competencia: referencia } } })),
  });
  if (isLoading) return <Carregando />;
  if (isError) return <Falha>Não foi possível carregar os provisórios.</Falha>;
  const itens = data ?? [];
  const total = itens.reduce((soma, i) => soma + Number(i.diferenca), 0);
  return (
    <Stack gap="lg">
      <Cabecalho
        titulo="Provisórios abaixo do esforço"
        descricao={`Clientes que entraram pelo piso e já mostram, em ${rotuloDaCompetencia(referencia)}, esforço medido acima do preço: κ·max(piso, τ·H).`}
      />
      {itens.length === 0 && <div className="vazio">Nenhum provisório abaixo do esforço medido.</div>}
      {itens.length > 0 && (
        <>
          <Card data-testid="total" maw={420}>
            <Kpi rotulo="Receita mensal não cobrada" valor={moeda(total)} cor="carimbo" detalhe={`em ${itens.length} contratos provisórios`} />
          </Card>
          <Card p={0}>
            <Table.ScrollContainer minWidth={620}>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Contrato</Table.Th>
                    <Table.Th ta="right">Meses de histórico</Table.Th>
                    <Table.Th ta="right">Preço vigente</Table.Th>
                    <Table.Th ta="right">Esforço medido</Table.Th>
                    <Table.Th ta="right">Diferença</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {itens.map((i) => (
                    <Table.Tr key={i.contrato_id}>
                      <Table.Td fw={600}>{i.contrato_id}</Table.Td>
                      <Table.Td ta="right">{i.meses}</Table.Td>
                      <Table.Td ta="right">{moeda(i.preco_vigente)}</Table.Td>
                      <Table.Td ta="right">{moeda(i.esforco)}</Table.Td>
                      <Table.Td ta="right" c="carimbo" fw={600}>{moeda(i.diferenca)}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          </Card>
        </>
      )}
    </Stack>
  );
}
