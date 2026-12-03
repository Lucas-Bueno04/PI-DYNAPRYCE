import { Anchor, Badge, Table, Text } from "@mantine/core";
import { Link } from "react-router";
import type { components } from "../api/esquema";
import { moeda } from "../lib/formato";

type Movimentacao = components["schemas"]["RespostaMovimentacao"];

const TIPOS: Record<string, { rotulo: string; cor: string }> = {
  cadastro: { rotulo: "Cadastro", cor: "gray" },
  alteracao: { rotulo: "Preço combinado", cor: "alta" },
  reajuste: { rotulo: "Reajuste", cor: "cyan" },
  tentativa: { rotulo: "Sem sucesso", cor: "baixa" },
};

export function Historico({ itens, comContrato = false }: { itens: Movimentacao[]; comContrato?: boolean }) {
  if (itens.length === 0) return <Text className="vazio-tabela">Nenhuma movimentação registrada.</Text>;
  return (
    <Table.ScrollContainer minWidth={640}>
      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Data</Table.Th>{comContrato && <Table.Th>Contrato</Table.Th>}<Table.Th>O que houve</Table.Th>
            <Table.Th ta="right">De</Table.Th><Table.Th ta="right">Para</Table.Th><Table.Th ta="right">Variação</Table.Th><Table.Th>Motivo</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {itens.map((m) => (
            <Table.Tr key={`${m.contrato_id}-${m.registrada_em}-${m.tipo}`}>
              <Table.Td>{new Date(m.registrada_em).toLocaleDateString("pt-BR")}</Table.Td>
              {comContrato && <Table.Td fw={600}><Anchor component={Link} to={`/clientes/${m.contrato_id}`}>{m.contrato_id}</Anchor></Table.Td>}
              <Table.Td><Badge variant="light" color={TIPOS[m.tipo]?.cor ?? "gray"}>{TIPOS[m.tipo]?.rotulo ?? m.tipo}</Badge></Table.Td>
              <Table.Td ta="right" c="dimmed">{moeda(m.preco_anterior)}</Table.Td>
              <Table.Td ta="right">{moeda(m.preco_novo)}</Table.Td>
              <Table.Td ta="right">{m.variacao_pct === null ? "—" : `${m.variacao_pct}%`}</Table.Td>
              <Table.Td>{m.observacao || "—"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}
