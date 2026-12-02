import { useMemo, useState } from 'react';
import { cabinetTotalHeight, type CabinetModule } from '../domain/cabinet';
import {
  buildCutList,
  cutOptionNames,
  cutSummary,
  defaultCutOptions,
  packPanels,
  type CutOptions,
} from '../domain/cutlist';

type Props = {
  module: CabinetModule;
  onClose: () => void;
};

const sheetW = 2750;
const sheetH = 1850;

export default function CutListDialog({ module, onClose }: Props) {
  const [options, setOptions] = useState<CutOptions>(defaultCutOptions);
  const parts = useMemo(() => buildCutList(module, options), [module, options]);
  const pack = useMemo(() => packPanels(parts), [parts]);
  const summary = useMemo(() => cutSummary(parts), [parts]);
  const panels = parts.filter(part => part.kind !== 'hardware');
  const hardware = parts.filter(part => part.kind === 'hardware');

  function downloadCsv() {
    const rows = [
      ['Наименование', 'Материал', 'Толщина, мм', 'Ширина, мм', 'Высота, мм', 'Кол-во', 'Кромка, мм', 'Текстура'],
      ...panels.map(part => [part.name, part.material, String(part.thickness), String(part.width), String(part.height), String(part.qty), String(part.edgeMm), part.grain === 'height' ? 'вдоль высоты' : part.grain === 'width' ? 'вдоль ширины' : 'без']),
      ...hardware.map(part => [part.name, part.material, '-', '-', '-', String(part.qty), '-']),
    ];
    const csv = rows.map(row => row.join(';')).join('\n');
    const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `раскрой-${module.name}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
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
        <div className="cutlist-body">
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
        </div>
        <footer className="cabinet-actions cutlist-actions">
          <button type="button" onClick={downloadCsv}>Скачать CSV</button>
          <button type="button" onClick={() => window.print()}>Печать</button>
          <button type="button" className="primary" onClick={onClose}>Закрыть</button>
        </footer>
      </div>
    </div>
  );
}