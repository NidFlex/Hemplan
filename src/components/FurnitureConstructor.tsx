import { useState } from 'react';
import type { CatalogEntry } from '../domain/catalog';

type Props = {
  onPlace: (entry: CatalogEntry) => void;
  onClose: () => void;
};

const kinds: Array<[string, string]> = [
  ['sofa', 'Диван'],
  ['bed', 'Кровать'],
  ['desk', 'Стол / тумба'],
  ['wardrobe', 'Шкаф'],
  ['commode', 'Комод'],
  ['fridge', 'Холодильник'],
  ['chair', 'Стул'],
  ['stool', 'Табурет'],
  ['plant', 'Растение'],
  ['rug', 'Ковёр'],
  ['tvset', 'Телевизор'],
  ['washer', 'Стиральная машина'],
];

export default function FurnitureConstructor({ onPlace, onClose }: Props) {
  const [kind, setKind] = useState('sofa');
  const [label, setLabel] = useState('Диван');
  const [width, setWidth] = useState(2);
  const [depth, setDepth] = useState(0.9);
  const [height, setHeight] = useState(0.85);
  const [elevation, setElevation] = useState(0);
  const [color, setColor] = useState('#b78354');
  const [back, setBack] = useState(0.22);

  function submit() {
    onPlace({
      id: `custom-${kind}-${crypto.randomUUID()}`,
      category: 'my',
      kind: 'item',
      itemKind: kind,
      label,
      width: Math.max(0.1, width),
      depth: Math.max(0.1, depth),
      height: Math.max(0.05, height),
      elevation: Math.max(0, elevation),
      watt: 0,
      color,
      back: kind === 'sofa' ? Math.max(0.05, back) : undefined,
    });
  }

  return (
    <section className="cabinet-constructor" aria-label="Конструктор мебели">
      <header className="cabinet-header">
        <div><strong>КОНСТРУКТОР МЕБЕЛИ</strong><small>Нестандартные размеры, высота и спинка</small></div>
        <button type="button" aria-label="Закрыть конструктор" onClick={onClose}>×</button>
      </header>
      <div className="cabinet-controls">
        <label className="cabinet-field cabinet-field-wide">
          <span>Тип предмета</span>
          <select
            value={kind}
            onChange={event => {
              const next = event.target.value;
              setKind(next);
              setLabel(kinds.find(([id]) => id === next)?.[1] ?? next);
            }}
          >
            {kinds.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="cabinet-field cabinet-field-wide"><span>Название</span><input value={label} maxLength={80} onChange={event => setLabel(event.target.value)} /></label>
        <label className="cabinet-field"><span>Ширина (м)</span><input type="number" step="0.05" min="0.1" value={width} onChange={event => setWidth(Number(event.target.value) || 0.1)} /></label>
        <label className="cabinet-field"><span>Глубина (м)</span><input type="number" step="0.05" min="0.1" value={depth} onChange={event => setDepth(Number(event.target.value) || 0.1)} /></label>
        <label className="cabinet-field"><span>Высота (м)</span><input type="number" step="0.05" min="0.05" value={height} onChange={event => setHeight(Number(event.target.value) || 0.05)} /></label>
        <label className="cabinet-field"><span>Отметка низа (м)</span><input type="number" step="0.05" min="0" value={elevation} onChange={event => setElevation(Number(event.target.value) || 0)} /></label>
        <label className="cabinet-field"><span>Цвет</span><input type="color" value={color} onChange={event => setColor(event.target.value)} /></label>
        {kind === 'sofa' && (
          <label className="cabinet-field"><span>Спинка (м)</span><input type="number" step="0.02" min="0.05" max="0.6" value={back} onChange={event => setBack(Number(event.target.value) || 0.05)} /></label>
        )}
      </div>
      <footer className="cabinet-actions">
        <button type="button" onClick={onClose}>Отмена</button>
        <button type="button" className="primary" onClick={submit}>Разместить на плане</button>
      </footer>
    </section>
  );
}