import { useState } from 'react';
import {
  cabinetDoorTypes,
  cabinetMaterialNames,
  cabinetPresetNames,
  cabinetSectionTypes,
  cabinetTopNames,
  cabinetTotalHeight,
  cloneCabinetModule,
  createCabinetModule,
  setCabinetMaterial,
  type CabinetModule,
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

  return (
    <section className="cabinet-constructor" aria-label="Конструктор шкафного модуля">
      {!embedded && (
        <header className="cabinet-header">
          <div><strong>КОНСТРУКТОР ШКАФНОГО МОДУЛЯ</strong><small>Параметры и секции по модели v43</small></div>
          <button type="button" aria-label="Закрыть конструктор" onClick={onClose}>×</button>
        </header>
      )}
      <div className="cabinet-preview-wrap">
        <CabinetPreview3D module={module} />
        <div className="cabinet-dimensions">{Math.round(module.W * 100)} × {Math.round(module.D * 100)} × {Math.round(cabinetTotalHeight(module) * 100)} см · {module.s.length} секц.</div>
      </div>
      <div className="cabinet-controls">
        <label className="cabinet-field cabinet-field-wide"><span>Название</span><input value={module.name} onChange={event => update('name', event.target.value)} maxLength={80} /></label>
        <label className="cabinet-field cabinet-field-wide"><span>Пресет v43</span><select value={module.pre} onChange={event => { setModule(createCabinetModule(event.target.value)); setSaved(false); }}>{Object.entries(cabinetPresetNames).map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select></label>
        {([
          ['Ширина', 'W', 20, 320],
          ['Глубина', 'D', 20, 120],
          ['Высота корпуса', 'H', 20, 260],
          ['Отметка низа', 'e', 0, 220],
          ['Цоколь', 'p', 0, 20],
          ['Скос угла', 'sk', 0, 60],
        ] as const).map(([label, key, min, max]) => (
          <label className="cabinet-field" key={key}>
            <span>{label}<strong>{Math.round(module[key] * 100)}{key === 'sk' ? '%' : ' см'}</strong></span>
            <input type="range" min={min} max={max} value={Math.round(module[key] * 100)} onChange={event => update(key, Number(event.target.value) / 100)} />
          </label>
        ))}
        <label className="cabinet-field"><span>Материал</span><select value={module.mat} onChange={event => setModule(current => setCabinetMaterial(current, event.target.value))}>{Object.entries(cabinetMaterialNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="cabinet-field"><span>Столешница</span><select value={module.tm} onChange={event => update('tm', event.target.value)}>{Object.entries(cabinetTopNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
        <label className="cabinet-field"><span>Корпус</span><input type="color" value={module.bc} onChange={event => update('bc', event.target.value)} /></label>
        <label className="cabinet-field"><span>Фасады</span><input type="color" value={module.fc} onChange={event => update('fc', event.target.value)} /></label>
        <label className="cabinet-toggle"><input type="checkbox" checked={module.top === 1} onChange={event => update('top', event.target.checked ? 1 : 0)} />Столешница</label>
        <label className="cabinet-toggle"><input type="checkbox" checked={module.back === 1} onChange={event => update('back', event.target.checked ? 1 : 0)} />Задняя стенка</label>
        <label className="cabinet-toggle"><input type="checkbox" checked={module.sl === 1} onChange={event => update('sl', event.target.checked ? 1 : 0)} />Двери-купе</label>
        <label className="cabinet-toggle"><input type="checkbox" checked={module.hd !== 'none'} onChange={event => update('hd', event.target.checked ? 'bar' : 'none')} />Ручки</label>
      </div>
      <div className="cabinet-sections">
        <div className="cabinet-sections-heading"><strong>Секции · {module.s.length}</strong><button type="button" onClick={() => update('s', [...module.s, { w: 1, t: 'shelves', sh: 3, dr: 0, do: 'none', gl: 0 }])}>＋ Добавить секцию</button></div>
        {module.s.map((section, index) => (
          <fieldset className="cabinet-section" key={index}>
            <legend>Секция {index + 1}</legend>
            <button type="button" className="cabinet-section-remove" disabled={module.s.length <= 1} aria-label={`Удалить секцию ${index + 1}`} onClick={() => update('s', module.s.filter((_, sectionIndex) => sectionIndex !== index))}>×</button>
            <label className="cabinet-field cabinet-field-wide"><span>Тип секции</span><select value={section.t} onChange={event => updateSection(index, { t: event.target.value as CabinetSection['t'] })}>{Object.entries(cabinetSectionTypes).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
            <label className="cabinet-field cabinet-field-wide"><span>Доля ширины · {section.w.toFixed(1)}</span><input type="range" min="2" max="40" value={Math.round(section.w * 10)} onChange={event => updateSection(index, { w: Number(event.target.value) / 10 })} /></label>
            <label className="cabinet-field"><span>Полок</span><input type="number" min="0" max="10" value={section.sh} onChange={event => updateSection(index, { sh: Math.max(0, Math.min(10, Number(event.target.value) || 0)) })} /></label>
            <label className="cabinet-field"><span>Ящиков</span><input type="number" min="0" max="8" value={section.dr} onChange={event => updateSection(index, { dr: Math.max(0, Math.min(8, Number(event.target.value) || 0)) })} /></label>
            <label className="cabinet-field cabinet-field-wide"><span>Двери</span><select value={section.do} onChange={event => updateSection(index, { do: event.target.value as CabinetSection['do'] })}>{Object.entries(cabinetDoorTypes).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
            <label className="cabinet-toggle cabinet-field-wide"><input type="checkbox" checked={section.gl === 1} onChange={event => updateSection(index, { gl: event.target.checked ? 1 : 0 })} />Стеклянный фасад</label>
          </fieldset>
        ))}
      </div>
      {cutOpen && <CutListDialog module={module} onClose={() => setCutOpen(false)} />}
      <footer className="cabinet-actions">
        {saved && <span role="status">Модуль сохранён в библиотеку проекта</span>}
        <button type="button" title="Детали, кромка, крепёж и карта листов ЛДСП" onClick={() => setCutOpen(true)}>План распила</button>
        <button type="button" onClick={onClose}>Отмена</button>
        <button type="button" onClick={() => { onSave(cloneCabinetModule(module)); setSaved(true); }}>Сохранить в библиотеку</button>
        <button type="button" className="primary" onClick={() => onPlace(cloneCabinetModule(module))}>Разместить на плане</button>
      </footer>
    </section>
  );
}
