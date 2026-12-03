import { Alert, Button, Card, Grid, Group, SimpleGrid, Stack, Textarea } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../../shared/api/cliente";
import { consultaDasPoliticas } from "../../shared/api/consultas";
import { moeda, numero, percentual } from "../../shared/lib/formato";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Campo } from "../../shared/ui/Campo";
import { Falha } from "../../shared/ui/Estados";
import { Grafico } from "../../shared/ui/Grafico";
import { Kpi } from "../../shared/ui/Kpi";

interface Resultado {
  contratos: number;
  receita_vigente: string;
  receita_alvo: string;
  receita_ciclo_1: string;
  fracao_no_piso: string;
  fracao_no_teto: string;
  fracao_congelados: string;
  fracao_gatilho: string;
  ciclos_mediana: number;
  ciclos_maximo: number;
}
type Documento = Record<string, unknown>;

function lerDocumento(texto: string): Documento | null {
  try {
    return JSON.parse(texto) as Documento;
  } catch {
    return null;
  }
}

function tarifaDo(documento: Documento | null): unknown {
  return (documento?.tarifa_hora_padrao as { valor?: unknown } | undefined)?.valor;
}

export function Laboratorio({ referencia }: { referencia: string }) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [resultado, setResultado] = useState<(Resultado & { tarifa: unknown }) | null>(null);
  const { data, isError } = useQuery(consultaDasPoliticas());

  // Preenche uma vez: política que chega depois não pode apagar o que a pessoa já editou.
  useEffect(() => {
    const inicial = data?.[0];
    if (inicial) setTexto((atual) => atual || JSON.stringify(inicial.documento, null, 2));
  }, [data]);

  function documentoValido(): Documento | null {
    setErro(null);
    const documento = lerDocumento(texto);
    if (documento === null) setErro("O documento não é um JSON válido.");
    return documento;
  }

  async function simular() {
    const documento = documentoValido();
    if (documento === null) return;
    const { data: corpo } = await api.POST("/api/v1/laboratorio/simulacoes", {
      body: { documento, referencia },
    });
    if (!corpo) return setErro("A simulação falhou. Confira o documento.");
    setResultado({ ...(corpo as unknown as Resultado), tarifa: tarifaDo(documento) });
  }

  async function guardar() {
    const documento = documentoValido();
    if (documento === null) return;
    const { data: corpo } = await api.POST("/api/v1/politicas", { body: { documento } });
    if (!corpo) return setErro("O rascunho foi recusado. Confira o documento.");
    setAviso(`Rascunho v${corpo.versao} guardado`);
  }

  return (
    <Stack gap="lg">
      <Cabecalho
        titulo="Laboratório"
        descricao="Edite uma versão da política e veja o efeito na carteira antes de guardá-la como rascunho."
      />
      {isError && <Falha>Não foi possível carregar as políticas.</Falha>}
      {erro && <Falha>{erro}</Falha>}
      {aviso && <Alert color="musgo" variant="light">{aviso}</Alert>}
      <Grid gap="lg">
        <Grid.Col span={{ base: 12, lg: 5 }}>
          <Card>
            <Textarea
              className="editor" label="Documento da política" rows={22} spellCheck={false}
              value={texto} onChange={(e) => setTexto(e.target.value)}
            />
            <Group mt="md">
              <Button onClick={() => void simular()}>Simular</Button>
              <Button variant="default" onClick={() => void guardar()}>Guardar rascunho</Button>
            </Group>
          </Card>
        </Grid.Col>
        <Grid.Col span={{ base: 12, lg: 7 }}>
          {resultado ? (
            <Card data-testid="resultado">
              <SimpleGrid className="livro" cols={{ base: 1, sm: 3 }}>
                <Kpi rotulo="Receita vigente" valor={moeda(resultado.receita_vigente)} />
                <Kpi rotulo="Receita no ciclo 1" valor={moeda(resultado.receita_ciclo_1)} />
                <Kpi rotulo="Receita no alvo" valor={moeda(resultado.receita_alvo)} cor="musgo" />
              </SimpleGrid>
              <Grafico
                opcao={{
                  grid: { left: 70, right: 16, top: 24, bottom: 28 },
                  xAxis: { type: "category", data: ["Vigente", "Ciclo 1", "Alvo"] },
                  yAxis: { type: "value" },
                  series: [{ type: "bar", barWidth: "40%", data: [resultado.receita_vigente, resultado.receita_ciclo_1, resultado.receita_alvo].map(Number) }],
                }}
              />
              <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="md" verticalSpacing="sm">
                <Campo rotulo="Contratos" valor={resultado.contratos} />
                <Campo rotulo="τ da política" valor={numero(resultado.tarifa as string)} />
                <Campo rotulo="No piso" valor={percentual(resultado.fracao_no_piso)} />
                <Campo rotulo="No teto" valor={percentual(resultado.fracao_no_teto)} />
                <Campo rotulo="Congelados" valor={percentual(resultado.fracao_congelados)} />
                <Campo rotulo="Com gatilho" valor={percentual(resultado.fracao_gatilho)} />
                <Campo rotulo="Ciclos até o alvo (mediana)" valor={numero(resultado.ciclos_mediana)} />
                <Campo rotulo="Ciclos até o alvo (máximo)" valor={resultado.ciclos_maximo} />
              </SimpleGrid>
            </Card>
          ) : (
            <div className="vazio">Simule para ver a receita no primeiro ciclo e no alvo, e quantos contratos batem no piso, no teto ou no gatilho.</div>
          )}
        </Grid.Col>
      </Grid>
    </Stack>
  );
}
