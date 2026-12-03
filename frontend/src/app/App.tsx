import { Route, Routes } from "react-router";
import { Acompanhamento } from "../features/acompanhamento/Acompanhamento";
import { Churn } from "../features/churn/Churn";
import { Entrar } from "../features/auth/Entrar";
import { Guarda } from "../features/auth/Guarda";
import { Redefinir } from "../features/auth/Redefinir";
import { Clientes } from "../features/clientes/Clientes";
import { Ficha } from "../features/clientes/Ficha";
import { Cotacao } from "../features/cotacao/Cotacao";
import { Painel } from "../features/painel/Painel";
import { Recomendacoes } from "../features/recomendacoes/Recomendacoes";
import { Usuarios } from "../features/usuarios/Usuarios";
import { Moldura } from "./Moldura";

export function App() {
  return (
    <Routes>
      <Route path="/entrar" element={<Entrar />} />
      <Route path="/redefinir" element={<Redefinir />} />
      <Route element={<Guarda><Moldura /></Guarda>}>
        <Route path="/" element={<Painel />} />
        <Route path="/clientes" element={<Clientes />} />
        <Route path="/recomendacoes" element={<Recomendacoes />} />
        <Route path="/clientes/:contratoId" element={<Ficha />} />
        <Route path="/churn" element={<Churn />} />
        <Route path="/cotacao" element={<Cotacao />} />
        <Route path="/acompanhamento" element={<Acompanhamento />} />
        <Route path="/usuarios" element={<Guarda papel="administrar"><Usuarios /></Guarda>} />
      </Route>
    </Routes>
  );
}
