import { Button, Card, Stack, Table, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../shared/api/cliente";
import { dadosOuErro } from "../../shared/api/resposta";
import type { components } from "../../shared/api/esquema";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Carregando, Falha } from "../../shared/ui/Estados";

type Conector = components["schemas"]["RespostaConector"];

const NOME_DA_FONTE: Record<string, string> = { dominio: "Domínio", omie: "Omie" };

const TEXTO_DO_TESTE: Record<string, string> = {
  ok: "Conexão ok",
  indisponivel: "Fonte indisponível",
  credencial_invalida: "Credencial recusada",
  falhou: "Conector não disponível",
};

function LinhaDoConector({ conector }: { conector: Conector }) {
  const [resultado, setResultado] = useState<string | null>(null);

  async function testar() {
    const { data } = await api.POST("/api/v1/conectores/{tipo}/teste", {
      params: { path: { tipo: conector.tipo } },
    });
    setResultado(data?.situacao ?? "falhou");
  }

  return (
    <Table.Tr>
      <Table.Td fw={600}>{NOME_DA_FONTE[conector.tipo] ?? conector.tipo}</Table.Td>
      <Table.Td>
        <Text component="span" c={conector.credencial_configurada ? "musgo" : "dimmed"}><span className="ponto" /></Text>
        {conector.credencial_configurada ? "Credencial configurada" : "Sem credencial"}
      </Table.Td>
      <Table.Td c={resultado === "ok" ? "musgo" : "carimbo"}>{resultado && (TEXTO_DO_TESTE[resultado] ?? "Falhou")}</Table.Td>
      <Table.Td ta="right"><Button size="xs" variant="default" onClick={() => void testar()}>Testar conexão</Button></Table.Td>
    </Table.Tr>
  );
}

export function Administracao() {
  const { data, isError, isLoading } = useQuery({
    queryKey: ["conectores"],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/conectores")),
  });
  if (isLoading) return <Carregando />;
  if (isError) return <Falha>Não foi possível carregar os conectores.</Falha>;
  return (
    <Stack gap="lg">
      <Cabecalho titulo="Conectores" descricao="Fontes de leitura do escritório. O sistema só lê: nada é gravado no Domínio nem no Omie." />
      <Card p={0}>
        <Table.ScrollContainer minWidth={560}>
          <Table>
            <Table.Thead><Table.Tr><Table.Th>Fonte</Table.Th><Table.Th>Credencial</Table.Th><Table.Th>Último teste</Table.Th><Table.Th /></Table.Tr></Table.Thead>
            <Table.Tbody>{data?.map((c) => <LinhaDoConector key={c.tipo} conector={c} />)}</Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        {data?.length === 0 && <Text className="vazio-tabela">Nenhum conector cadastrado.</Text>}
      </Card>
    </Stack>
  );
}
