import { useState } from 'react';
import { normalizeCabinetModule, type CabinetModule } from '../domain/cabinet';
import { furnitureShapeNames, shapeOptionsFromPolygon, shapePolygon, type FurnitureShape } from '../domain/shapes';
import { shade } from '../domain/color';
import type { CatalogEntry } from '../domain/catalog';
import { catalogEntries } from '../domain/catalog';
import type { Item } from '../domain/types';
import CabinetConstructor from './CabinetConstructor';
import { itemSymbol } from './ItemGlyph';

type Props = {
  initialItem?: Item;
  initialModule?: CabinetModule;
  onPlaceEntry: (entry: CatalogEntry) => void;
  onUpdateItem: (item: Item) => void;
  onSaveModule: (module: CabinetModule) => void;
  onPlaceModule: (module: CabinetModule) => void;
  onClose: () => void;
};

const kinds: Array<[string, string]> = [
  ...new Map(catalogEntries
    .filter((entry): entry is Extract<CatalogEntry, { kind: 'item' }> => entry.kind === 'item')
    .map(entry => [entry.itemKind, entry.label] as [string, string])).entries(),
  ['cab', 'Тумба под мойку'],
  ['commode', 'Комод'],
  ['counter', 'Столешница'],
];

function guessShape(item?: Item): FurnitureShape {
  const count = item?.poly?.length ?? 0;
  if (count === 24) return 'round';
  if (count === 8) return 'u';
  if (count === 6) return 'l';
  if (count === 7) return 'angled';
  if (count === 16) return 'rounded';
  if (count === 13) return 'bowed';
  return 'rect';
}

