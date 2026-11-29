export default function ConversionFunnelGraphic({ theme = 'light' }) {
  const isDark = theme === 'dark';
  const stages = [
    {
      id: 'reach',
      label: 'Awareness & Reach',
      metric: '1,000+ Views',
      sub: 'Meta Andromeda + Niche Groups',
      topPath: 'M 40,28 Q 180,44 320,28 L 296,88 Q 180,100 64,88 Z',
      foldPath: 'M 64,88 Q 180,100 296,88 L 274,108 Q 180,118 86,108 Z',
      rimPath: 'M 40,28 Q 180,12 320,28 Q 180,44 40,28 Z',
      fill: '#334155',
      shade: '#1e293b',
      dotX: 306,
      dotY: 62,
      lineEnd: 356,
    },
    {
      id: 'clicks',
      label: 'Warm Group Clicks',
      metric: '380+ Clicks',
      sub: 'Tracked /go Links + Meta Pixel',
      topPath: 'M 64,104 Q 180,118 296,104 L 274,160 Q 180,172 86,160 Z',
      foldPath: 'M 86,160 Q 180,172 274,160 L 254,178 Q 180,188 106,178 Z',
      fill: '#0284c7',
      shade: '#0369a1',
      dotX: 284,
      dotY: 136,
      lineEnd: 356,
    },
    {
      id: 'funnel',
      label: 'Mobile Offer Page',
      metric: 'GHS + MoMo Trust',
      sub: 'Fast loading, zero friction',
      topPath: 'M 86,174 Q 180,186 274,174 L 254,228 Q 180,238 106,228 Z',
      foldPath: 'M 106,228 Q 180,238 254,228 L 236,245 Q 180,254 124,245 Z',
      fill: '#0d9488',
      shade: '#0f766e',
      dotX: 263,
      dotY: 204,
      lineEnd: 356,
    },
    {
      id: 'orders',
      label: 'WhatsApp Orders',
      metric: '3x Higher Leads',
      sub: '1-Tap Checkout + Retargeting',
      topPath: 'M 106,242 Q 180,252 254,242 L 236,294 Q 180,304 124,294 Z',
      foldPath: '',
      fill: '#10b981',
      shade: '#059669',
      dotX: 244,
      dotY: 270,
      lineEnd: 356,
    },
  ];

  return (
    <div
      className={`rounded-3xl p-5 sm:p-7 shadow-xs ${
        isDark
          ? 'bg-[#141A21] border border-white/10 text-white shadow-2xl'
          : 'bg-white border border-slate-200'
      }`}
    >
      <div className="flex items-center justify-between mb-3">
        <span
          className={`text-[11px] font-semibold uppercase tracking-wider ${
            isDark ? 'text-[#84CC16]' : 'text-emerald-600'
          }`}
        >
          Base 8 Conversion Funnel
        </span>
        <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-400'}`}>
          4-Stage Flow
        </span>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox="0 0 560 320"
          className="w-full h-auto min-w-[420px]"
          role="img"
          aria-label="4-stage Base 8 conversion funnel"
        >
          <defs>
            <linearGradient id="funnelFold" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#94a3b8" />
            </linearGradient>
          </defs>

          {stages.map((s) => (
            <g key={s.id}>
              {/* Underside 3D ribbon fold */}
              {s.foldPath && <path d={s.foldPath} fill="url(#funnelFold)" opacity="0.85" />}

              {/* Top rim on first stage */}
              {s.rimPath && (
                <path
                  d={s.rimPath}
                  fill={isDark ? '#334155' : '#e2e8f0'}
                  stroke={isDark ? '#475569' : '#cbd5e1'}
                  strokeWidth="1.5"
                />
              )}

              {/* Main curved trapezoid body */}
              <path d={s.topPath} fill={s.fill} />

              {/* Subtle diagonal highlight/shadow for 3D depth */}
              <path
                d={s.topPath}
                fill={s.shade}
                opacity="0.22"
                style={{ clipPath: 'polygon(52% 0, 100% 0, 100% 100%, 35% 100%)' }}
              />

              {/* Connector line */}
              <line
                x1={s.dotX}
                y1={s.dotY}
                x2={s.lineEnd}
                y2={s.dotY}
                stroke={s.fill}
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {/* Circular callout node */}
              <circle
                cx={s.dotX}
                cy={s.dotY}
                r="9"
                fill={s.fill}
                stroke={isDark ? '#0A0D10' : '#ffffff'}
                strokeWidth="3.5"
              />

              {/* Right-side label text */}
              <text
                x={s.lineEnd + 12}
                y={s.dotY - 5}
                fill={isDark ? '#ffffff' : '#0f172a'}
                fontSize="13.5"
                fontWeight="700"
                fontFamily="Inter, system-ui, sans-serif"
              >
                {s.label}
              </text>
              <text
                x={s.lineEnd + 12}
                y={s.dotY + 12}
                fill={isDark ? '#94a3b8' : '#64748b'}
                fontSize="11.5"
                fontWeight="500"
                fontFamily="Inter, system-ui, sans-serif"
              >
                {s.metric} · {s.sub}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
