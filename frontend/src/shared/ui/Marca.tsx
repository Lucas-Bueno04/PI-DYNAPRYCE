export function Marca({ tamanho }: { tamanho: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 40 40" aria-hidden="true" className="marca">
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="square">
        <path d="M11 16v16M20 10v17M4 36h32" />
        <rect x="8" y="20" width="6" height="8" fill="currentColor" />
        <rect x="17" y="14" width="6" height="9" fill="none" />
      </g>
      <path d="M29 4v17" stroke="var(--ambar)" strokeWidth="2" />
      <rect x="26" y="7" width="6" height="10" fill="var(--ambar)" />
    </svg>
  );
}
