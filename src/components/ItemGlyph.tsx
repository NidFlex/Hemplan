import { shade } from '../domain/color';
import type { Item } from '../domain/types';

const glyph = {
  room: '#111b2a',
  water: '#56c9d8',
  glass: '#43b9d1',
  vent: '#a4d17c',
  route: '#d7854c',
  node: '#5d8fff',
  linen: '#e8eef5',
};

// Символы предметов сверху, как в дизайн-альбомах: подушки, подлокотники,
// сервировка, конфорки, смесители — чтобы предмет читался без подписи.
export function itemSymbol(item: Item, fill: string, stroke: string) {
  const { w, h } = item;
  const kind = item.kind;
  const light = shade(fill, 1.22);
  const dark = shade(fill, 0.72);
  const base = <rect width={w} height={h} rx={Math.min(w, h) * 0.08} fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />;

  if (item.poly && item.poly.length >= 3) {
    const points = item.poly.map(point => `${point.x},${point.y}`).join(' ');
    const cx = w / 2;
    const cy = h / 2;
    if (kind === 'sofa' && item.poly.length === 6) {
      const armWidth = item.poly[3].x;
      const armDepth = item.poly[2].y;
      const endDepth = h - armDepth;
      const back = Math.min(item.back ?? 0.2, Math.min(w, h) * 0.22, armWidth * 0.24, armDepth * 0.24, endDepth * 0.24);
      const inset = Math.min(0.06, Math.min(w, h) * 0.08, armWidth * 0.12, armDepth * 0.12, endDepth * 0.12);
      const horizontalSeat = { x: back + inset, y: back + inset, width: w - back * 2 - inset * 2, height: armDepth - back * 2 - inset * 2 };
      const verticalSeat = { x: back + inset, y: armDepth + inset, width: armWidth - back * 2 - inset * 2, height: h - armDepth - back - inset * 2 };
      return (
        <>
          <polygon points={points} fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />
          <rect x="0" y="0" width={w} height={back} rx="0.05" fill={dark} />
          <rect x="0" y="0" width={back} height={h} rx="0.05" fill={dark} />
          <rect x={w - back} y="0" width={back} height={armDepth} rx="0.05" fill={dark} />
          <rect x="0" y={h - back} width={armWidth} height={back} rx="0.05" fill={dark} />
          <rect {...horizontalSeat} rx="0.06" fill={light} stroke={stroke} strokeWidth="0.012" />
          <line x1={horizontalSeat.x + horizontalSeat.width / 2} y1={horizontalSeat.y + 0.03} x2={horizontalSeat.x + horizontalSeat.width / 2} y2={horizontalSeat.y + horizontalSeat.height - 0.03} stroke={stroke} strokeWidth="0.014" />
          <rect {...verticalSeat} rx="0.06" fill={light} stroke={stroke} strokeWidth="0.012" />
          <line x1={verticalSeat.x + 0.03} y1={verticalSeat.y + verticalSeat.height / 2} x2={verticalSeat.x + verticalSeat.width - 0.03} y2={verticalSeat.y + verticalSeat.height / 2} stroke={stroke} strokeWidth="0.014" />
        </>
      );
    }
    if (kind === 'sofa' && item.poly.length === 8) {
      const leftArm = item.poly[5].x;
      const openingY = item.poly[4].y;
      const armDepth = h - openingY;
      const back = Math.min(item.back ?? 0.2, Math.min(w, h) * 0.2, leftArm * 0.24, armDepth * 0.24, openingY * 0.24);
      const inset = Math.min(0.06, Math.min(w, h) * 0.08, leftArm * 0.12, armDepth * 0.12, openingY * 0.12);
      const seatY = back + inset;
      const centerSeat = { x: leftArm + back + inset, y: seatY, width: w - leftArm * 2 - back * 2 - inset * 2, height: openingY - seatY - inset };
      const armSeat = { y: openingY + inset, height: armDepth - back - inset * 2 };
      return (
        <>
          <polygon points={points} fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />
          <rect x="0" y="0" width={w} height={back} rx="0.05" fill={dark} />
          <rect x="0" y={back} width={back} height={h - back} rx="0.05" fill={dark} />
          <rect x={w - back} y={back} width={back} height={h - back} rx="0.05" fill={dark} />
          <rect {...centerSeat} rx="0.06" fill={light} stroke={stroke} strokeWidth="0.012" />
          <rect x={back + inset} {...armSeat} width={leftArm - back - inset * 2} rx="0.06" fill={light} stroke={stroke} strokeWidth="0.012" />
          <rect x={w - leftArm + inset} {...armSeat} width={leftArm - back - inset * 2} rx="0.06" fill={light} stroke={stroke} strokeWidth="0.012" />
        </>
      );
    }
    if (kind === 'tub') {
      return (
        <>
          <polygon points={points} fill={glyph.linen} stroke={stroke} strokeWidth="0.022" />
          <ellipse cx={cx} cy={cy} rx={w * 0.43} ry={h * 0.37} fill={glyph.glass} fillOpacity=".3" stroke={glyph.water} strokeWidth="0.018" />
          <ellipse cx={cx} cy={cy} rx={w * 0.37} ry={h * 0.3} fill="none" stroke={glyph.water} strokeWidth="0.012" />
          <circle cx={w * 0.78} cy={cy} r={Math.min(w, h) * 0.045} fill={stroke} />
        </>
      );
    }
    if (kind === 'counter' && item.poly.length === 7) {
      const runDepth = item.poly[2].y;
      const returnX = item.poly[4].x;
      const moduleCount = 4;
      return (
        <>
          <polygon points={points} fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />
          <line x1="0.04" y1={runDepth} x2={returnX} y2={runDepth} stroke={stroke} strokeWidth="0.018" />
          {Array.from({ length: moduleCount - 1 }, (_, index) => {
            const x = returnX * (index + 1) / moduleCount;
            return <line key={`run-${index}`} x1={x} y1="0.06" x2={x} y2={runDepth - 0.04} stroke={stroke} strokeWidth="0.014" />;
          })}
          <line x1={returnX} y1={runDepth + 0.04} x2={returnX} y2={h - 0.04} stroke={stroke} strokeWidth="0.018" />
          <line x1={returnX + (w - returnX) / 2} y1={runDepth + 0.04} x2={returnX + (w - returnX) / 2} y2={h - 0.04} stroke={stroke} strokeWidth="0.014" />
        </>
      );
    }
    if ((kind === 'wardrobe' || kind === 'cab') && item.poly.length === 13) {
      return (
        <>
          <polygon points={points} fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />
          <polygon points={points} fill="none" stroke={light} strokeWidth="0.012" transform={`translate(${cx * 0.06} ${cy * 0.06}) scale(0.94)`} />
          <line x1={w * 0.48} y1={h * 0.08} x2={w * 0.48} y2={h * 0.92} stroke={stroke} strokeWidth="0.016" />
          <circle cx={w * 0.43} cy={cy} r={Math.min(w, h) * 0.03} fill={stroke} />
          <circle cx={w * 0.53} cy={cy} r={Math.min(w, h) * 0.03} fill={stroke} />
        </>
      );
    }
    const plates = kind === 'desk' || kind === 'coffee'
      ? [0, 1, 2, 3, 4, 5].map(index => {
        const angle = index / 6 * Math.PI * 2;
        return <circle key={index} cx={cx + Math.cos(angle) * w * 0.3} cy={cy + Math.sin(angle) * h * 0.3} r={Math.min(w, h) * 0.09} fill={glyph.linen} stroke={stroke} strokeWidth="0.012" />;
      })
      : null;
    return (
      <>
        <polygon points={points} fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />
        <polygon points={points} fill="none" stroke={light} strokeWidth="0.012" transform={`translate(${cx * 0.06} ${cy * 0.06}) scale(0.94)`} />
        {plates}
      </>
    );
  }

  switch (kind) {
    case 'bed':
    case 'mattress':
      return (
        <>
          <rect width={w} height={h} rx="0.04" fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />
          <rect x="0" y="0" width={w} height={h * 0.1} rx="0.03" fill={dark} />
          <rect x={w * 0.08} y={h * 0.14} width={w * 0.36} height={h * 0.16} rx="0.05" fill={glyph.linen} stroke={stroke} strokeWidth="0.012" />
          <rect x={w * 0.56} y={h * 0.14} width={w * 0.36} height={h * 0.16} rx="0.05" fill={glyph.linen} stroke={stroke} strokeWidth="0.012" />
          <rect x={w * 0.04} y={h * 0.36} width={w * 0.92} height={h * 0.6} rx="0.05" fill={light} stroke={stroke} strokeWidth="0.012" />
          <line x1={w * 0.04} y1={h * 0.46} x2={w * 0.96} y2={h * 0.46} stroke={stroke} strokeWidth="0.012" />
        </>
      );
    case 'sofa': {
      const horizontal = w >= h;
      const back = Math.min(item.back ?? 0.22, horizontal ? h * 0.3 : w * 0.3);
      const cushions = horizontal ? 3 : 2;
      return (
        <>
          <rect width={w} height={h} rx="0.07" fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />
          {horizontal
            ? <rect x="0" y="0" width={w} height={back} rx="0.05" fill={dark} />
            : <rect x="0" y="0" width={back} height={h} rx="0.05" fill={dark} />}
          {horizontal
            ? <>
              <rect x="0" y="0" width={w * 0.1} height={h} rx="0.05" fill={dark} />
              <rect x={w * 0.9} y="0" width={w * 0.1} height={h} rx="0.05" fill={dark} />
              {Array.from({ length: cushions - 1 }, (_, index) => (
                <line key={index} x1={w * (index + 1) / cushions} y1={back} x2={w * (index + 1) / cushions} y2={h * 0.92} stroke={stroke} strokeWidth="0.014" />
              ))}
              <rect x={w * 0.12} y={back * 1.1} width={w * 0.76} height={h - back * 1.3} rx="0.05" fill={light} fillOpacity=".7" />
            </>
            : <>
              <rect x="0" y="0" width={w} height={h * 0.08} rx="0.05" fill={dark} />
              <rect x="0" y={h * 0.92} width={w} height={h * 0.08} rx="0.05" fill={dark} />
              {Array.from({ length: cushions - 1 }, (_, index) => (
                <line key={index} x1={back} y1={h * (index + 1) / cushions} x2={w * 0.92} y2={h * (index + 1) / cushions} stroke={stroke} strokeWidth="0.014" />
              ))}
              <rect x={back * 1.1} y={h * 0.1} width={w - back * 1.3} height={h * 0.8} rx="0.05" fill={light} fillOpacity=".7" />
            </>}
        </>
      );
    }
    case 'chair':
      return (
        <>
          <rect width={w} height={h} rx={Math.min(w, h) * 0.18} fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />
          <rect x="0" y="0" width={w} height={h * 0.2} rx="0.05" fill={dark} />
          <rect x="0" y="0" width={w * 0.14} height={h} rx="0.05" fill={dark} />
          <rect x={w * 0.86} y="0" width={w * 0.14} height={h} rx="0.05" fill={dark} />
          <rect x={w * 0.18} y={h * 0.26} width={w * 0.64} height={h * 0.62} rx="0.06" fill={light} stroke={stroke} strokeWidth="0.012" />
        </>
      );
    case 'stool':
      return (
        <>
          <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />
          <ellipse cx={w / 2} cy={h / 2} rx={w * 0.3} ry={h * 0.3} fill={light} stroke={stroke} strokeWidth="0.012" />
        </>
      );
    case 'desk':
      return (
        <>
          {base}
          <rect x={w * 0.12} y={h * 0.16} width={w * 0.3} height={h * 0.24} rx="0.02" fill={glyph.linen} stroke={stroke} strokeWidth="0.012" />
          <rect x={w * 0.55} y={h * 0.5} width={w * 0.3} height={h * 0.3} rx="0.02" fill={light} stroke={stroke} strokeWidth="0.012" />
          <line x1={w * 0.12} y1={h * 0.62} x2={w * 0.42} y2={h * 0.62} stroke={stroke} strokeWidth="0.014" />
        </>
      );
    case 'coffee':
      return (
        <>
          <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={fill} fillOpacity=".92" stroke={stroke} strokeWidth="0.02" />
          <rect x={w * 0.3} y={h * 0.28} width={w * 0.22} height={h * 0.16} rx="0.01" fill={glyph.linen} stroke={stroke} strokeWidth="0.01" transform={`rotate(-12 ${w * 0.4} ${h * 0.36})`} />
          <rect x={w * 0.45} y={h * 0.5} width={w * 0.2} height={h * 0.14} rx="0.01" fill={light} stroke={stroke} strokeWidth="0.01" transform={`rotate(8 ${w * 0.55} ${h * 0.57})`} />
        </>
      );
    case 'sink':
      return (
        <>
          {base}
          <rect x={w * 0.12} y={h * 0.2} width={w * 0.76} height={h * 0.64} rx="0.06" fill={glyph.room} fillOpacity=".45" stroke={stroke} strokeWidth="0.014" />
          <circle cx={w / 2} cy={h * 0.1} r={Math.min(w, h) * 0.05} fill={stroke} />
          <circle cx={w / 2} cy={h * 0.52} r={Math.min(w, h) * 0.04} fill={stroke} />
        </>
      );
    case 'cooktop':
      return (
        <>
          {base}
          {[[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]].map(([cx, cy], index) => (
            <g key={index}>
              <circle cx={w * cx} cy={h * cy} r={Math.min(w, h) * 0.16} fill={glyph.room} fillOpacity=".4" stroke={stroke} strokeWidth="0.014" />
              <circle cx={w * cx} cy={h * cy} r={Math.min(w, h) * 0.07} fill="none" stroke={stroke} strokeWidth="0.012" />
            </g>
          ))}
        </>
      );
    case 'oven':
      return (
        <>
          {base}
          <rect x={w * 0.1} y={h * 0.24} width={w * 0.8} height={h * 0.62} rx="0.03" fill={glyph.room} fillOpacity=".5" stroke={stroke} strokeWidth="0.014" />
          <line x1={w * 0.1} y1={h * 0.12} x2={w * 0.9} y2={h * 0.12} stroke={stroke} strokeWidth="0.024" />
        </>
      );
    case 'mw':
      return (
        <>
          {base}
          <rect x={w * 0.08} y={h * 0.2} width={w * 0.6} height={h * 0.6} rx="0.03" fill={glyph.room} fillOpacity=".5" stroke={stroke} strokeWidth="0.014" />
          <rect x={w * 0.74} y={h * 0.2} width={w * 0.18} height={h * 0.6} rx="0.02" fill={light} stroke={stroke} strokeWidth="0.012" />
        </>
      );
    case 'dw':
      return (
        <>
          {base}
          <line x1={w * 0.08} y1={h * 0.16} x2={w * 0.92} y2={h * 0.16} stroke={stroke} strokeWidth="0.024" />
          <circle cx={w * 0.85} cy={h * 0.08} r={Math.min(w, h) * 0.035} fill={stroke} />
        </>
      );
    case 'fridge':
      return (
        <>
          {base}
          <line x1={w / 2} y1={h * 0.06} x2={w / 2} y2={h * 0.94} stroke={stroke} strokeWidth="0.016" />
          <line x1={w * 0.42} y1={h * 0.3} x2={w * 0.42} y2={h * 0.55} stroke={stroke} strokeWidth="0.024" />
          <line x1={w * 0.58} y1={h * 0.3} x2={w * 0.58} y2={h * 0.55} stroke={stroke} strokeWidth="0.024" />
        </>
      );
    case 'washer':
    case 'dryer':
      return (
        <>
          {base}
          <circle cx={w / 2} cy={h * 0.58} r={Math.min(w, h) * 0.3} fill={glyph.room} fillOpacity=".45" stroke={stroke} strokeWidth="0.016" />
          <circle cx={w / 2} cy={h * 0.58} r={Math.min(w, h) * 0.18} fill="none" stroke={stroke} strokeWidth="0.012" />
          <circle cx={w * 0.16} cy={h * 0.1} r={Math.min(w, h) * 0.04} fill={glyph.vent} />
          <circle cx={w * 0.3} cy={h * 0.1} r={Math.min(w, h) * 0.03} fill={stroke} />
        </>
      );
    case 'wc':
      return (
        <>
          <rect x="0" y="0" width={w} height={h * 0.22} rx="0.03" fill={fill} fillOpacity=".95" stroke={stroke} strokeWidth="0.018" />
          <circle cx={w / 2} cy={h * 0.11} r={Math.min(w, h) * 0.04} fill={stroke} />
          <ellipse cx={w / 2} cy={h * 0.62} rx={w * 0.42} ry={h * 0.36} fill={glyph.linen} stroke={stroke} strokeWidth="0.018" />
          <ellipse cx={w / 2} cy={h * 0.62} rx={w * 0.26} ry={h * 0.22} fill={glyph.room} fillOpacity=".35" stroke={stroke} strokeWidth="0.012" />
        </>
      );
    case 'basin':
      return (
        <>
          {base}
          <ellipse cx={w / 2} cy={h * 0.58} rx={w * 0.36} ry={h * 0.3} fill={glyph.linen} stroke={stroke} strokeWidth="0.016" />
          <circle cx={w / 2} cy={h * 0.14} r={Math.min(w, h) * 0.05} fill={stroke} />
        </>
      );
    case 'bidet':
      return (
        <>
          <ellipse cx={w / 2} cy={h / 2} rx={w * 0.44} ry={h * 0.46} fill={glyph.linen} stroke={stroke} strokeWidth="0.018" />
          <circle cx={w / 2} cy={h * 0.12} r={Math.min(w, h) * 0.05} fill={stroke} />
        </>
      );
    case 'tub':
      return (
        <>
          <rect width={w} height={h} rx={Math.min(w, h) * 0.18} fill={glyph.linen} stroke={stroke} strokeWidth="0.022" />
          <rect x={w * 0.08} y={h * 0.1} width={w * 0.84} height={h * 0.8} rx={Math.min(w, h) * 0.14} fill={glyph.glass} fillOpacity=".3" stroke={glyph.water} strokeWidth="0.014" />
          <circle cx={w * 0.85} cy={h / 2} r={Math.min(w, h) * 0.04} fill={stroke} />
        </>
      );
    case 'shower':
      return (
        <>
          <path d={`M 0 0 H ${w} A ${w} ${h} 0 0 1 0 ${h} Z`} fill={glyph.glass} fillOpacity=".25" stroke={glyph.water} strokeWidth="0.022" />
          <path d={`M ${w * 0.9} ${h * 0.06} A ${w * 0.9} ${h * 0.9} 0 0 1 ${w * 0.06} ${h * 0.9}`} fill="none" stroke={glyph.water} strokeWidth="0.014" />
          <circle cx={w * 0.35} cy={h * 0.35} r={Math.min(w, h) * 0.05} fill={stroke} />
        </>
      );
    case 'plant': {
      const cx = w / 2;
      const cy = h / 2;
      const rx = w * 0.22;
      const ry = h * 0.22;
      const r = Math.min(w, h) * 0.22;
      return (
        <>
          {[0, 1, 2, 3, 4, 5].map(index => {
            const angle = index / 6 * Math.PI * 2;
            return <circle key={index} cx={cx + Math.cos(angle) * rx} cy={cy + Math.sin(angle) * ry} r={r} fill={fill} fillOpacity=".8" stroke={stroke} strokeWidth="0.012" />;
          })}
          <ellipse cx={cx} cy={cy} rx={rx * 0.9} ry={ry * 0.9} fill={shade(fill, 0.85)} stroke={stroke} strokeWidth="0.012" />
        </>
      );
    }
    case 'lamp':
      return (
        <>
          <ellipse cx={w / 2} cy={h / 2} rx={w * 0.32} ry={h * 0.32} fill={fill} fillOpacity=".9" stroke={stroke} strokeWidth="0.016" />
          {[0, 1, 2, 3, 4, 5, 6, 7].map(index => {
            const angle = index / 8 * Math.PI * 2;
            return (
              <line
                key={index}
                x1={w / 2 + Math.cos(angle) * w * 0.36}
                y1={h / 2 + Math.sin(angle) * h * 0.36}
                x2={w / 2 + Math.cos(angle) * w * 0.48}
                y2={h / 2 + Math.sin(angle) * h * 0.48}
                stroke={stroke}
                strokeWidth="0.014"
              />
            );
          })}
        </>
      );
    case 'rug':
      return (
        <>
          <rect width={w} height={h} rx="0.08" fill={fill} fillOpacity=".5" stroke={stroke} strokeWidth="0.016" />
          <rect x={w * 0.08} y={h * 0.1} width={w * 0.84} height={h * 0.8} rx="0.06" fill="none" stroke={stroke} strokeWidth="0.012" />
        </>
      );
    case 'wardrobe':
    case 'cab':
      return (
        <>
          {base}
          {w > h
            ? <>
              <line x1={w / 2} y1={h * 0.08} x2={w / 2} y2={h * 0.92} stroke={stroke} strokeWidth="0.016" />
              <circle cx={w * 0.46} cy={h / 2} r={Math.min(w, h) * 0.03} fill={stroke} />
              <circle cx={w * 0.54} cy={h / 2} r={Math.min(w, h) * 0.03} fill={stroke} />
            </>
            : <>
              <line x1={w * 0.08} y1={h / 2} x2={w * 0.92} y2={h / 2} stroke={stroke} strokeWidth="0.016" />
              <circle cx={w / 2} cy={h * 0.46} r={Math.min(w, h) * 0.03} fill={stroke} />
              <circle cx={w / 2} cy={h * 0.54} r={Math.min(w, h) * 0.03} fill={stroke} />
            </>}
        </>
      );
    case 'commode':
      return (
        <>
          {base}
          {[0, 1, 2].map(index => (
            <g key={index}>
              <line x1={w * 0.06} y1={h * (index + 1) / 3.4} x2={w * 0.94} y2={h * (index + 1) / 3.4} stroke={stroke} strokeWidth="0.014" />
              <circle cx={w / 2} cy={h * (index + 0.6) / 3.4} r={Math.min(w, h) * 0.025} fill={stroke} />
            </g>
          ))}
        </>
      );
    case 'tvset':
    case 'screen':
      return (
        <>
          <rect width={w} height={h} rx="0.02" fill={glyph.room} fillOpacity=".9" stroke={stroke} strokeWidth="0.02" />
          <rect x={w * 0.06} y={h * 0.12} width={w * 0.88} height={h * 0.76} rx="0.01" fill={glyph.node} fillOpacity=".25" />
        </>
      );
    case 'towel':
      return (
        <>
          {base}
          {[0, 1, 2, 3].map(index => (
            <line key={index} x1={w * 0.1} y1={h * (0.2 + index * 0.2)} x2={w * 0.9} y2={h * (0.2 + index * 0.2)} stroke="#e18a64" strokeWidth="0.018" />
          ))}
        </>
      );
    case 'ac':
      return (
        <>
          <rect width={w} height={h} rx="0.05" fill={glyph.linen} fillOpacity=".96" stroke={stroke} strokeWidth="0.02" />
          <line x1={w * 0.1} y1={h * 0.68} x2={w * 0.9} y2={h * 0.68} stroke={glyph.water} strokeWidth="0.02" />
          <line x1={w * 0.1} y1={h * 0.82} x2={w * 0.9} y2={h * 0.82} stroke={glyph.water} strokeWidth="0.014" />
        </>
      );
    case 'boiler':
      return (
        <>
          <rect width={w} height={h} rx={Math.min(w, h) * 0.2} fill={glyph.linen} stroke={stroke} strokeWidth="0.022" />
          <circle cx={w / 2} cy={h * 0.35} r={Math.min(w, h) * 0.15} fill="none" stroke="#e18a64" strokeWidth="0.015" />
        </>
      );
    case 'counter':
      return (
        <>
          {base}
          <rect x={w * 0.05} y={h * 0.08} width={w * 0.9} height={h * 0.84} rx="0.04" fill="none" stroke={light} strokeWidth="0.014" />
        </>
      );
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
      return (
        <>
          {base}
          <rect x={w * 0.06} y={h * 0.08} width={w * 0.88} height={h * 0.84} rx="0.04" fill="none" stroke={light} strokeWidth="0.012" />
        </>
      );
  }
}