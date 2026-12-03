import { Alert, Button, Stack, Table, Text, Title } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../shared/api/cliente";
import { consultaDasPoliticas } from "../../shared/api/consultas";
import { useClaims } from "../../shared/api/sessao";
import { Falha } from "../../shared/ui/Estados";
import { diferencas } from "./diferencas";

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
    <Stack>
      <Title order={2}>Políticas de preço</Title>
      {isError && <Falha>Não foi possível carregar as políticas.</Falha>}
      {erro && <Falha>{erro}</Falha>}
      <Text>Publicada: {publicada ? `v${publicada.versao}` : "nenhuma"}</Text>
      {rascunho && (
        <>
          <Title order={3}>Rascunho v{rascunho.versao}</Title>
          {rascunho.portao_aceite === false && <Alert color="carimbo">Portão de aceite reprovado: as equações novas erram mais que as vigentes.</Alert>}
          <Table>
            <Table.Thead><Table.Tr><Table.Th>Campo</Table.Th><Table.Th>Publicada</Table.Th><Table.Th>Rascunho</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              {diferencas(publicada?.documento ?? {}, rascunho.documento).map((d) => (
                <Table.Tr key={d.campo}><Table.Td>{d.campo}</Table.Td><Table.Td>{d.antes}</Table.Td><Table.Td>{d.depois}</Table.Td></Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          {podePublicar && <Button onClick={() => void publicar(rascunho.versao)}>Publicar v{rascunho.versao}</Button>}
        </>
      )}
    </Stack>
  );
}
