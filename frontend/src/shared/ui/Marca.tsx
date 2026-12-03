export function Marca({ tamanho }: { tamanho: number }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 40 40" aria-hidden="true" className="marca">
      <g transform="rotate(-8 20 20)" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12.1 30.4 4.3 20.2l8.8-11.5 21.5.9.8 21.3-18.3.4" />
        <path d="m17.2 25.4 4.6-4.7 3.5 2.6 5.4-7.6" />
      </g>
      <circle cx="11.2" cy="20.6" r="2.3" fill="var(--carimbo)" />
    </svg>
  );
}
