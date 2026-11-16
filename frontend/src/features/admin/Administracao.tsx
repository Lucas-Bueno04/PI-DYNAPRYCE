import { Button, Stack, Table, Title } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../shared/api/cliente";
import { dadosOuErro } from "../../shared/api/resposta";
import type { components } from "../../shared/api/esquema";
import { Carregando, Falha } from "../../shared/ui/Estados";

type Conector = components["schemas"]["RespostaConector"];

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
    setResultado(TEXTO_DO_TESTE[data?.situacao ?? "falhou"] ?? "Falhou");
  }

  return (
    <Table.Tr>
      <Table.Td>{conector.tipo}</Table.Td>
      <Table.Td>{conector.credencial_configurada ? "Credencial configurada" : "Sem credencial"}</Table.Td>
      <Table.Td><Button size="xs" onClick={() => void testar()}>Testar conexão</Button></Table.Td>
      <Table.Td>{resultado}</Table.Td>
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
    <Stack>
      <Title order={2}>Conectores</Title>
      <Table><Table.Tbody>{data?.map((c) => <LinhaDoConector key={c.tipo} conector={c} />)}</Table.Tbody></Table>
    </Stack>
  );
}