export default function ObjectConstructor({
  initialItem, initialModule, onPlaceEntry, onUpdateItem, onSaveModule, onPlaceModule, onClose,
}: Props) {
  const editing = initialItem != null && !initialItem.module;
  const initialShape = guessShape(initialItem);
  const initialShapeOptions = shapeOptionsFromPolygon(initialShape, initialItem?.w ?? 0, initialItem?.h ?? 0, initialItem?.poly);
  const [tab, setTab] = useState<'furniture' | 'module'>(initialModule || initialItem?.module ? 'module' : 'furniture');
  const [kind, setKind] = useState(editing ? initialItem.kind : 'sofa');
  const [label, setLabel] = useState(initialItem?.label ?? 'Диван');
  const [width, setWidth] = useState(initialItem?.w ?? 2);
  const [depth, setDepth] = useState(initialItem?.h ?? 0.9);
  const [height, setHeight] = useState(initialItem ? Math.max(0.05, initialItem.z1 - initialItem.z0) : 0.85);
  const [elevation, setElevation] = useState(initialItem?.z0 ?? 0);
  const [color, setColor] = useState(initialItem?.color ?? '#b78354');
  const [back, setBack] = useState(initialItem?.back ?? 0.22);
  const [shape, setShape] = useState<FurnitureShape>(initialShape);
  const [armRatio, setArmRatio] = useState(initialShapeOptions.armRatio ?? (initialShape === 'l' ? 0.45 : 0.22));
  const [armDepthRatio, setArmDepthRatio] = useState(initialShapeOptions.armDepthRatio ?? 0.45);
  const [cornerRadiusRatio, setCornerRadiusRatio] = useState(initialShapeOptions.cornerRadiusRatio ?? 0.18);
  const [bowDepthRatio, setBowDepthRatio] = useState(initialShapeOptions.bowDepthRatio ?? 0.32);

  const shapeOptions = { armRatio, armDepthRatio, cornerRadiusRatio, bowDepthRatio };
  const poly = shapePolygon(shape, Math.max(0.1, width), Math.max(0.1, depth), shapeOptions);
  const previewItem: Item = {
    id: 'preview', kind, x: 0, y: 0, w: width, h: depth, rot: 0,
    z0: elevation, z1: elevation + height, label, watt: 0, color, back, poly: poly ?? undefined,
  };

  function submitFurniture() {
    if (editing && initialItem) {
      onUpdateItem({
        ...initialItem,
        kind,
        label,
        w: Math.max(0.1, width),
        h: Math.max(0.1, depth),
        z0: Math.max(0, elevation),
        z1: Math.max(0, elevation) + Math.max(0.05, height),
        color,
        back: kind === 'sofa' ? Math.max(0.05, back) : undefined,
        poly: poly ?? undefined,
      });
      return;
    }
    onPlaceEntry({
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
      poly: poly ?? undefined,
    });
  }

  return (
    <section className="cabinet-constructor object-constructor" aria-label="Конструктор мебели">
      <header className="cabinet-header">
        <div><strong>КОНСТРУКТОР МЕБЕЛИ</strong><small>Свободные формы, кухни, столы, стеллажи и кровати</small></div>
        <button type="button" aria-label="Закрыть конструктор" onClick={onClose}>×</button>
      </header>
      <div className="constructor-tabs" role="tablist" aria-label="Тип мебели">
        <button type="button" role="tab" aria-selected={tab === 'furniture'} className={tab === 'furniture' ? 'active' : ''} onClick={() => setTab('furniture')}>Мебель</button>
        <button type="button" role="tab" aria-selected={tab === 'module'} className={tab === 'module' ? 'active' : ''} onClick={() => setTab('module')}>Модули и сборки</button>
      </div>
      <div style={{ display: tab === 'furniture' ? 'block' : 'none' }}>
        <div className="cabinet-preview-wrap">
          <svg className="constructor-preview" viewBox={`-0.15 -0.15 ${Math.max(0.1, width) + 0.3} ${Math.max(0.1, depth) + 0.3}`} role="img" aria-label={`Внешний вид: ${label}`}>
            {itemSymbol(previewItem, color, shade(color, 0.6))}
          </svg>
          <div className="cabinet-dimensions">
            {Math.round(width * 100)} × {Math.round(depth * 100)} × {Math.round((elevation + height) * 100)} см · {furnitureShapeNames[shape]}
          </div>
        </div>
        <div className="cabinet-controls">
          <label className="cabinet-field cabinet-field-wide">
            <span>Тип предмета</span>
            <select
              value={kind}
              onChange={event => {
                const next = event.target.value;
                setKind(next);
                if (!editing) setLabel(kinds.find(([id]) => id === next)?.[1] ?? next);
              }}
            >
              {kinds.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="cabinet-field cabinet-field-wide">
            <span>Форма</span>
            <select value={shape} onChange={event => {
              const next = event.target.value as FurnitureShape;
              setShape(next);
              if (next === 'l') setArmRatio(0.45);
              else if (next === 'u') setArmRatio(0.22);
            }}>
              {Object.entries(furnitureShapeNames)
                .filter(([id]) => ['rect', 'l', 'angled', 'round'].includes(id))
                .map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <span className="cabinet-field-wide cabinet-hint">Отдельные углы и стороны тянутся мышью на плане (вершины контура), а не только общие габариты.</span>
          {(shape === 'l' || shape === 'u' || shape === 'angled') && (
            <>
              <label className="cabinet-field">
                <span>Ширина крыльев (%)</span>
                <input type="range" min="8" max={shape === 'u' ? 48 : shape === 'angled' ? 48 : 80} value={Math.round(armRatio * 100)} onChange={event => setArmRatio(Number(event.target.value) / 100)} />
              </label>
              <label className="cabinet-field">
                <span>Глубина крыльев (%)</span>
                <input type="range" min="12" max="80" value={Math.round(armDepthRatio * 100)} onChange={event => setArmDepthRatio(Number(event.target.value) / 100)} />
              </label>
            </>
          )}
          {shape === 'rounded' && (
            <label className="cabinet-field cabinet-field-wide">
              <span>Радиус скругления (%)</span>
              <input type="range" min="4" max="48" value={Math.round(cornerRadiusRatio * 100)} onChange={event => setCornerRadiusRatio(Number(event.target.value) / 100)} />
            </label>
          )}
          {shape === 'bowed' && (
            <label className="cabinet-field cabinet-field-wide">
              <span>Выступ дуги фасада (%)</span>
              <input type="range" min="8" max="48" value={Math.round(bowDepthRatio * 100)} onChange={event => setBowDepthRatio(Number(event.target.value) / 100)} />
            </label>
          )}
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
          <button type="button" className="primary" onClick={submitFurniture}>{editing ? 'Сохранить изменения' : 'Разместить на плане'}</button>
        </footer>
      </div>
      <div style={{ display: tab === 'module' ? 'block' : 'none' }}>
        <CabinetConstructor
          embedded
          initialModule={initialModule ?? (initialItem?.module ? normalizeCabinetModule(initialItem.module) ?? undefined : undefined)}
          onSave={onSaveModule}
          onPlace={onPlaceModule}
          onClose={onClose}
        />
      </div>
    </section>
  );
}