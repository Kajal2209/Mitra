// The landing page's drawings: folders as a landscape, and documents that fly off as paper birds.

/** A folder seen from the front, running down past the bottom of the picture. `tab` is where its tab starts. */
function Folder({ x, y, w, tab, fill, turn = 0 }: { x: number; y: number; w: number; tab: number; fill: string; turn?: number }) {
  const end = tab + Math.min(130, w * 0.42);
  return <path fill={fill} transform={`translate(${x} ${y}) rotate(${turn})`} d={`M0 700V16Q0 0 16 0H${tab}C${tab + 14} 0 ${tab + 8} -32 ${tab + 26} -32H${end - 26}C${end - 8} -32 ${end - 14} 0 ${end} 0H${w - 16}Q${w} 0 ${w} 16V700Z`} />;
}
function Sheet({ x, y, turn = 0, mark = false }: { x: number; y: number; turn?: number; mark?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <path fill="#fff" d="M0 0H104L132 28V240H0Z" /><path fill="#e9ccd4" d="M104 0L132 28H104Z" />
      <path stroke="#e3c3cc" strokeWidth="6" strokeLinecap="round" d="M18 30H78M18 78H112M18 98H96" />
      <path stroke={mark ? "#ffd15c" : "#e3c3cc"} strokeWidth={mark ? 13 : 6} strokeLinecap="round" d="M18 54H106" />
    </g>
  );
}
function Bird({ x, y, size = 1, flip = false, className }: { x: number; y: number; size?: number; flip?: boolean; className: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -size : size} ${size})`}><g className={className}>
      <path fill="#e9ccd4" d="M-6 4L-44 -34L18 -6Z" /><path fill="#fff" d="M-56 14L18 -6L30 12L-6 20Z" /><path fill="#f3dbe1" d="M18 -6L44 -18L30 12Z" /><path className="wing" fill="#fff" d="M-8 6L6 -56L24 0Z" />
    </g></g>
  );
}
/** A stem with pairs of leaves. */
function Sprig({ x, y, size = 1, turn = 0, fill }: { x: number; y: number; size?: number; turn?: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`} fill={fill}>
      <path d="M-3 0Q-8 -80 0 -150Q3 -80 4 0Z" />
      {[-30, -62, -94, -122].map((up, n) => <g key={up} transform={`translate(-1 ${up}) scale(${1 - n * 0.16})`}><path d="M0 0Q14 -34 56 -36Q42 4 0 0Z" /><path d="M0 0Q-14 -34 -56 -36Q-42 4 0 0Z" /></g>)}
      <path d="M0 -128Q-16 -156 0 -186Q16 -156 0 -128Z" />
    </g>
  );
}

/** Behind the first screen: the same folders, faint in the dark. */
export function Dusk() {
  return (
    <svg className="dusk" viewBox="0 0 1440 700" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g className="far"><Folder x={-60} y={330} w={420} tab={40} fill="#541a3b" turn={-4} /><Folder x={300} y={420} w={380} tab={200} fill="#571c3e" turn={3} /><Folder x={1040} y={210} w={460} tab={250} fill="#541a3b" turn={4} /></g>
      <g className="near"><Folder x={-120} y={540} w={460} tab={250} fill="#602247" turn={3} /><Folder x={330} y={590} w={420} tab={60} fill="#5c2043" turn={-2} /></g>
      <Bird x={590} y={160} size={0.62} className="bird one" /><Bird x={690} y={122} size={0.4} className="bird two" />
    </svg>
  );
}

/** The bottom of the page. Its sky is the footer's own colour, and the nearest ground reaches the last pixel. */
export function Hillside() {
  return (
    <svg className="hillside" viewBox="0 0 1440 640" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <g className="far">
        <Folder x={-40} y={300} w={330} tab={150} fill="#fbb0a9" turn={-3} /><Folder x={1130} y={270} w={360} tab={50} fill="#fbb0a9" turn={3} />
        <Folder x={210} y={250} w={310} tab={40} fill="#f8a5ae" turn={2} /><Folder x={890} y={240} w={330} tab={170} fill="#f8a5ae" turn={-2} />
        <Folder x={480} y={290} w={450} tab={250} fill="#fbb0a9" />
      </g>
      <Bird x={300} y={150} size={0.9} className="bird one" /><Bird x={890} y={150} size={1.05} flip className="bird two" /><Bird x={700} y={96} size={0.55} className="bird three" />
      <g className="word"><text x="720" y="500" textAnchor="middle">Mitra</text>
        <g className="cat" fill="#4a1433">
          <path className="tail" d="M30 -10C74 -4 92 -30 82 -58C78 -72 62 -72 62 -60C64 -44 58 -28 24 -26Z" />
          <path d="M-40 6C-52 -44 -36 -82 -20 -98H20C36 -82 52 -44 40 6Z" /><path d="M-32 -118C-34 -134 -34 -152 -30 -164L-12 -146H12L30 -164C34 -152 34 -134 32 -118C30 -98 14 -90 0 -90C-14 -90 -30 -98 -32 -118Z" /><path fill="#ffc2a8" d="M-21 -96Q0 -86 21 -96L23 -88Q0 -77 -23 -88Z" />
        </g>
      </g>
      <g className="middle">
        <Sheet x={150} y={350} turn={-9} mark /><Sheet x={1190} y={330} turn={8} /><g className="wide"><Sheet x={905} y={432} turn={5} mark /></g>
        <Folder x={-70} y={430} w={400} tab={210} fill="#a9e3dd" turn={2} /><Folder x={1080} y={420} w={430} tab={60} fill="#c9c3f5" turn={-3} />
        <Folder x={300} y={470} w={400} tab={36} fill="#ffe08a" turn={-1.5} /><Folder x={690} y={476} w={420} tab={240} fill="#f6b3cd" turn={1.5} />
      </g>
      <g className="near">
        <Sprig x={96} y={590} size={1.1} turn={-8} fill="#6b2a4f" /><Sprig x={1330} y={590} size={1.25} turn={9} fill="#6b2a4f" /><Sprig x={905} y={612} size={0.8} turn={7} fill="#6b2a4f" />
        <path fill="#4a1433" d="M0 566C120 520 250 536 380 566S640 604 760 572S1010 520 1140 540S1350 584 1440 548V700H0Z" />
        <Sprig x={190} y={610} size={0.72} turn={10} fill="#4a1433" /><Sprig x={560} y={606} size={0.62} turn={-10} fill="#4a1433" /><Sprig x={1230} y={600} size={0.85} turn={-6} fill="#4a1433" /><Sprig x={800} y={606} size={0.5} turn={4} fill="#4a1433" />
      </g>
    </svg>
  );
}
