import type { ReactNode } from "react";
import { Marca } from "../../shared/ui/Marca";
import "./folha.css";

function Carimbo() {
  return (
    <svg className="carimbo" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <path id="volta" d="M60 60m-41 0a41 41 0 1 1 82 0a41 41 0 1 1-82 0" />
      </defs>
      <circle cx="60" cy="60" r="55" fill="none" stroke="currentColor" strokeWidth="2.6" strokeDasharray="250 3 40 2 60" />
      <circle cx="60" cy="60" r="30" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <text fontSize="10.5" letterSpacing="2.6" fill="currentColor">
        <textPath href="#volta">UMA PESSOA SEMPRE DECIDE · UMA PESSOA SEMPRE DECIDE ·</textPath>
      </text>
      <path d="M47 61.5l8.6 8.2L74 49.4" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Folha({ children }: { children: ReactNode }) {
  return (
    <div className="folha-de-entrada">
      <aside className="razao">
        <div className="razao-marca">
          <Marca tamanho={42} />
          <span className="marca-nome">Dyna<em>Price</em></span>
        </div>
        <div className="razao-centro">
          <p className="formula">
            P<sup>*</sup> = κ · max(π<sub>r</sub>, τ · H<sub>pad</sub>)
          </p>
          <svg className="seta" viewBox="0 0 60 40" aria-hidden="true">
            <path d="M6 36C10 20 24 9 49 7m-8-5 9 5-7 7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <dl className="notas">
            <dt>π<sub>r</sub></dt><dd>piso do regime tributário</dd>
            <dt>H<sub>pad</sub></dt><dd>horas de esforço por departamento</dd>
            <dt>κ</dt><dd>complexidade do cliente, com teto</dd>
          </dl>
        </div>
        <p className="razao-rodape">O preço acompanha o esforço de cada cliente.</p>
        <Carimbo />
      </aside>
      <main className="entrada">
        <div className="entrada-conteudo">{children}</div>
      </main>
    </div>
  );
}
