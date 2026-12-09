/** Gráfico decorativo: cuadrados redondeados huecos, rotados, con destellos de luz espectral. */
export default function Lattice({ className = "" }: { className?: string }) {
  const squares = [
    { s: 150, r: 12, o: 0.9 },
    { s: 190, r: 27, o: 0.55 },
    { s: 230, r: 41, o: 0.35 },
    { s: 270, r: 57, o: 0.2 },
  ];
  return (
    <svg className={`lattice ${className}`} viewBox="-160 -160 320 320" aria-hidden>
      <defs>
        <linearGradient id="solar" x1="0" x2="1" y1="0" y2="0">
          <stop offset="15%" stopColor="#ffb931" />
          <stop offset="30%" stopColor="#ffffff" />
          <stop offset="40%" stopColor="#ffffff" />
          <stop offset="50%" stopColor="#2e73fc" />
        </linearGradient>
        <filter id="lattice-blur">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <g filter="url(#lattice-blur)" opacity="0.5">
        {squares.slice(0, 2).map((q) => (
          <rect
            key={`b${q.s}`}
            x={-q.s / 2}
            y={-q.s / 2}
            width={q.s}
            height={q.s}
            rx="18"
            transform={`rotate(${q.r})`}
            fill="none"
            stroke="#fafafa"
            strokeWidth="2"
          />
        ))}
      </g>
      {squares.map((q, i) => (
        <rect
          key={q.s}
          className={`lattice-sq lattice-sq-${i}`}
          x={-q.s / 2}
          y={-q.s / 2}
          width={q.s}
          height={q.s}
          rx={i % 2 ? 20 : 12}
          transform={`rotate(${q.r})`}
          fill="none"
          stroke={i === 1 ? "url(#solar)" : "#fafafa"}
          strokeOpacity={q.o}
          strokeWidth={i === 1 ? 1.6 : 1}
        />
      ))}
    </svg>
  );
}
