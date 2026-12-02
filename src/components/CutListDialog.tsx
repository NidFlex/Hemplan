import { useMemo, useState } from 'react';
import { cabinetTotalHeight, type CabinetModule } from '../domain/cabinet';
import { buildCutList, cutSummary, edgeSummary, packPanels } from '../domain/cutlist';

type Props = {
  module: CabinetModule;
  onClose: () => void;
};

type Tab = 'cut' | 'assembly';

const sideNames: Record<string, string> = { top: 'верх', bottom: 'низ', left: 'левый торец', right: 'правый торец' };

function downloadCsv(name: string, rows: string[][]) {
  const csv = rows.map(row => row.map(value => `"${value.replace(/"/g, '""')}"`).join(';')).join('\n');
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function CutListDialog({ module, onClose }: Props) {
  const [tab, setTab] = useState<Tab>('cut');
  const parts = useMemo(() => buildCutList(module), [module]);
  const pack = useMemo(() => packPanels(parts), [parts]);
  const summary = useMemo(() => cutSummary(parts), [parts]);
  const edges = useMemo(() => edgeSummary(parts), [parts]);
  const panels = parts.filter(part => part.kind !== 'hardware');
  const hardware = parts.filter(part => part.kind === 'hardware');

  function downloadCutCsv() {
    downloadCsv(`раскрой-${module.name}.csv`, [
      ['Деталь', 'Материал', 'Толщина, мм', 'Ширина, мм', 'Высота, мм', 'Кол-во', 'Кромка, мм', 'Текстура', 'Место установки'],
      ...panels.map(part => [part.name, part.material, String(part.thickness), String(part.width), String(part.height), String(part.qty), String(part.edgeMm), part.grain === 'height' ? 'вдоль высоты' : part.grain === 'width' ? 'вдоль ширины' : 'без', part.location]),
      ...hardware.map(part => [part.name, part.material, '-', '-', '-', String(part.qty), '-', '-', part.location]),
    ]);
  }

  function downloadAssemblyCsv() {
    downloadCsv(`сборка-${module.name}.csv`, [
      ['Деталь', 'Место установки', 'Сторона кромки', 'Длина кромки, мм', 'Толщина кромки, мм', 'Кол-во'],
      ...panels.flatMap(part => part.edges.map(edge => [part.name, part.location, sideNames[edge.side], String(edge.lengthMm), String(edge.thickness), String(part.qty)])),
      ...parts.filter(part => ['rail', 'brace', 'support'].includes(part.kind)).map(part => [part.name, part.location, '-', '-', '-', String(part.qty)]),
      ...hardware.map(part => [part.name, part.location, '-', '-', '-', String(part.qty)]),
    ]);
  }

  return (
    <div className="catalog-modal-backdrop cutlist-backdrop" onClick={onClose}>
      <div className="catalog-modal cutlist-dialog" onClick={event => event.stopPropagation()}>
        <header className="cabinet-header">
          <div>
            <strong>СПЕЦИФИКАЦИЯ И РАСКРОЙ · {module.name}</strong>
            <small>{Math.round(module.W * 100)} × {Math.round(module.D * 100)} × {Math.round(cabinetTotalHeight(module) * 100)} см · раскладка по материалам и текстуре · пропил 4 мм</small>
          </div>
          <button type="button" aria-label="Закрыть спецификацию" onClick={onClose}>×</button>
        </header>
        <div className="constructor-tabs cutlist-tabs" role="tablist" aria-label="Разделы спецификации мебели">
          <button type="button" role="tab" aria-selected={tab === 'cut'} className={tab === 'cut' ? 'active' : ''} onClick={() => setTab('cut')}>Раскрой</button>
          <button type="button" role="tab" aria-selected={tab === 'assembly'} className={tab === 'assembly' ? 'active' : ''} onClick={() => setTab('assembly')}>Кромка и сборка</button>
        </div>
        <div className="cutlist-body">
          {tab === 'cut' && (
            <>
              <div className="cutlist-summary">
                <span>Площадь деталей: <b>{summary.area.toFixed(2)} м²</b></span>
                <span>Кромка: <b>{summary.edge.toFixed(1)} м</b></span>
                <span>Листов всего: <b>{pack.sheets}</b></span>
                <span>Отход: <b>{Math.round(pack.waste * 100)}%</b></span>
              </div>
              {pack.oversized.length > 0 && (
                <p className="wizard-note">Не помещаются в стандартную заготовку: {pack.oversized.map(part => `${part.name} (${part.material})`).join(', ')}. Проверьте габарит и доступный формат листа.</p>
              )}
              <div className="cutlist-sheets">
                {pack.sheetSpecs.map(sheet => (
                  <svg key={sheet.index} viewBox={`0 0 ${sheet.width} ${sheet.height}`} role="img" aria-label={`Заготовка ${sheet.index + 1}: ${sheet.material}`}>
                    <rect x="0" y="0" width={sheet.width} height={sheet.height} fill="#e8dcc8" stroke="#b9a888" strokeWidth={Math.max(3, sheet.width / 400)} />
                    {pack.placements.filter(placement => placement.sheet === sheet.index).map((placement, index) => (
                      <g key={`${placement.partId}-${index}`}>
                        <rect x={placement.x} y={placement.y} width={placement.w} height={placement.h} fill="#c89b62" stroke="#8a6a3f" strokeWidth={Math.max(2, sheet.width / 500)} />
                        {placement.grain !== 'none' && [0.3, 0.5, 0.7].map(fraction => (
                          <line
                            key={fraction}
                            x1={placement.x + 20}
                            y1={placement.y + placement.h * fraction}
                            x2={placement.x + placement.w - 20}
                            y2={placement.y + placement.h * fraction}
                            stroke="#a97e4b"
                            strokeWidth={Math.max(2, sheet.width / 700)}
                          />
                        ))}
                        <text x={placement.x + placement.w / 2} y={placement.y + placement.h / 2} textAnchor="middle" fontSize={Math.max(28, sheet.width / 38)} fill="#4a351f">
                          {placement.w}×{placement.h}{placement.rotated ? ' ↻' : ''}
                        </text>
                      </g>
                    ))}
                    <text x={sheet.width * 0.015} y={sheet.height * 0.06} fontSize={Math.max(36, sheet.width / 30)} fill="#6c5434">
                      Заготовка {sheet.index + 1} · {sheet.material} · {sheet.width}×{sheet.height} мм · текстура →
                    </text>
                  </svg>
                ))}
              </div>
              {pack.sheetSpecs.length > 0 && <p className="wizard-note">Гильотинная раскладка показывает карту ручного распила для каждой заготовки отдельно. Текстура соблюдается, поворот разрешён только для деталей без заданного направления волокон. Реальные размеры листов и ширину пропила проверьте перед производством.</p>}
              <table className="cutlist-table">
                <thead>
                  <tr><th>Деталь</th><th>Материал</th><th>Ш×В, мм</th><th>Кол.</th><th>Кромка</th><th>Текстура</th><th>Установка</th></tr>
                </thead>
                <tbody>
                  {panels.map(part => (
                    <tr key={part.id}>
                      <td>{part.name}</td>
                      <td>{part.material}</td>
                      <td>{part.width}×{part.height}×{part.thickness}</td>
                      <td>{part.qty}</td>
                      <td>{part.edgeMm ? `${(part.edgeMm / 1000).toFixed(2)} м` : '—'}</td>
                      <td>{part.grain === 'height' ? 'вдоль высоты' : part.grain === 'width' ? 'вдоль ширины' : 'без'}</td>
                      <td>{part.location}</td>
                    </tr>
                  ))}
                  {hardware.map(part => (
                    <tr key={part.id} className="cutlist-hardware">
                      <td>{part.name}</td><td>{part.material}</td><td>—</td><td>{part.qty}</td><td>—</td><td>—</td><td>{part.location}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {tab === 'assembly' && (
            <>
              <div className="cutlist-summary">
                <span>Кромка 0,4 мм: <b>{edges.thin.toFixed(1)} м</b></span>
                <span>Кромка 2 мм: <b>{edges.thick.toFixed(1)} м</b></span>
                <span>Усиления и опоры: <b>{parts.filter(part => ['rail', 'brace', 'support'].includes(part.kind)).reduce((sum, part) => sum + part.qty, 0)}</b></span>
              </div>
              <table className="cutlist-table">
                <thead><tr><th>Деталь</th><th>Узел / место установки</th><th>Сторона кромки</th><th>Длина, мм</th><th>Кромка, мм</th><th>Кол.</th></tr></thead>
                <tbody>
                  {panels.flatMap(part => part.edges.map((edge, index) => (
                    <tr key={`${part.id}-edge-${index}`}>
                      <td>{part.name}</td><td>{part.location}</td><td>{sideNames[edge.side]}</td><td>{edge.lengthMm}</td><td>{edge.thickness}</td><td>{part.qty}</td>
                    </tr>
                  )))}
                  {parts.filter(part => ['rail', 'brace', 'support'].includes(part.kind)).map(part => (
                    <tr key={part.id} className="cutlist-hardware">
                      <td>{part.name}</td><td>{part.location}</td><td colSpan={3}>Усиление / опора</td><td>{part.qty}</td>
                    </tr>
                  ))}
                  {hardware.map(part => (
                    <tr key={part.id} className="cutlist-hardware">
                      <td>{part.name}</td><td>{part.location}</td><td colSpan={3}>Комплектующие и примечания сборки</td><td>{part.qty}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="wizard-note">Ведомость описывает размеры, кромку и места установки усилений для ручной сборки. Технологические отверстия, присадка и данные для ЧПУ не формируются.</p>
            </>
          )}
        </div>
        <footer className="cabinet-actions cutlist-actions">
          <button type="button" onClick={tab === 'cut' ? downloadCutCsv : downloadAssemblyCsv}>Скачать CSV</button>
          <button type="button" onClick={() => window.print()}>Печать</button>
          <button type="button" className="primary" onClick={onClose}>Закрыть</button>
        </footer>
      </div>
    </div>
  );
}
