import { Button, Modal, NativeSelect, Stack, TextInput } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useCompetencia } from "../../app/competencia";
import { api } from "../../shared/api/cliente";
import { detalheDoErro } from "../../shared/api/resposta";
import type { components } from "../../shared/api/esquema";
import { paraDecimal } from "../../shared/lib/formato";
import { Falha } from "../../shared/ui/Estados";

type Regime = components["schemas"]["CorpoContrato"]["regime"];

const CODIGO = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const MESES = ["Sem mês definido", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export function NovoCliente({ aoFechar }: { aoFechar: () => void }) {
  const { competencia } = useCompetencia();
  const consultas = useQueryClient();
  const navegar = useNavigate();
  const [contrato, setContrato] = useState("");
  const [empresa, setEmpresa] = useState("");
  const [regime, setRegime] = useState("SN");
  const [valor, setValor] = useState("");
  const [mes, setMes] = useState("0");
  const [desde, setDesde] = useState(competencia);
  const [erro, setErro] = useState<string | null>(null);

  async function cadastrar() {
    const preco = paraDecimal(valor);
    const codigoDaEmpresa = empresa || `E-${contrato}`;
    if (!CODIGO.test(contrato) || !CODIGO.test(codigoDaEmpresa)) {
      return setErro("Os códigos começam por letra e não têm espaços. Não use nome nem CNPJ.");
    }
    if (!preco) return setErro("Informe o valor mensal, por exemplo 450,00.");
    const { response, error } = await api.POST("/api/v1/contratos", {
      body: { contrato_id: contrato, empresa_id: codigoDaEmpresa, regime: regime as Regime, preco, mes_reajuste: Number(mes) || null, desde },
    });
    if (!response.ok) return setErro(detalheDoErro(error, "Não foi possível cadastrar."));
    void consultas.invalidateQueries();
    navegar(`/clientes/${contrato}`);
  }

  return (
    <Modal opened onClose={aoFechar} title="Novo cliente">
      <Stack>
        {erro && <Falha>{erro}</Falha>}
        <TextInput label="Código do contrato" description="Ex.: C0501" value={contrato} onChange={(e) => setContrato(e.target.value)} />
        <TextInput label="Código da empresa" description="Opcional. Se vazio, usa E- seguido do código do contrato" value={empresa}
          onChange={(e) => setEmpresa(e.target.value)} />
        <NativeSelect label="Regime" value={regime} onChange={(e) => setRegime(e.target.value)} data={["MEI", "SN", "LP", "LR"]} />
        <TextInput label="Valor mensal" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} />
        <NativeSelect label="Mês de reajuste" value={mes} onChange={(e) => setMes(e.target.value)}
          data={MESES.map((rotulo, i) => ({ value: String(i), label: rotulo }))} />
        <TextInput label="Cliente desde" description="Competência no formato AAAA-MM" value={desde} onChange={(e) => setDesde(e.target.value)} />
        <Button onClick={() => void cadastrar()}>Cadastrar</Button>
      </Stack>
    </Modal>
  );
}
