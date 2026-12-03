import { Alert, Button, Card, Stack, Table, Text } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { rotuloDaCompetencia } from "../../app/competencia";
import type { components } from "../../shared/api/esquema";
import { api } from "../../shared/api/cliente";
import { dadosOuErro } from "../../shared/api/resposta";
import { useClaims } from "../../shared/api/sessao";
import { moeda } from "../../shared/lib/formato";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Falha } from "../../shared/ui/Estados";
import { Detalhe } from "./Detalhe";

type Recomendacao = components["schemas"]["RespostaRecomendacao"];

export function Recomendacoes() {
  const consultas = useQueryClient();
  const claims = useClaims();
  const [aberto, setAberto] = useState<Recomendacao | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const { data, isError } = useQuery({
    queryKey: ["recomendacoes"],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/recomendacoes", { params: { query: { estado: "pendente" } } })),
  });

  function atualizar() {
    setAberto(null);
    void consultas.invalidateQueries({ queryKey: ["recomendacoes"] });
  }

  async function exportar() {
    const { data: lote } = await api.POST("/api/v1/exportacoes");
    setAviso(lote?.lote_id ? "Exportação solicitada." : "Não há recomendações aprovadas.");
  }

  return (
    <Stack gap="lg">
      <Cabecalho
        titulo="Recomendações pendentes"
        descricao="Reajustes propostos pela política. Nenhum preço muda sem a decisão de uma pessoa."
      >
        {claims?.roles.includes("aprovar") && <Button variant="default" onClick={() => void exportar()}>Exportar aprovadas</Button>}
      </Cabecalho>
      {aviso && <Alert color="tinta" variant="light">{aviso}</Alert>}
      {isError && <Falha>Não foi possível carregar a fila.</Falha>}
      <Card p={0}>
        <Table.ScrollContainer minWidth={620}>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Contrato</Table.Th><Table.Th>Vale a partir de</Table.Th>
                <Table.Th ta="right">Vigente</Table.Th><Table.Th ta="right">Proposto</Table.Th><Table.Th />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data?.map((item) => (
                <Table.Tr key={item.id} data-clicavel onClick={() => setAberto(item)}>
                  <Table.Td fw={600}>{item.contrato_id}</Table.Td>
                  <Table.Td>{rotuloDaCompetencia(item.efeito)}</Table.Td>
                  <Table.Td ta="right" c="dimmed">{moeda(item.preco_vigente)}</Table.Td>
                  <Table.Td ta="right" fw={600}>{moeda(item.preco_proposto)}</Table.Td>
                  <Table.Td ta="right">
                    <Button size="xs" variant="subtle" aria-label={`Ver ${item.contrato_id}`} onClick={() => setAberto(item)}>Ver</Button>
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        {data?.length === 0 && <Text className="vazio-tabela">Fila vazia. Nada esperando decisão.</Text>}
      </Card>
      {aberto && <Detalhe item={aberto} aoFechar={() => setAberto(null)} aoDecidir={atualizar} />}
    </Stack>
  );
}
