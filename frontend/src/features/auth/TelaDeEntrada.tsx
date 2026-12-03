import type { CSSProperties, ReactNode } from "react";
import { Marca } from "../../shared/ui/Marca";
import "./entrada.css";

interface Vela { abertura: number; fechamento: number; maxima: number; minima: number }

const ALTURA = 320;
const ALVO = 236;
const TERMOS = ["MEI", "Simples Nacional", "Lucro Presumido", "Lucro Real", "Preço-alvo", "Tarifa por hora", "Horas-padrão", "Reajuste", "Piso do regime"];

function velas(quantidade: number): Vela[] {
  let semente = 11;
  const acaso = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  let preco = 70;
  return Array.from({ length: quantidade }, () => {
    const abertura = preco;
    preco = Math.min(ALVO - 6, Math.max(24, preco + (acaso() - 0.36) * 30));
    return {
      abertura,
      fechamento: preco,
      maxima: Math.max(abertura, preco) + acaso() * 14,
      minima: Math.min(abertura, preco) - acaso() * 14,
    };
  });
}

const VELAS = velas(44);
const PASSO = 640 / VELAS.length;

function Pregao() {
  return (
    <div className="pregao">
      <svg viewBox={`0 0 640 ${ALTURA}`} preserveAspectRatio="none" aria-hidden="true">
        {[64, 128, 192, 256].map((y) => <line key={y} className="pregao-grade" x1="0" x2="640" y1={y} y2={y} vectorEffect="non-scaling-stroke" />)}
        <line className="pregao-alvo" x1="0" x2="640" y1={ALTURA - ALVO} y2={ALTURA - ALVO} vectorEffect="non-scaling-stroke" />
        {VELAS.map((vela, i) => {
          const x = i * PASSO + PASSO / 2;
          const topo = ALTURA - Math.max(vela.abertura, vela.fechamento);
          const classe = `vela ${vela.fechamento >= vela.abertura ? "sobe" : "desce"}${i === VELAS.length - 1 ? " viva" : ""}`;
          return (
            <g key={x} className={classe} style={{ "--i": i } as CSSProperties}>
              <line x1={x} x2={x} y1={ALTURA - vela.maxima} y2={ALTURA - vela.minima} vectorEffect="non-scaling-stroke" />
              <rect x={x - PASSO * 0.3} width={PASSO * 0.6} y={topo} height={Math.max(2, Math.abs(vela.fechamento - vela.abertura))} />
            </g>
          );
        })}
      </svg>
      <span className="pregao-rotulo" style={{ top: `${((ALTURA - ALVO) / ALTURA) * 100}%` }}>PREÇO-ALVO</span>
    </div>
  );
}

export function TelaDeEntrada({ children }: { children: ReactNode }) {
  return (
    <div className="tela-de-entrada">
      <aside className="vitrine">
        <div className="vitrine-marca">
          <Marca tamanho={34} />
          <span className="marca-nome">Dyna<span>Price</span></span>
        </div>
        <div>
          <h1 className="vitrine-titulo">Cada contrato com seu preço-alvo.</h1>
          <p className="vitrine-texto">O preço acompanha o esforço de cada cliente. Uma pessoa sempre decide o reajuste.</p>
        </div>
        <Pregao />
        <div className="fita" aria-hidden="true">
          <div className="fita-trilho">
            {[...TERMOS, ...TERMOS].map((termo, i) => <span key={`${termo}${i}`} className="fita-item">{termo}</span>)}
          </div>
        </div>
      </aside>
      <main className="entrada">
        <div className="entrada-conteudo">{children}</div>
      </main>
    </div>
  );
}
