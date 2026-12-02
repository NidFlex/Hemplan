import type { Item } from '../domain/types';

const glyph = {
  room: '#111b2a',
  water: '#56c9d8',
  glass: '#43b9d1',
  vent: '#a4d17c',
  route: '#d7854c',
  node: '#5d8fff',
};

export function itemSymbol(item: Item, fill: string, stroke: string) {
  const { w, h } = item;
  const kind = item.kind;
  const base = <rect width={w} height={h} rx="0.03" fill={fill} fillOpacity=".94" stroke={stroke} strokeWidth="0.02" />;
  switch (kind) {
    case 'bed':
    case 'mattress':
      return (<>{base}<rect x="0.06" y={h - 0.48} width={Math.max(0.05, w - 0.12)} height="0.42" rx="0.08" fill="#d8cdb6" stroke={stroke} strokeWidth="0.014" /></>);
    case 'wc': {
      const tank = Math.max(0.12, h * 0.28);
      return (
        <>
          <rect width={w} height={tank} rx="0.03" fill={fill} stroke={stroke} strokeWidth="0.02" />
          <ellipse cx={w / 2} cy={tank + (h - tank) * 0.55} rx={w * 0.38} ry={(h - tank) * 0.42} fill={glyph.room} stroke={stroke} strokeWidth="0.02" />
        </>
      );
    }
    case 'basin':
    case 'bidet':
      return (<>{base}<ellipse cx={w / 2} cy={h * 0.55} rx={w * 0.4} ry={h * 0.36} fill={glyph.room} stroke={glyph.water} strokeWidth="0.02" /></>);
    case 'sink':
      return (<>{base}<rect x={w * 0.08} y={h * 0.15} width={w * 0.84} height={h * 0.72} rx="0.05" fill={glyph.room} stroke={glyph.water} strokeWidth="0.02" /></>);
    case 'tub':
      return (
        <>
          <rect width={w} height={h} rx={Math.min(w, h) * 0.15} fill="#dde3ec" stroke={stroke} strokeWidth="0.022" />
          <rect x={w * 0.08} y={h * 0.1} width={w * 0.84} height={h * 0.8} rx={Math.min(w, h) * 0.12} fill={glyph.glass} fillOpacity=".3" stroke={glyph.water} strokeWidth="0.014" />
        </>
      );
    case 'shower':
      return (
        <>
          <rect width={w} height={h} rx="0.04" fill={glyph.glass} fillOpacity=".25" stroke={glyph.water} strokeWidth="0.022" />
          <circle cx={w / 2} cy={h / 2} r={Math.min(w, h) * 0.25} fill={glyph.room} fillOpacity=".6" stroke={glyph.water} strokeWidth="0.014" />
        </>
      );
    case 'washer':
    case 'dryer':
      return (
        <>
          {base}
          <circle cx={w / 2} cy={h * 0.58} r={Math.min(w, h) * 0.3} fill={glyph.room} stroke={stroke} strokeWidth="0.02" />
          <circle cx={w * 0.15} cy={h * 0.11} r={Math.min(w, h) * 0.045} fill={glyph.vent} />
        </>
      );
    case 'dw':
      return (<>{base}<line x1={w * 0.1} y1={h * 0.15} x2={w * 0.9} y2={h * 0.15} stroke={stroke} strokeWidth="0.03" /></>);
    case 'cooktop':
      return (
        <>
          {base}
          {[[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]].map(([cx, cy], index) => (
            <circle key={index} cx={w * cx} cy={h * cy} r={Math.min(w, h) * 0.15} fill="none" stroke={glyph.route} strokeWidth="0.02" />
          ))}
        </>
      );
    case 'oven':
    case 'mw':
      return (<>{base}<rect x={w * 0.12} y={h * 0.28} width={w * 0.76} height={h * 0.58} fill="#101825" fillOpacity=".55" stroke={stroke} strokeWidth="0.014" /></>);
    case 'hood':
      return (<>{base}{[0, 1, 2].map(index => <line key={index} x1={w * 0.2} y1={h * (0.3 + index * 0.2)} x2={w * 0.8} y2={h * (0.3 + index * 0.2)} stroke={glyph.vent} strokeWidth="0.016" />)}</>);
    case 'fridge':
      return (
        <>
          {base}
          <line x1={w - 0.05} y1="0.08" x2={w - 0.05} y2={h - 0.08} stroke={stroke} strokeWidth="0.035" />
          <line x1="0.06" y1={h * 0.35} x2={w - 0.06} y2={h * 0.35} stroke={stroke} strokeWidth="0.014" />
        </>
      );
    case 'commode':
      return (<>{base}{[0, 1, 2].map(index => <rect key={index} x={w * 0.06} y={h * (0.08 + index * 0.3)} width={w * 0.88} height={h * 0.24} rx="0.01" fill="none" stroke={stroke} strokeWidth="0.014" />)}</>);
    case 'desk':
      return (<>{base}{w >= h && <rect x={w / 2 - 0.42} y="0.08" width="0.56" height="0.06" fill="#8fa0bd" />}</>);
    case 'sofa': {
      const back = Math.min(item.back ?? 0.22, w * 0.45);
      return (
        <>
          <rect width={w} height={h} rx="0.08" fill={fill} fillOpacity=".94" stroke={stroke} strokeWidth="0.02" />
          <rect x="0.02" y="0.06" width={back} height={Math.max(0.05, h - 0.12)} rx="0.06" fill={fill} stroke={stroke} strokeWidth="0.02" />
        </>
      );
    }
    case 'wardrobe':
    case 'cab':
      return (<>{base}{w > h ? <line x1="0.1" y1={h / 2} x2={w - 0.1} y2={h / 2} stroke={stroke} strokeWidth="0.03" /> : <line x1={w / 2} y1="0.1" x2={w / 2} y2={h - 0.1} stroke={stroke} strokeWidth="0.03" />}</>);
    case 'chair':
    case 'stool':
    case 'plant':
    case 'robot':
    case 'alice':
    case 'lamp': {
      const radius = Math.min(w, h) / 2;
      return (
        <>
          <circle cx={w / 2} cy={h / 2} r={radius} fill={fill} fillOpacity=".85" stroke={stroke} strokeWidth="0.02" />
          {(kind === 'robot' || kind === 'alice') && <circle cx={w / 2} cy={h / 2} r={radius * 0.3} fill={glyph.water} />}
        </>
      );
    }
    case 'screen':
    case 'tvset':
      return <rect width={w} height={h} fill="#101825" fillOpacity=".9" stroke={glyph.node} strokeWidth="0.03" />;
    case 'rug':
      return <rect width={w} height={h} rx="0.06" fill={fill} fillOpacity=".5" stroke={stroke} strokeWidth="0.016" strokeDasharray=".08 .06" />;
    case 'ac':
      return (
        <>
          <rect width={w} height={h} rx="0.05" fill="#dde3ec" fillOpacity=".96" stroke={stroke} strokeWidth="0.02" />
          <line x1={w * 0.1} y1={h * 0.7} x2={w * 0.9} y2={h * 0.7} stroke={glyph.water} strokeWidth="0.02" />
        </>
      );
    case 'boiler':
      return (
        <>
          <rect width={w} height={h} rx={Math.min(w, h) * 0.2} fill="#dde3ec" stroke={stroke} strokeWidth="0.022" />
          <circle cx={w / 2} cy={h * 0.35} r={Math.min(w, h) * 0.15} fill="none" stroke="#e18a64" strokeWidth="0.015" />
        </>
      );
    case 'towel':
      return (<>{base}{[0, 1, 2, 3].map(index => <line key={index} x1={w * 0.1} y1={h * (0.2 + index * 0.2)} x2={w * 0.9} y2={h * (0.2 + index * 0.2)} stroke="#e18a64" strokeWidth="0.018" />)}</>);
    case 'stairs':
      return (
        <>
          {base}
          {Array.from({ length: 8 }, (_, index) => (
            <line key={index} x1={w * 0.06} y1={h * (index + 1) / 9} x2={w * 0.94} y2={h * (index + 1) / 9} stroke={stroke} strokeWidth="0.02" />
          ))}
          <line x1={w / 2} y1={h * 0.08} x2={w / 2} y2={h * 0.92} stroke={stroke} strokeWidth="0.016" strokeDasharray=".06 .05" />
        </>
      );
    default:
      return base;
  }
}