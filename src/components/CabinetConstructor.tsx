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

type Props = {
  initialModule?: CabinetModule;
  onSave: (module: CabinetModule) => void;
  onPlace: (module: CabinetModule) => void;
  onClose: () => void;
};

function totalSectionWidth(sections: CabinetSection[]) {
  return sections.reduce((sum, section) => sum + section.w, 0) || 1;
}

export default function CabinetConstructor({ initialModule, onSave, onPlace, onClose }: Props) {
  const [module, setModule] = useState(() => initialModule ? cloneCabinetModule(initialModule) : createCabinetModule());
  const [saved, setSaved] = useState(false);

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

  const totalWidth = totalSectionWidth(module.s);
  const cabinetLeft = 28;
  const cabinetTop = 22;
  const cabinetWidth = 344;
  const cabinetHeight = 178;
  const slidePanelCount = Math.max(2, Math.min(4, Math.round(module.W / 0.8)));
  const sectionRects = module.s.map((section, index) => {
    const width = cabinetWidth * section.w / totalWidth;
    const x = cabinetLeft + cabinetWidth * module.s.slice(0, index).reduce((sum, item) => sum + item.w, 0) / totalWidth;
    return { section, index, width, x };
  });

  return (
    <section className="cabinet-constructor" aria-label="Конструктор шкафного модуля">
      <header className="cabinet-header">
        <div><strong>КОНСТРУКТОР ШКАФНОГО МОДУЛЯ</strong><small>Параметры и секции по модели v43</small></div>
        <button type="button" aria-label="Закрыть конструктор" onClick={onClose}>×</button>
      </header>
      <div className="cabinet-preview-wrap">
        <svg className="cabinet-preview" viewBox="0 0 400 240" role="img" aria-label={`Фасад модуля ${module.name}`}>
          <rect x={cabinetLeft} y={cabinetTop} width={cabinetWidth} height={cabinetHeight} fill={module.bc} stroke="#d7e1ed" strokeWidth="2" />
          {!module.sl && sectionRects.map(({ section, index, width, x }) => {
            return (
              <g key={index}>
                {index > 0 && <line x1={x} y1={cabinetTop} x2={x} y2={cabinetTop + cabinetHeight} stroke="#111927" strokeWidth="4" />}
                {(section.t === 'drawers' || section.t === 'mix') && section.dr > 0
                  ? Array.from({ length: Math.max(1, section.dr) }, (_, drawerIndex) => (
                    <rect key={drawerIndex} x={x + 4} y={cabinetTop + 4 + drawerIndex * (cabinetHeight - 8) / Math.max(1, section.dr)} width={Math.max(0, width - 8)} height={(cabinetHeight - 8) / Math.max(1, section.dr)} fill={module.fc} stroke="#273243" strokeWidth="2" />
                  ))
                  : section.do !== 'none' && !module.sl && section.t !== 'drawers' && section.t !== 'mix'
                    ? Array.from({ length: section.do === 'double' ? 2 : 1 }, (_, doorIndex) => (
                      <rect key={doorIndex} x={x + width * doorIndex / (section.do === 'double' ? 2 : 1) + 3} y={cabinetTop + 3} width={width / (section.do === 'double' ? 2 : 1) - 6} height={cabinetHeight - 6} fill={section.gl ? '#93c8d6' : module.fc} fillOpacity={section.gl ? 0.72 : 1} stroke="#273243" strokeWidth="2" />
                    ))
                    : Array.from({ length: Math.max(1, section.sh) }, (_, shelfIndex) => (
                      <line key={shelfIndex} x1={x + 4} y1={cabinetTop + (shelfIndex + 1) * cabinetHeight / (Math.max(1, section.sh) + 1)} x2={x + width - 4} y2={cabinetTop + (shelfIndex + 1) * cabinetHeight / (Math.max(1, section.sh) + 1)} stroke={module.fc} strokeWidth="4" />
                    ))}
              </g>
            );
          })}
          {module.sl === 1 && Array.from({ length: slidePanelCount }, (_, index) => {
            const panelWidth = cabinetWidth / slidePanelCount;
            return <rect key={index} x={cabinetLeft + index * panelWidth + 3} y={cabinetTop + 3} width={panelWidth - 6} height={cabinetHeight - 6} fill={index % 2 ? module.fc : module.bc} stroke="#273243" strokeWidth="2" />;
          })}
          {module.top === 1 && module.tm !== 'none' && <rect x={cabinetLeft - 7} y={cabinetTop - 8} width={cabinetWidth + 14} height="9" fill={module.tm === 'wood' ? '#b07c46' : module.tm === 'steel' ? '#a8b2be' : module.tm === 'dark' ? '#4a5260' : '#b9bfc8'} />}
          {module.p > 0 && <rect x={cabinetLeft} y={cabinetTop + cabinetHeight} width={cabinetWidth} height={Math.max(2, Math.min(20, module.p * 100))} fill="#192230" />}
        </svg>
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
      <footer className="cabinet-actions">
        {saved && <span role="status">Модуль сохранён в библиотеку проекта</span>}
        <button type="button" onClick={onClose}>Отмена</button>
        <button type="button" onClick={() => { onSave(cloneCabinetModule(module)); setSaved(true); }}>Сохранить в библиотеку</button>
        <button type="button" className="primary" onClick={() => onPlace(cloneCabinetModule(module))}>Разместить на плане</button>
      </footer>
    </section>
  );
}
