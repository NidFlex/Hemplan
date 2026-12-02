import { useState } from 'react';
import {
  cabinetDoorTypes,
  cabinetBoardNames,
  cabinetBoardThickness,
  cabinetMaterialNames,
  cabinetPresetNames,
  cabinetSectionTypes,
  cabinetTopNames,
  cabinetTotalHeight,
  cloneCabinetModule,
  createCabinetModule,
  furnitureApplianceNames,
  furnitureBedStorageNames,
  furnitureHeadboardNames,
  setCabinetMaterial,
  type CabinetModule,
  type FurniturePanel,
  type CabinetSection,
} from '../domain/cabinet';
import CabinetPreview3D from './CabinetPreview3D';
import CutListDialog from './CutListDialog';

type Props = {
  initialModule?: CabinetModule;
  embedded?: boolean;
  onSave: (module: CabinetModule) => void;
  onPlace: (module: CabinetModule) => void;
  onClose: () => void;
};

export default function CabinetConstructor({ initialModule, embedded = false, onSave, onPlace, onClose }: Props) {
  const [module, setModule] = useState(() => initialModule ? cloneCabinetModule(initialModule) : createCabinetModule());
  const [saved, setSaved] = useState(false);
  const [cutOpen, setCutOpen] = useState(false);

  function update<K extends keyof CabinetModule>(key: K, value: CabinetModule[K]) {
    setModule(current => ({ ...current, [key]: value }));
    setSaved(false);
  }

  function updateSection(index: number, patch: Partial<CabinetSection>) {
    setModule(current => ({
      ...current,
      s: current.s.map((section, sectionIndex) => sectionIndex === index ? { ...section, ...patch } : section),
    }));
    setSaved(false);
  }

  function updateCustomPart(id: string, patch: Partial<FurniturePanel>) {
    setModule(current => ({
      ...current,
      customParts: (current.customParts ?? []).map(part => part.id === id ? { ...part, ...patch } : part),
    }));
    setSaved(false);
  }

  function addCustomPart() {
    const index = (module.customParts ?? []).length + 1;
    const part: FurniturePanel = {
      id: crypto.randomUUID(),
      name: `Деталь ${index}`,
      xMm: 0,
      yMm: 0,
      zMm: 0,
      widthMm: Math.min(600, Math.round(module.W * 500)),
      heightMm: Math.min(600, Math.round(module.H * 500)),
      thicknessMm: 16,
      orientation: 'vertical',
      qty: 1,
      material: module.board ?? 'ldsp16',
      grain: 'none',
      edges: [],
      location: 'Дополнительная деталь',
    };
    update('customParts', [...(module.customParts ?? []), part]);
  }

  return (
    <section className="cabinet-constructor" aria-label="Единый конструктор мебели">
      {!embedded && (
        <header className="cabinet-header">
          <div><strong>КОНСТРУКТОР МЕБЕЛИ</strong><small>Корпусные модули, кухни, столы, стеллажи и кровати</small></div>
          <button type="button" aria-label="Закрыть конструктор" onClick={onClose}>×</button>
        </header>
      )}
      <div className="cabinet-preview-wrap">
        <CabinetPreview3D module={module} />
        <div className="cabinet-dimensions">{Math.round(module.W * 100)} × {Math.round(module.D * 100)} × {Math.round(cabinetTotalHeight(module) * 100)} см{module.s.length ? ` · ${module.s.length} секц.` : ''}</div>
      </div>
      <div className="cabinet-controls">
        <label className="cabinet-field cabinet-field-wide"><span>Название</span><input value={module.name} onChange={event => update('name', event.target.value)} maxLength={80} /></label>
        <label className="cabinet-field cabinet-field-wide"><span>Тип конструкции</span><select value={module.pre} onChange={event => { setModule(createCabinetModule(event.target.value)); setSaved(false); }}>{Object.entries(cabinetPresetNames).map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select></label>
        {([
          ['Ширина', 'W', 20, 320],
          ['Глубина', 'D', 20, module.pre === 'bed' ? 300 : 120],
          ['Высота корпуса', 'H', 20, 260],
          ['Отметка низа', 'e', 0, 220],
          ['Цоколь', 'p', 0, 20],
          ['Скос угла', 'sk', 0, 60],
        ] as const).filter(([, key]) => !(['table', 'bed'].includes(module.pre) && (key === 'p' || key === 'sk'))).map(([label, key, min, max]) => (
          <label className="cabinet-field" key={key}>
            <span>{key === 'H' && module.pre === 'table' ? 'Высота до столешницы' : key === 'H' && module.pre === 'bed' ? 'Высота основания' : label}<strong>{Math.round(module[key] * 100)}{key === 'sk' ? '%' : ' см'}</strong></span>
            <input type="range" min={min} max={max} value={Math.round(module[key] * 100)} onChange={event => update(key, Number(event.target.value) / 100)} />
          </label>
        ))}
        <label className="cabinet-field"><span>Материал</span><select value={module.mat} onChange={event => setModule(current => setCabinetMaterial(current, event.target.value))}>{Object.entries(cabinetMaterialNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="cabinet-field"><span>Материал деталей</span><select value={module.board ?? 'ldsp16'} onChange={event => update('board', event.target.value)}>{Object.entries(cabinetBoardNames).filter(([id]) => id !== 'hdf4' && id !== 'counter38').map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        {module.pre !== 'bed' && <label className="cabinet-field"><span>{module.pre === 'table' ? 'Материал поверхности' : 'Столешница'}</span><select value={module.tm} onChange={event => update('tm', event.target.value)}>{Object.entries(cabinetTopNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
        <label className="cabinet-field"><span>Корпус</span><input type="color" value={module.bc} onChange={event => update('bc', event.target.value)} /></label>
        <label className="cabinet-field"><span>Фасады</span><input type="color" value={module.fc} onChange={event => update('fc', event.target.value)} /></label>
        {module.pre !== 'bed' && module.pre !== 'table' && <>
          <label className="cabinet-toggle"><input type="checkbox" checked={module.top === 1} onChange={event => update('top', event.target.checked ? 1 : 0)} />Столешница</label>
          <label className="cabinet-toggle"><input type="checkbox" checked={module.back === 1} onChange={event => update('back', event.target.checked ? 1 : 0)} />Задняя стенка</label>
          <label className="cabinet-toggle"><input type="checkbox" checked={module.sl === 1} onChange={event => update('sl', event.target.checked ? 1 : 0)} />Двери-купе</label>
          <label className="cabinet-toggle"><input type="checkbox" checked={module.hd !== 'none'} onChange={event => update('hd', event.target.checked ? 'bar' : 'none')} />Ручки</label>
        </>}
      </div>
      {module.pre === 'table' && (
        <div className="cabinet-controls cabinet-assembly-controls">
          <label className="cabinet-field"><span>Количество ножек</span><select value={module.legs ?? 4} onChange={event => update('legs', Number(event.target.value))}><option value={2}>2 (опоры)</option><option value={4}>4</option><option value={6}>6</option></select></label>
          <label className="cabinet-field"><span>Высота царги · {Math.round((module.apronHeight ?? 0.12) * 100)} см</span><input type="range" min="6" max="40" value={Math.round((module.apronHeight ?? 0.12) * 100)} onChange={event => update('apronHeight', Number(event.target.value) / 100)} /></label>
        </div>
      )}
      {module.pre === 'bed' && (
        <div className="cabinet-controls cabinet-assembly-controls">
          <label className="cabinet-field cabinet-field-wide"><span>Изголовье</span><select value={module.headboardStyle ?? 'flat'} onChange={event => update('headboardStyle', event.target.value as CabinetModule['headboardStyle'])}>{Object.entries(furnitureHeadboardNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          <label className="cabinet-field"><span>Высота изголовья · {Math.round((module.headboardHeight ?? 0.9) * 100)} см</span><input type="range" min="20" max="200" value={Math.round((module.headboardHeight ?? 0.9) * 100)} onChange={event => update('headboardHeight', Number(event.target.value) / 100)} /></label>
          {module.headboardStyle === 'segmented' && <label className="cabinet-field"><span>Сегментов</span><input type="number" min="1" max="8" value={module.headboardSegments ?? 3} onChange={event => update('headboardSegments', Number(event.target.value))} /></label>}
          <label className="cabinet-field cabinet-field-wide"><span>Хранение и механизм</span><select value={module.bedStorage ?? 'none'} onChange={event => update('bedStorage', event.target.value as CabinetModule['bedStorage'])}>{Object.entries(furnitureBedStorageNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
          {module.bedStorage === 'drawers' && <label className="cabinet-field"><span>Количество ящиков</span><input type="number" min="1" max="6" value={module.bedDrawerCount ?? 2} onChange={event => update('bedDrawerCount', Number(event.target.value))} /></label>}
          {module.bedStorage !== 'lift' && <label className="cabinet-field"><span>Ламелей</span><input type="number" min="4" max="30" value={module.bedSlatCount ?? 14} onChange={event => update('bedSlatCount', Number(event.target.value))} /></label>}
        </div>
      )}
      {module.pre !== 'table' && module.pre !== 'bed' && <div className="cabinet-sections">
        <div className="cabinet-sections-heading"><strong>Секции · {module.s.length}</strong><button type="button" onClick={() => update('s', [...module.s, { w: 1, t: 'shelves', sh: 3, dr: 0, do: 'none', gl: 0 }])}>＋ Добавить секцию</button></div>
        {module.s.map((section, index) => (
          <fieldset className="cabinet-section" key={index}>
            <legend>Секция {index + 1}</legend>
            <button type="button" className="cabinet-section-remove" disabled={module.s.length <= 1} aria-label={`Удалить секцию ${index + 1}`} onClick={() => update('s', module.s.filter((_, sectionIndex) => sectionIndex !== index))}>×</button>
            <label className="cabinet-field cabinet-field-wide"><span>Тип секции</span><select value={section.t} onChange={event => updateSection(index, { t: event.target.value as CabinetSection['t'] })}>{Object.entries(cabinetSectionTypes).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
            {section.t === 'appliance' && <label className="cabinet-field cabinet-field-wide"><span>Встраиваемая техника</span><select value={section.appliance ?? 'oven'} onChange={event => updateSection(index, { appliance: event.target.value as CabinetSection['appliance'] })}>{Object.entries(furnitureApplianceNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
            <label className="cabinet-field cabinet-field-wide"><span>Доля ширины · {section.w.toFixed(1)}</span><input type="range" min="2" max="40" value={Math.round(section.w * 10)} onChange={event => updateSection(index, { w: Number(event.target.value) / 10 })} /></label>
            {section.t !== 'appliance' && section.t !== 'sink' && <label className="cabinet-field"><span>Полок</span><input type="number" min="0" max="10" value={section.sh} onChange={event => updateSection(index, { sh: Math.max(0, Math.min(10, Number(event.target.value) || 0)) })} /></label>}
            {(section.t === 'drawers' || section.t === 'mix') && <label className="cabinet-field"><span>Ящиков</span><input type="number" min="0" max="8" value={section.dr} onChange={event => updateSection(index, { dr: Math.max(0, Math.min(8, Number(event.target.value) || 0)) })} /></label>}
            {section.t !== 'appliance' && <label className="cabinet-field cabinet-field-wide"><span>Двери</span><select value={section.do} onChange={event => updateSection(index, { do: event.target.value as CabinetSection['do'] })}>{Object.entries(cabinetDoorTypes).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>}
            {(section.t === 'doors' || section.t === 'corner') && <label className="cabinet-toggle cabinet-field-wide"><input type="checkbox" checked={section.gl === 1} onChange={event => updateSection(index, { gl: event.target.checked ? 1 : 0 })} />Стеклянный фасад</label>}
          </fieldset>
        ))}
      </div>}
      <div className="cabinet-sections">
        <div className="cabinet-sections-heading"><strong>Усиления и сборка</strong></div>
        <div className="cabinet-controls">
          <label className="cabinet-toggle"><input type="checkbox" checked={module.reinforcement?.rails !== false} onChange={event => update('reinforcement', { ...(module.reinforcement ?? { rails: true, cornerBraces: true, shelfSupport: true }), rails: event.target.checked })} />Царги и опорные балки</label>
          {module.pre !== 'bed' && module.pre !== 'table' && <label className="cabinet-toggle"><input type="checkbox" checked={module.reinforcement?.cornerBraces !== false} onChange={event => update('reinforcement', { ...(module.reinforcement ?? { rails: true, cornerBraces: true, shelfSupport: true }), cornerBraces: event.target.checked })} />Угловые усиления</label>}
          {module.s.some(section => section.sh > 0) && <label className="cabinet-toggle"><input type="checkbox" checked={module.reinforcement?.shelfSupport !== false} onChange={event => update('reinforcement', { ...(module.reinforcement ?? { rails: true, cornerBraces: true, shelfSupport: true }), shelfSupport: event.target.checked })} />Опоры широких полок</label>}
        </div>
      </div>
      <div className="cabinet-sections">
        <div className="cabinet-sections-heading"><strong>Дополнительные детали · {(module.customParts ?? []).length}</strong><button type="button" onClick={addCustomPart}>＋ Добавить деталь</button></div>
        {(module.customParts ?? []).map((part, index) => (
          <fieldset className="cabinet-section cabinet-custom-part" key={part.id}>
            <legend>Деталь {index + 1}</legend>
            <button type="button" className="cabinet-section-remove" aria-label={`Удалить деталь ${index + 1}`} onClick={() => update('customParts', (module.customParts ?? []).filter(candidate => candidate.id !== part.id))}>×</button>
            <label className="cabinet-field cabinet-field-wide"><span>Название / назначение</span><input value={part.name} maxLength={80} onChange={event => updateCustomPart(part.id, { name: event.target.value })} /></label>
            <label className="cabinet-field"><span>Положение детали</span><select value={part.orientation} onChange={event => updateCustomPart(part.id, { orientation: event.target.value as FurniturePanel['orientation'] })}><option value="vertical">Вертикальная панель</option><option value="horizontal">Горизонтальная полка</option></select></label>
            <label className="cabinet-field"><span>Материал</span><select value={part.material} onChange={event => updateCustomPart(part.id, { material: event.target.value, thicknessMm: cabinetBoardThickness[event.target.value] ?? part.thicknessMm })}>{Object.entries(cabinetBoardNames).filter(([id]) => id !== 'counter38').map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
            {([
              ['X, мм', 'xMm'], ['Y, мм', 'yMm'], ['Z, мм', 'zMm'],
              ['Ширина, мм', 'widthMm'], ['Высота / глубина, мм', 'heightMm'],
              ['Толщина, мм', 'thicknessMm'], ['Количество', 'qty'],
            ] as const).map(([label, key]) => (
              <label className="cabinet-field" key={key}><span>{label}</span><input type="number" min={key === 'xMm' || key === 'yMm' || key === 'zMm' ? -1000 : 1} max={key === 'qty' ? 500 : key === 'thicknessMm' ? 100 : 6000} value={part[key]} onChange={event => {
                const min = key === 'xMm' || key === 'yMm' || key === 'zMm' ? -1000 : 1;
                const max = key === 'qty' ? 500 : key === 'thicknessMm' ? 100 : 6000;
                const numeric = Number(event.target.value);
                updateCustomPart(part.id, { [key]: Number.isFinite(numeric) ? Math.min(max, Math.max(min, numeric)) : min } as Partial<FurniturePanel>);
              }} /></label>
            ))}
            <label className="cabinet-field"><span>Текстура</span><select value={part.grain} onChange={event => updateCustomPart(part.id, { grain: event.target.value as FurniturePanel['grain'] })}><option value="none">Не учитывать</option><option value="width">Вдоль ширины</option><option value="height">Вдоль высоты</option></select></label>
            <label className="cabinet-field cabinet-field-wide"><span>Место установки</span><input value={part.location} maxLength={120} onChange={event => updateCustomPart(part.id, { location: event.target.value })} /></label>
            <div className="cabinet-custom-edges cabinet-field-wide"><span>Кромка 0,4 мм</span>{(['top', 'bottom', 'left', 'right'] as const).map(edge => <label key={edge}><input type="checkbox" checked={part.edges.includes(edge)} onChange={event => updateCustomPart(part.id, { edges: event.target.checked ? [...part.edges, edge] : part.edges.filter(side => side !== edge) })} />{edge}</label>)}</div>
          </fieldset>
        ))}
      </div>
      {cutOpen && <CutListDialog module={module} onClose={() => setCutOpen(false)} />}
      <footer className="cabinet-actions">
        {saved && <span role="status">Модуль сохранён в библиотеку проекта</span>}
        <button type="button" title="Детали, места усилений, кромка и карта распила по материалам" onClick={() => setCutOpen(true)}>Спецификация и раскрой</button>
        <button type="button" onClick={onClose}>Отмена</button>
        <button type="button" onClick={() => { onSave(cloneCabinetModule(module)); setSaved(true); }}>Сохранить в библиотеку</button>
        <button type="button" className="primary" onClick={() => onPlace(cloneCabinetModule(module))}>Разместить на плане</button>
      </footer>
    </section>
  );
}
