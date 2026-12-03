import { Badge, Button, Card, Group, NativeSelect, Pagination, Stack, Table, Text, TextInput } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { rotuloDaCompetencia, useCompetencia } from "../../app/competencia";
import { api } from "../../shared/api/cliente";
import { dadosOuErro } from "../../shared/api/resposta";
import { useClaims } from "../../shared/api/sessao";
import type { components } from "../../shared/api/esquema";
import { moeda } from "../../shared/lib/formato";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Carregando, Falha } from "../../shared/ui/Estados";
import { NovoCliente } from "./NovoCliente";

type Cliente = components["schemas"]["RespostaCliente"];
type Ordem = "contrato" | "vigente" | "defasagem";

const POR_PAGINA = 20;

function situacao(c: Cliente): { rotulo: string; cor: string } {
  if (c.defasagem_pct === null) return { rotulo: "Sem alvo", cor: "gray" };
  const d = Number(c.defasagem_pct);
  if (d < -15) return { rotulo: "Muito abaixo", cor: "baixa" };
  if (d < -5) return { rotulo: "Abaixo", cor: "yellow" };
  if (d <= 5) return { rotulo: "No alvo", cor: "alta" };
  return { rotulo: "Acima", cor: "cyan" };
}

function filtrar(lista: Cliente[], busca: string, regime: string, faixa: string): Cliente[] {
  return lista.filter((c) => {
    if (busca && !c.contrato_id.toLowerCase().includes(busca.toLowerCase())) return false;
    if (regime && c.regime !== regime) return false;
    if (faixa === "provisorio") return c.provisorio;
    if (faixa && situacao(c).rotulo !== faixa) return false;
    return true;
  });
}

function ordenar(lista: Cliente[], ordem: Ordem): Cliente[] {
  const copia = [...lista];
  if (ordem === "vigente") return copia.sort((a, b) => Number(b.preco_vigente) - Number(a.preco_vigente));
  if (ordem === "defasagem") return copia.sort((a, b) => Number(a.defasagem_pct ?? 1e9) - Number(b.defasagem_pct ?? 1e9));
  return copia.sort((a, b) => a.contrato_id.localeCompare(b.contrato_id));
}

export function Clientes() {
  const { competencia } = useCompetencia();
  const [busca, setBusca] = useState("");
  const [regime, setRegime] = useState("");
  const [faixa, setFaixa] = useState("");
  const [ordem, setOrdem] = useState<Ordem>("contrato");
  const [pagina, setPagina] = useState(1);
  const navegar = useNavigate();
  const [cadastrando, setCadastrando] = useState(false);
  const podeCadastrar = useClaims()?.roles.some((papel) => papel === "analisar" || papel === "administrar") ?? false;

  const { data, isError, isLoading } = useQuery({
    queryKey: ["clientes", competencia],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/clientes", { params: { query: { competencia } } })),
  });
  const visiveis = useMemo(() => ordenar(filtrar(data ?? [], busca, regime, faixa), ordem), [data, busca, regime, faixa, ordem]);
  if (isLoading) return <Carregando />;
  if (isError) return <Falha>Não foi possível carregar os clientes.</Falha>;

  const paginas = Math.max(1, Math.ceil(visiveis.length / POR_PAGINA));
  const atual = Math.min(pagina, paginas);
  const fatia = visiveis.slice((atual - 1) * POR_PAGINA, atual * POR_PAGINA);
  const reiniciar = <T,>(definir: (v: T) => void) => (v: T) => { definir(v); setPagina(1); };

  return (
    <Stack gap="lg">
      <Cabecalho titulo="Clientes" descricao={`${visiveis.length} de ${data?.length ?? 0} contratos · ${rotuloDaCompetencia(competencia)}`}>
        {podeCadastrar && <Button onClick={() => setCadastrando(true)}>Novo cliente</Button>}
      </Cabecalho>
      {cadastrando && <NovoCliente aoFechar={() => setCadastrando(false)} />}
      <Card>
        <Group align="flex-end">
          <TextInput label="Buscar contrato" placeholder="Ex.: C0042" value={busca} onChange={(e) => reiniciar(setBusca)(e.target.value)} />
          <NativeSelect label="Regime" value={regime} onChange={(e) => reiniciar(setRegime)(e.target.value)} data={[{ value: "", label: "Todos" }, "MEI", "SN", "LP", "LR"]} />
          <NativeSelect label="Situação" value={faixa} onChange={(e) => reiniciar(setFaixa)(e.target.value)}
            data={[{ value: "", label: "Todas" }, "Muito abaixo", "Abaixo", "No alvo", "Acima", "Sem alvo", { value: "provisorio", label: "Provisórios" }]} />
          <NativeSelect label="Ordenar por" value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)}
            data={[{ value: "contrato", label: "Contrato" }, { value: "vigente", label: "Maior preço" }, { value: "defasagem", label: "Maior defasagem" }]} />
        </Group>
      </Card>
      <Card p={0}>
        <Table.ScrollContainer minWidth={760}>
          <Table>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Contrato</Table.Th><Table.Th>Regime</Table.Th><Table.Th ta="right">Empresas</Table.Th><Table.Th ta="right">Vigente</Table.Th>
                <Table.Th ta="right">Alvo</Table.Th><Table.Th ta="right">Defasagem</Table.Th><Table.Th>Situação</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {fatia.map((c) => (
                <Table.Tr key={c.contrato_id} data-clicavel onClick={() => navegar(`/clientes/${c.contrato_id}`)}>
                  <Table.Td fw={600}>{c.contrato_id}{c.provisorio && <Badge ml="xs" size="xs" variant="outline" color="gray">prov.</Badge>}</Table.Td>
                  <Table.Td>{c.regime ?? "—"}</Table.Td>
                  <Table.Td ta="right">{c.empresas}</Table.Td>
                  <Table.Td ta="right">{moeda(c.preco_vigente)}</Table.Td>
                  <Table.Td ta="right" c="dimmed">{moeda(c.preco_alvo)}</Table.Td>
                  <Table.Td ta="right">{c.defasagem_pct === null ? "—" : `${c.defasagem_pct}%`}</Table.Td>
                  <Table.Td><Badge variant="light" color={situacao(c).cor}>{situacao(c).rotulo}</Badge></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        {fatia.length === 0 && <Text className="vazio-tabela">Nenhum contrato com esses filtros.</Text>}
      </Card>
      {paginas > 1 && <Pagination value={atual} onChange={setPagina} total={paginas} />}
    </Stack>
  );
}
