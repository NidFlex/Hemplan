import { useMemo, useState } from 'react';
import { cabinetTotalHeight, type CabinetModule } from '../domain/cabinet';
import {
  buildCutList,
  cutOptionNames,
  cutSummary,
  defaultCutOptions,
  edgeSummary,
  holeKindNames,
  packPanels,
  partLabel,
  type CutOptions,
} from '../domain/cutlist';

type Props = {
  module: CabinetModule;
  onClose: () => void;
};

type Tab = 'cut' | 'spec' | 'labels';

const sheetW = 2750;
const sheetH = 1850;

const sideNames: Record<string, string> = { top: 'верх', bottom: 'низ (фасад)', left: 'левый (фасад)', right: 'правый' };

function downloadCsv(name: string, rows: string[][]) {
  const csv = rows.map(row => row.join(';')).join('\n');
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function CutListDialog({ module, onClose }: Props) {
  const [options, setOptions] = useState<CutOptions>(defaultCutOptions);
  const [tab, setTab] = useState<Tab>('cut');
  const parts = useMemo(() => buildCutList(module, options), [module, options]);
  const pack = useMemo(() => packPanels(parts), [parts]);
  const summary = useMemo(() => cutSummary(parts), [parts]);
  const edges = useMemo(() => edgeSummary(parts), [parts]);
  const panels = parts.filter(part => part.kind !== 'hardware');
  const hardware = parts.filter(part => part.kind === 'hardware');
  const drilled = panels.filter(part => part.holes.length > 0);

  function downloadCutCsv() {
    downloadCsv(`раскрой-${module.name}.csv`, [
      ['Наименование', 'Материал', 'Толщина, мм', 'Ширина, мм', 'Высота, мм', 'Кол-во', 'Кромка, мм', 'Текстура'],
      ...panels.map(part => [part.name, part.material, String(part.thickness), String(part.width), String(part.height), String(part.qty), String(part.edgeMm), part.grain === 'height' ? 'вдоль высоты' : part.grain === 'width' ? 'вдоль ширины' : 'без']),
      ...hardware.map(part => [part.name, part.material, '-', '-', '-', String(part.qty), '-', '-']),
    ]);
  }

  function downloadSpecCsv() {
    downloadCsv(`кромка-присадка-${module.name}.csv`, [
      ['Деталь', 'Кромка: сторона', 'Длина, мм', 'Толщина кромки, мм', 'Кол-во деталей'],
      ...panels.flatMap(part => part.edges.map(edge => [part.name, sideNames[edge.side], String(edge.lengthMm), String(edge.thickness), String(part.qty)])),
      [],
      ['Деталь', 'Отверстие', 'Диаметр, мм', 'X, мм', 'Y, мм', 'Кол-во деталей'],
      ...drilled.flatMap(part => part.holes.map(hole => [part.name, holeKindNames[hole.kind], String(hole.d), String(hole.x), String(hole.y), String(part.qty)])),
    ]);
  }

  return (
    <div className="catalog-modal-backdrop cutlist-backdrop" onClick={onClose}>
      <div className="catalog-modal cutlist-dialog" onClick={event => event.stopPropagation()}>
        <header className="cabinet-header">
          <div>
            <strong>ПЛАН РАСПИЛА · {module.name}</strong>
            <small>{Math.round(module.W * 100)} × {Math.round(module.D * 100)} × {Math.round(cabinetTotalHeight(module) * 100)} см · листы ЛДСП 2750×1850</small>
          </div>
          <button type="button" aria-label="Закрыть план распила" onClick={onClose}>×</button>
        </header>
        <div className="constructor-tabs cutlist-tabs" role="tablist" aria-label="Разделы плана распила">
          <button type="button" role="tab" aria-selected={tab === 'cut'} className={tab === 'cut' ? 'active' : ''} onClick={() => setTab('cut')}>Раскрой</button>
          <button type="button" role="tab" aria-selected={tab === 'spec'} className={tab === 'spec' ? 'active' : ''} onClick={() => setTab('spec')}>Кромка и присадка</button>
          <button type="button" role="tab" aria-selected={tab === 'labels'} className={tab === 'labels' ? 'active' : ''} onClick={() => setTab('labels')}>Этикетки</button>
        </div>
        <div className="cutlist-body">
          {tab === 'cut' && (
            <>
              <div className="cutlist-options">
                {(Object.keys(cutOptionNames) as Array<keyof CutOptions>).map(key => (
                  <label key={key} className="wizard-check">
                    <input type="checkbox" checked={options[key]} onChange={event => setOptions(current => ({ ...current, [key]: event.target.checked }))} />
                    {cutOptionNames[key]}
                  </label>
                ))}
                <div className="cutlist-summary">
                  <span>ЛДСП: <b>{summary.area.toFixed(2)} м²</b></span>
                  <span>Кромка: <b>{summary.edge.toFixed(1)} м</b></span>
                  <span>Листов: <b>{pack.sheets}</b></span>
                  <span>Отход: <b>{Math.round(pack.waste * 100)}%</b></span>
                </div>
                {pack.oversized.length > 0 && (
                  <p className="wizard-note">Не помещаются в лист: {pack.oversized.map(part => part.name).join(', ')} — заказывайте отдельно.</p>
                )}
              </div>
              <div className="cutlist-sheets">
                {Array.from({ length: pack.sheets }, (_, sheet) => (
                  <svg key={sheet} viewBox={`0 0 ${sheetW} ${sheetH}`} role="img" aria-label={`Лист ${sheet + 1}`}>
                    <rect x="0" y="0" width={sheetW} height={sheetH} fill="#e8dcc8" stroke="#b9a888" strokeWidth="8" />
                    {pack.placements.filter(placement => placement.sheet === sheet).map((placement, index) => (
                      <g key={index}>
                        <rect x={placement.x} y={placement.y} width={placement.w} height={placement.h} fill="#c89b62" stroke="#8a6a3f" strokeWidth="6" />
                        {placement.grain !== 'none' && [0.3, 0.5, 0.7].map(fraction => (
                          <line
                            key={fraction}
                            x1={placement.x + 20}
                            y1={placement.y + placement.h * fraction}
                            x2={placement.x + placement.w - 20}
                            y2={placement.y + placement.h * fraction}
                            stroke="#a97e4b"
                            strokeWidth="4"
                          />
                        ))}
                        <text x={placement.x + placement.w / 2} y={placement.y + placement.h / 2} textAnchor="middle" fontSize="70" fill="#4a351f">
                          {placement.w}×{placement.h}{placement.rotated ? ' ↻' : ''}
                        </text>
                      </g>
                    ))}
                    <text x="40" y="120" fontSize="90" fill="#8a6a3f">Лист {sheet + 1} · текстура →</text>
                  </svg>
                ))}
              </div>
              <p className="wizard-note">
                Гильотинная раскладка: каждый рез сквозной по свободному прямоугольнику. Текстура листа — вдоль длины (2750 мм);
                детали с волокном вдоль высоты (боковины, фасады) повёрнуты автоматически (↻), безтекстурные — по лучшему размещению. Пропил 4 мм учтён.
              </p>
              <table className="cutlist-table">
                <thead>
                  <tr><th>Деталь</th><th>Материал</th><th>Ш×В, мм</th><th>Кол.</th><th>Кромка</th><th>Текстура</th></tr>
                </thead>
                <tbody>
                  {panels.map(part => (
                    <tr key={part.id}>
                      <td>{part.name}</td>
                      <td>{part.material}</td>
                      <td>{part.width}×{part.height}</td>
                      <td>{part.qty}</td>
                      <td>{part.edgeMm ? `${(part.edgeMm / 1000).toFixed(2)} м` : '—'}</td>
                      <td>{part.grain === 'height' ? 'вдоль высоты' : part.grain === 'width' ? 'вдоль ширины' : 'без'}</td>
                    </tr>
                  ))}
                  {hardware.map(part => (
                    <tr key={part.id} className="cutlist-hardware">
                      <td>{part.name}</td>
                      <td>{part.material}</td>
                      <td>—</td>
                      <td>{part.qty}</td>
                      <td>—</td>
                      <td>—</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {tab === 'spec' && (
            <>
              <div className="cutlist-summary">
                <span>Кромка 0.4 мм: <b>{edges.thin.toFixed(1)} м</b></span>
                <span>Кромка 2 мм (фасады): <b>{edges.thick.toFixed(1)} м</b></span>
                <span>Отверстий всего: <b>{drilled.reduce((sum, part) => sum + part.holes.length * part.qty, 0)}</b></span>
              </div>
              <table className="cutlist-table">
                <thead>
                  <tr><th>Деталь</th><th>Сторона кромки</th><th>Длина, мм</th><th>Кромка, мм</th><th>Кол.</th></tr>
                </thead>
                <tbody>
                  {panels.flatMap(part => part.edges.map((edge, index) => (
                    <tr key={`${part.id}-e${index}`}>
                      <td>{part.name}</td>
                      <td>{sideNames[edge.side]}</td>
                      <td>{edge.lengthMm}</td>
                      <td>{edge.thickness}</td>
                      <td>{part.qty}</td>
                    </tr>
                  )))}
                </tbody>
              </table>
              <table className="cutlist-table">
                <thead>
                  <tr><th>Деталь</th><th>Отверстие</th><th>Ø, мм</th><th>Координаты X;Y, мм</th><th>Кол.</th></tr>
                </thead>
                <tbody>
                  {drilled.map(part => (
                    <tr key={part.id}>
                      <td>{part.name}</td>
                      <td colSpan={4}>
                        {part.holes.map((hole, index) => (
                          <span key={index} className="cutlist-hole">
                            {holeKindNames[hole.kind]}: ({hole.x}; {hole.y})
                          </span>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="wizard-note">
                Координаты от левого верхнего угла детали в её собственной ориентации (до поворота на листе).
                Системный ряд Ø5 с шагом 32 мм — под полкодержатели и ответные планки петель; чашки петель Ø35 на 22 мм от кромки.
              </p>
            </>
          )}
          {tab === 'labels' && (
            <>
              <p className="wizard-note">Этикетки на каждую деталь: код, габарит, материал, текстура, кромка по сторонам и место на листе. Печать — на самоклейку A4.</p>
              <div className="cutlist-labels">
                {panels.flatMap((part, partIndex) => {
                  const placement = pack.placements.find(candidate => candidate.partId === part.id);
                  return Array.from({ length: part.qty }, (_, copy) => (
                    <div key={`${part.id}-${copy}`} className="cutlist-label">
                      <strong>{partLabel(part, partIndex)}{part.qty > 1 ? `/${copy + 1}` : ''}</strong>
                      <span>{part.name}</span>
                      <span className="cutlist-label-size">{part.width}×{part.height}×{part.thickness}</span>
                      <span>{part.material} · {part.grain === 'height' ? 'текстура ↑' : part.grain === 'width' ? 'текстура →' : 'без текстуры'}</span>
                      <span className="cutlist-label-edges">
                        {(['top', 'bottom', 'left', 'right'] as const).map(side => {
                          const edge = part.edges.find(candidate => candidate.side === side);
                          return <i key={side} className={`edge-${side}${edge ? ` banded t${edge.thickness === 2 ? '2' : '04'}` : ''}`} />;
                        })}
                      </span>
                      <span>Отверстий: {part.holes.length}</span>
                      {placement && <span>Лист {placement.sheet + 1} @ {placement.x};{placement.y}{placement.rotated ? ' ↻' : ''}</span>}
                    </div>
                  ));
                })}
              </div>
            </>
          )}
        </div>
        <footer className="cabinet-actions cutlist-actions">
          {tab === 'cut' && <button type="button" onClick={downloadCutCsv}>Скачать CSV</button>}
          {tab === 'spec' && <button type="button" onClick={downloadSpecCsv}>CSV кромки и присадки</button>}
          <button type="button" onClick={() => window.print()}>Печать</button>
          <button type="button" className="primary" onClick={onClose}>Закрыть</button>
        </footer>
      </div>
    </div>
  );
}