import {
  ActionIcon, AppShell, Avatar, Burger, Group, Menu, NativeSelect, NavLink, ScrollArea, Stack, Text,
  useComputedColorScheme, useMantineColorScheme,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { api } from "../shared/api/cliente";
import { consultaDoPainel } from "../shared/api/consultas";
import { limparSessao, useClaims } from "../shared/api/sessao";
import { Marca } from "../shared/ui/Marca";
import { rotuloDaCompetencia, useCompetencia } from "./competencia";
import { Fita } from "./Fita";

interface Item { para: string; rotulo: string }
interface Grupo { titulo: string; itens: Item[] }

function grupos(administra: boolean): Grupo[] {
  return [
    { titulo: "Visão geral", itens: [{ para: "/", rotulo: "Painel" }] },
    { titulo: "Carteira", itens: [{ para: "/clientes", rotulo: "Clientes" }] },
    {
      titulo: "Precificação",
      itens: [
        { para: "/recomendacoes", rotulo: "Recomendações" },
        { para: "/cotacao", rotulo: "Cotação" },
        { para: "/politicas", rotulo: "Políticas" },
        { para: "/laboratorio", rotulo: "Laboratório" },
      ],
    },
    {
      titulo: "Acompanhamento",
      itens: [
        { para: "/acompanhamento", rotulo: "Divergências e alertas" },
        { para: "/provisorios", rotulo: "Provisórios" },
        { para: "/diagnostico", rotulo: "Diagnóstico" },
      ],
    },
    ...(administra
      ? [{ titulo: "Administração", itens: [{ para: "/usuarios", rotulo: "Usuários" }, { para: "/administracao", rotulo: "Conectores" }] }]
      : []),
  ];
}

function IconeDoTema({ escuro }: { escuro: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      {escuro ? (
        <>
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.6v2.2M12 19.3v2.1M4.4 4.6l1.6 1.5M18.1 18l1.5 1.4M2.6 12.2h2.2M19.3 11.9h2.1M4.5 19.5 6 18M18 6l1.6-1.6" />
        </>
      ) : (
        <path d="M19.6 14.8A8 8 0 0 1 9.1 4.3a8.1 8.1 0 1 0 10.5 10.5Z" />
      )}
    </svg>
  );
}

/** Se a competência escolhida não tem honorários, vai para a mais recente que tem. */
function useCompetenciaComDados() {
  const { competencia, definir } = useCompetencia();
  const { data } = useQuery(consultaDoPainel(competencia));
  useEffect(() => {
    if (data && Number(data.receita_mensal) === 0 && data.competencias_com_dados.length > 0) {
      definir(data.competencias_com_dados[0] ?? competencia);
    }
  }, [data, definir, competencia]);
}

export function Moldura() {
  const claims = useClaims();
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const [aberto, { toggle, close }] = useDisclosure();
  const { competencia, definir, opcoes } = useCompetencia();
  const { setColorScheme } = useMantineColorScheme();
  const esquema = useComputedColorScheme("light");
  useCompetenciaComDados();

  const ativo = (para: string) => (para === "/" ? pathname === "/" : pathname.startsWith(para));

  async function sair() {
    await api.POST("/api/v1/auth/sair");
    limparSessao();
    navegar("/entrar");
  }

  return (
    <AppShell header={{ height: 92 }} navbar={{ width: 240, breakpoint: "sm", collapsed: { mobile: !aberto } }} padding="lg">
      <AppShell.Header>
        <Group h={61} px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger opened={aberto} onClick={toggle} hiddenFrom="sm" size="sm" aria-label="Abrir menu" />
            <Group renderRoot={(props) => <Link to="/" {...props} />} gap={8} wrap="nowrap" c="inherit" td="none" aria-label="DynaPrice, início">
              <Marca tamanho={28} />
              <Text component="span" className="marca-nome" visibleFrom="xs">Dyna<span>Price</span></Text>
            </Group>
          </Group>
          <Group gap="sm" wrap="nowrap">
            <NativeSelect
              aria-label="Competência"
              size="xs"
              w={118}
              value={competencia}
              onChange={(e) => definir(e.target.value)}
              data={opcoes.map((c) => ({ value: c, label: rotuloDaCompetencia(c) }))}
            />
            <ActionIcon
              variant="subtle" color="gray" size="lg" aria-label="Alternar tema"
              onClick={() => setColorScheme(esquema === "dark" ? "light" : "dark")}
            >
              <IconeDoTema escuro={esquema === "dark"} />
            </ActionIcon>
            <Menu position="bottom-end" width={220}>
              <Menu.Target>
                <ActionIcon variant="subtle" size="lg" radius="xl" aria-label="Conta"><Avatar size="sm" color="ambar" /></ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>Papéis: {claims?.roles.join(", ") || "—"}</Menu.Label>
                <Menu.Item onClick={() => void sair()}>Sair</Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>
        <Fita />
      </AppShell.Header>
      <AppShell.Navbar p="sm">
        <ScrollArea>
          <Stack gap="md">
            {grupos(Boolean(claims?.roles.includes("administrar"))).map((grupo) => (
              <Stack key={grupo.titulo} gap={2}>
                <Text className="grupo-titulo">{grupo.titulo}</Text>
                {grupo.itens.map((item) => (
                  <NavLink key={item.para} component={Link} to={item.para} label={item.rotulo} active={ativo(item.para)} onClick={close} />
                ))}
              </Stack>
            ))}
          </Stack>
        </ScrollArea>
      </AppShell.Navbar>
      <AppShell.Main><div key={pathname} className="pagina"><Outlet /></div></AppShell.Main>
    </AppShell>
  );
}
