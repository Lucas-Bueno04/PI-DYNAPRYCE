import { Alert, Anchor, Badge, Button, Card, Grid, Group, Stack, Table, Text } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../shared/api/cliente";
import { consultaDasPoliticas } from "../../shared/api/consultas";
import { useClaims } from "../../shared/api/sessao";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Falha } from "../../shared/ui/Estados";
import { diferencas } from "./diferencas";

const COR_DO_ESTADO: Record<string, string> = { publicada: "musgo", rascunho: "yellow" };

export function Politicas() {
  const consultas = useQueryClient();
  const claims = useClaims();
  const [erro, setErro] = useState<string | null>(null);
  const { data, isError } = useQuery(consultaDasPoliticas());
  const publicada = data?.find((p) => p.estado === "publicada");
  const rascunho = data?.find((p) => p.estado === "rascunho");
  const podePublicar = claims?.roles.includes("aprovar") && rascunho?.portao_aceite !== false;

  async function publicar(versao: number) {
    setErro(null);
    const { response } = await api.POST("/api/v1/politicas/{versao}/publicar", { params: { path: { versao } } });
    if (!response.ok) return setErro("Falha ao publicar a política.");
    void consultas.invalidateQueries({ queryKey: ["politicas"] });
  }

  return (
    <Stack gap="lg">
      <Cabecalho
        titulo="Políticas de preço"
        descricao={`Em vigor: ${publicada ? `v${publicada.versao}` : "nenhuma"}. Cada versão é imutável; publicar exige aprovação.`}
      />
      {isError && <Falha>Não foi possível carregar as políticas.</Falha>}
      {erro && <Falha>{erro}</Falha>}
      <Grid gap="lg">
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Card>
            <Text className="secao-titulo" mb="sm">Versões</Text>
            <Stack gap="xs">
              {data?.map((p) => (
                <Group key={p.versao} justify="space-between">
                  <Text fw={600}>v{p.versao}</Text>
                  <Badge variant="light" tt="capitalize" color={COR_DO_ESTADO[p.estado] ?? "gray"}>{p.estado}</Badge>
                </Group>
              ))}
            </Stack>
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 8 }}>
          {rascunho ? (
            <Card p={0}>
              <Group justify="space-between" p="lg" pb="sm">
                <Text className="secao-titulo">Rascunho v{rascunho.versao} frente à publicada</Text>
                {podePublicar && <Button onClick={() => void publicar(rascunho.versao)}>Publicar v{rascunho.versao}</Button>}
              </Group>
              {rascunho.portao_aceite === false && (
                <Alert color="carimbo" mx="lg" mb="sm">Portão de aceite reprovado: as equações novas erram mais que as vigentes.</Alert>
              )}
              <Table.ScrollContainer minWidth={480}>
                <Table>
                  <Table.Thead><Table.Tr><Table.Th>Campo</Table.Th><Table.Th>Publicada</Table.Th><Table.Th>Rascunho</Table.Th></Table.Tr></Table.Thead>
                  <Table.Tbody>
                    {diferencas(publicada?.documento ?? {}, rascunho.documento).map((d) => (
                      <Table.Tr key={d.campo}>
                        <Table.Td ff="monospace" fz="sm">{d.campo}</Table.Td>
                        <Table.Td c="dimmed">{d.antes}</Table.Td>
                        <Table.Td fw={600}>{d.depois}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </Card>
          ) : (
            <div className="vazio">
              Nenhum rascunho em análise. Monte uma versão no <Anchor component={Link} to="/laboratorio">Laboratório</Anchor> e guarde como rascunho.
            </div>
          )}
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
