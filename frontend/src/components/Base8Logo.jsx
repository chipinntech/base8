export default function Base8Logo({ size = 36, theme = 'light', className = '' }) {
  const src = theme === 'dark' ? '/base_logo_white.png' : '/base_logo_green.png';
  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <img
        src={src}
        alt="Base 8"
        style={{ height: size, width: 'auto' }}
        className="object-contain block shrink-0"
      />
      <span
        className={`font-black uppercase tracking-tighter text-[22px] leading-none italic flex items-center ${
          theme === 'dark' ? 'text-white' : 'text-black'
        }`}
      >
        <span>BASE</span>
        <span
          className={`ml-1 font-black ${
            theme === 'dark'
              ? 'text-[#84CC16] drop-shadow-[0_0_12px_rgba(132,204,22,0.6)]'
              : 'text-[#65A30D] drop-shadow-[0_1px_2px_rgba(0,0,0,0.1)]'
          }`}
        >
          8
        </span>
      </span>
    </div>
  );
}
