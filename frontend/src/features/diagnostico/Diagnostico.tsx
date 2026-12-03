import { Anchor, Card, Grid, Group, Stack, Table, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { rotuloDaCompetencia } from "../../app/competencia";
import { api } from "../../shared/api/cliente";
import { dadosOuErro } from "../../shared/api/resposta";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Carregando, Falha } from "../../shared/ui/Estados";

interface Item { rotulo: string; valor: string; fonte: string }
interface Tabela { titulo: string; colunas: string[]; linhas: string[][]; fonte: string }
interface Secao { titulo: string; itens: Item[]; tabelas: Tabela[] }
interface Relatorio { titulo: string; secoes: Secao[] }

function Itens({ itens }: { itens: Item[] }) {
  return (
    <Table>
      <Table.Tbody>
        {itens.map((item) => (
          <Table.Tr key={item.rotulo}>
            <Table.Td>
              <Text>{item.rotulo}</Text>
              <Text size="xs" c="dimmed">{item.fonte}</Text>
            </Table.Td>
            <Table.Td ta="right" fw={600} valign="top">{item.valor}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

function Quadro({ tabela }: { tabela: Tabela }) {
  return (
    <div>
      <Text fw={600} mb={4}>{tabela.titulo}</Text>
      <Table.ScrollContainer minWidth={tabela.colunas.length * 110}>
        <Table>
          <Table.Thead><Table.Tr>{tabela.colunas.map((c) => <Table.Th key={c}>{c}</Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>
            {tabela.linhas.map((linha) => (
              <Table.Tr key={linha.join("|")}>{linha.map((v, i) => <Table.Td key={tabela.colunas[i]}>{v}</Table.Td>)}</Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      <Text size="xs" c="dimmed" mt={4}>{tabela.fonte}</Text>
    </div>
  );
}

export function Diagnostico({ referencia }: { referencia: string }) {
  const { data, isError, isLoading } = useQuery({
    queryKey: ["diagnostico", referencia],
    queryFn: async () => {
      const resposta = await api.GET("/api/v1/diagnostico", { params: { query: { referencia } } });
      return dadosOuErro(resposta) as unknown as Relatorio;
    },
  });
  const cabecalho = (
    <Cabecalho titulo="Diagnóstico" descricao={`Leitura da carteira em ${rotuloDaCompetencia(referencia)}, com a fonte de cada número no artigo.`} />
  );
  if (isLoading) {
    return (
      <Stack gap="lg">
        {cabecalho}
        <Carregando />
        <Text c="dimmed" ta="center" size="sm">Estimando as equações sobre a carteira inteira. Leva alguns segundos.</Text>
      </Stack>
    );
  }
  if (isError || !data) return <Falha>Não foi possível gerar o diagnóstico.</Falha>;
  return (
    <Stack gap="lg">
      {cabecalho}
      <Grid gap="lg">
        <Grid.Col span={{ base: 12, lg: 3 }} visibleFrom="lg">
          <Stack gap={6} pos="sticky" top={86}>
            <Text className="secao-titulo">Sumário</Text>
            {data.secoes.map((secao, i) => (
              <Anchor key={secao.titulo} href={`#secao-${i + 1}`} size="sm" c="dimmed">{`${i + 1}. ${secao.titulo}`}</Anchor>
            ))}
          </Stack>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 9 }}>
          <Stack gap="lg">
            {data.secoes.map((secao, i) => (
              <Card key={secao.titulo} id={`secao-${i + 1}`} style={{ scrollMarginTop: 80 }}>
                <Group gap={8} align="baseline" mb="sm">
                  <Text className="secao-titulo">{i + 1}.</Text>
                  <Text fw={600} fz="lg">{secao.titulo}</Text>
                </Group>
                <Stack gap="lg">
                  {secao.itens.length > 0 && <Itens itens={secao.itens} />}
                  {secao.tabelas.map((tabela) => <Quadro key={tabela.titulo} tabela={tabela} />)}
                </Stack>
              </Card>
            ))}
          </Stack>
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
