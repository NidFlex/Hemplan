// src/components/ControlPanel.tsx — файл целиком (добавлены изоляция, деление стены, операции над наведённой трассой)
import { useState } from 'react';
import { createCabinetModule } from '../domain/cabinet';
import { wallFrame } from '../domain/geometry';
import { useStore } from '../state/store';
import type { Item } from '../domain/types';
import type { RouteKind } from '../domain/route-paths';

function NumberField({ label, value, step = 0.01, min = 0, onLive, onDone }: {
  label: string; value: number; step?: number; min?: number;
  onLive: (value: number) => void; onDone: () => void;
}) {
  return (
    <label className="cp-field">
      <span>{label}</span>
      <input
        type="number"
        value={Number.isFinite(value) ? Number(value.toFixed(3)) : 0}
        step={step}
        min={min}
        onChange={event => {
          const next = Number(event.target.value);
          if (Number.isFinite(next)) onLive(next);
        }}
        onBlur={onDone}
        onKeyDown={event => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); }}
      />
    </label>
  );
}

function Slider({ label, value, min, max, step, format, onChange }: {
  label: string; value: number; min: number; max: number; step: number;
  format: (value: number) => string; onChange: (value: number) => void;
}) {
  return (
    <label className="cp-slider">
      <span>{label}<strong>{format(value)}</strong></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={event => onChange(Number(event.target.value))} />
    </label>
  );
}

export default function ControlPanel() {
  const st = useStore();
  const floor = st.floor();
  const derived = st.derived;
  const settings = st.settings;
  const selection = st.selection;
  const [preset, setPreset] = useState('base');
  if (!floor) return null;

  const selectedItem = selection?.kind === 'item' ? floor.items.find(item => item.id === selection.id) : null;
  const selectedNode = selection?.kind === 'node' ? floor.nodes.find(node => node.id === selection.id) : null;
  const selectedWall = selection?.kind === 'wall' ? floor.walls.find(wall => wall.id === selection.id) : null;
  const selectedOpening = selection?.kind === 'opening' ? floor.openings.find(opening => opening.id === selection.id) : null;
  const selectedTrunk = selection?.kind === 'trunk' ? floor.trunks.find(trunk => trunk.id === selection.id) : null;
  const selectedRoom = selection?.kind === 'room' ? derived.rooms.find(room => room.id === selection.id) : null;

  const hoverRoute = st.hoverRoute ? derived.routes.find(route => route.key === st.hoverRoute) : null;
  const hoverKind: RouteKind | null = hoverRoute ? hoverRoute.kind : null;

  function liveItem(patch: Partial<Item>) {
    if (selectedItem) st.resizeItem(selectedItem.id, patch);
  }
  function doneItem() {
    st.commit(f => f, 'Размер предмета');
  }
  function splitSelectedWall() {
    if (!selectedWall) return;
    const mid = { x: (selectedWall.a.x + selectedWall.b.x) / 2, y: (selectedWall.a.y + selectedWall.b.y) / 2 };
    st.splitWall(selectedWall.id, mid);
  }

  return (
    <aside className={`control-panel ${st.rightOpen ? 'is-open' : ''}`} aria-label="Панель управления">
      <div className="cp-head">
        <strong>УПРАВЛЕНИЕ</strong>
        <button type="button" className="cp-close" onClick={() => st.togglePanel('right')} aria-label="Закрыть панель">×</button>
      </div>

      <div className="cp-scroll">
        <section className="cp-block">
          <div className="cp-title">ВЫБРАННЫЙ ОБЪЕКТ</div>
          {!selection && <p className="cp-empty">Кликните объект на плане, чтобы редактировать его параметры.</p>}
          {selectedItem && (
            <div className="cp-grid">
              <label className="cp-field cp-wide"><span>Название</span>
                <input value={selectedItem.label} onChange={e => liveItem({ label: e.target.value })} onBlur={doneItem} />
              </label>
              <NumberField label="Ширина, м" value={selectedItem.w} min={0.05} onLive={v => liveItem({ w: v })} onDone={doneItem} />
              <NumberField label="Глубина, м" value={selectedItem.h} min={0.05} onLive={v => liveItem({ h: v })} onDone={doneItem} />
              <NumberField label="Поворот, °" value={selectedItem.rot} step={5} min={-360} onLive={v => liveItem({ rot: v })} onDone={doneItem} />
              <NumberField label="Мощность, Вт" value={selectedItem.watt} step={50} onLive={v => liveItem({ watt: v })} onDone={doneItem} />
              <NumberField label="Низ, м" value={selectedItem.z0} onLive={v => liveItem({ z0: v, z1: v + (selectedItem.z1 - selectedItem.z0) })} onDone={doneItem} />
              <NumberField label="Верх, м" value={selectedItem.z1} onLive={v => liveItem({ z1: v })} onDone={doneItem} />
              <div className="cp-actions cp-wide">
                <button type="button" onClick={() => st.openCtor(selectedItem.id)}>Конструктор</button>
                <button type="button" onClick={() => st.addLibrary(selectedItem)}>В библиотеку</button>
                <button type="button" className="danger" onClick={st.removeSelection}>Удалить</button>
              </div>
            </div>
          )}
          {selectedNode && (
            <div className="cp-grid">
              <p className="cp-wide cp-note">{selectedNode.label} · {selectedNode.kind}</p>
              <NumberField label="Высота, м" value={selectedNode.h} onLive={v => st.commit(f => ({ ...f, nodes: f.nodes.map(n => n.id === selectedNode.id ? { ...n, h: v } : n) }))} onDone={() => {}} />
              <NumberField label="Кол-во" value={selectedNode.count} step={1} min={1} onLive={v => st.commit(f => ({ ...f, nodes: f.nodes.map(n => n.id === selectedNode.id ? { ...n, count: Math.round(v) } : n) }))} onDone={() => {}} />
              <label className="cp-field cp-wide"><span>Группа</span>
                <select value={selectedNode.circuitId ?? ''} onChange={e => st.commit(f => ({ ...f, nodes: f.nodes.map(n => n.id === selectedNode.id ? { ...n, circuitId: e.target.value || null } : n) }))}>
                  <option value="">Не назначена</option>
                  {st.project?.circuits.map(c => <option key={c.id} value={c.id}>{c.tag} · {c.name}</option>)}
                </select>
              </label>
              <div className="cp-actions cp-wide">
                <button type="button" onClick={() => st.setFeedPick(selectedNode.id)}>Питание…</button>
                <button type="button" className="danger" onClick={st.removeSelection}>Удалить</button>
              </div>
            </div>
          )}
          {selectedWall && (
            <div className="cp-grid">
              <NumberField label="Толщина, м" value={selectedWall.thickness} min={0.05} onLive={v => st.updateWall(selectedWall.id, { thickness: v })} onDone={() => {}} />
              <NumberField label="Высота, м" value={selectedWall.height} min={1.9} onLive={v => st.updateWall(selectedWall.id, { height: v })} onDone={() => {}} />
              <label className="cp-field cp-wide"><span>Тип</span>
                <select value={selectedWall.kind} onChange={e => st.updateWall(selectedWall.id, { kind: e.target.value as 'ext' | 'int' | 'part' })}>
                  <option value="ext">Несущая</option><option value="int">Перегородка</option><option value="part">Лёгкая</option>
                </select>
              </label>
              <p className="cp-wide cp-note">Длина: {wallFrame(selectedWall).length.toFixed(2)} м</p>
              <div className="cp-actions cp-wide">
                <button type="button" onClick={() => st.addOpening(selectedWall.id, 'door', 0.5, 0.8)}>Проём</button>
                <button type="button" onClick={() => st.addOpening(selectedWall.id, 'window', 0.8, 1.2)}>Окно</button>
                <button type="button" onClick={splitSelectedWall}>Разделить</button>
                <button type="button" className="danger" onClick={st.removeSelection}>Удалить</button>
              </div>
            </div>
          )}
          {selectedOpening && (
            <div className="cp-grid">
              <NumberField label="Отступ, м" value={selectedOpening.offset} onLive={v => st.updateOpening(selectedOpening.id, { offset: v })} onDone={() => {}} />
              <NumberField label="Ширина, м" value={selectedOpening.width} min={0.3} onLive={v => st.updateOpening(selectedOpening.id, { width: v })} onDone={() => {}} />
              <NumberField label="Высота, м" value={selectedOpening.height} min={0.5} onLive={v => st.updateOpening(selectedOpening.id, { height: v })} onDone={() => {}} />
              <NumberField label="Порог, м" value={selectedOpening.sill} onLive={v => st.updateOpening(selectedOpening.id, { sill: v })} onDone={() => {}} />
              <label className="cp-field cp-wide"><span>Тип</span>
                <select value={selectedOpening.type} onChange={e => st.updateOpening(selectedOpening.id, { type: e.target.value as 'door' | 'window' | 'slide' | 'proem' | 'glass' })}>
                  <option value="door">Дверь</option><option value="window">Окно</option><option value="slide">Раздвижная</option><option value="proem">Проём</option><option value="glass">Стекло</option>
                </select>
              </label>
              <div className="cp-actions cp-wide"><button type="button" className="danger" onClick={st.removeSelection}>Удалить</button></div>
            </div>
          )}
          {selectedTrunk && (
            <div className="cp-grid">
              <p className="cp-wide cp-note">{selectedTrunk.label} · {selectedTrunk.members.length} участников</p>
              <label className="cp-field cp-wide"><span>Уровень</span>
                <select value={String(selectedTrunk.level)} onChange={e => {
                  const value = e.target.value;
                  const level = value === 'floor' || value === 'wall' || value === 'ceil' ? value : Number(value);
                  st.commit(f => ({ ...f, trunks: f.trunks.map(t => t.id === selectedTrunk.id ? { ...t, level, manual: true } : t) }));
                }}>
                  <option value="ceil">За потолком</option><option value="wall">По стене</option><option value="floor">В стяжке</option>
                </select>
              </label>
              <div className="cp-actions cp-wide">
                <button type="button" onClick={() => st.setIsolated(st.isolated === selectedTrunk.id ? null : selectedTrunk.id)}>
                  {st.isolated === selectedTrunk.id ? 'Снять изоляцию' : 'Изолировать'}
                </button>
                <button type="button" className="danger" onClick={st.removeSelection}>Удалить</button>
              </div>
            </div>
          )}
          {selectedRoom && (
            <div className="cp-grid">
              <label className="cp-field cp-wide"><span>Помещение</span>
                <input defaultValue={selectedRoom.name} onBlur={e => { if (e.target.value.trim()) st.renameRoom(selectedRoom.key, e.target.value.trim()); }} />
              </label>
              <p className="cp-wide cp-note">{selectedRoom.area.toFixed(1)} м²</p>
            </div>
          )}
        </section>

        {hoverRoute && hoverKind && (
          <section className="cp-block">
            <div className="cp-title">НАВЕДЁННАЯ ТРАССА · {hoverRoute.key}</div>
            <div className="cp-actions">
              <button type="button" onClick={() => st.straightenRoute(hoverKind, hoverRoute.id)}>Выпрямить</button>
              <button type="button" onClick={() => st.resetRoute(hoverKind, hoverRoute.id)}>Сбросить</button>
              {hoverKind === 'trunk' && <button type="button" className="danger" onClick={() => st.deleteTrunk(hoverRoute.id)}>Удалить</button>}
            </div>
          </section>
        )}

        <section className="cp-block">
          <div className="cp-title">ИНЖЕНЕРНЫЕ ОПЕРАЦИИ</div>
          <div className="cp-buttons">
            <button type="button" onClick={st.autoRoute}>Авторазводка</button>
            <button type="button" onClick={st.autoBoxes}>Автокоробки</button>
            <button type="button" onClick={st.fixPower}>Питание 380</button>
            <button type="button" onClick={() => st.doWallAll()}>По стенам</button>
            <button type="button" onClick={st.doPushOut}>Отвести</button>
            <button type="button" onClick={st.doPullIn}>Прижать</button>
            <button type="button" onClick={st.doClamp}>По сетке</button>
            <button type="button" onClick={st.doMount}>На стены</button>
            <button type="button" onClick={st.simplifyAll}>Упростить</button>
            <button type="button" onClick={st.resetAllRoutes}>Сброс трасс</button>
            <button type="button" onClick={() => st.commit(f => buildTrunks(f), 'Магистрали построены')}>Магистрали</button>
            <button type="button" onClick={() => st.addManualTrunk([{ x: floor.collector.x, y: floor.collector.y }, { x: floor.collector.x + 2, y: floor.collector.y }], st.trunkSys)}>＋ Магистраль</button>
          </div>
          <div className="cp-stats">
            <span>Трассы: {derived.routes.length}</span>
            <span>Врезки: {derived.taps}</span>
            <span className={derived.wallRoutes ? 'warn' : ''}>Режут стену: {derived.wallRoutes}</span>
            <span className={derived.clashes.length ? 'warn' : ''}>Коллизии: {derived.clashes.length}</span>
          </div>
        </section>

        <section className="cp-block">
          <div className="cp-title">ПАРАМЕТРЫ СЦЕНЫ</div>
          <Slider label="Высота стен" value={settings.wallHeight} min={2.4} max={4} step={0.05} format={v => `${v.toFixed(2)} м`} onChange={v => st.setSetting('wallHeight', v)} />
          <Slider label="Плита" value={settings.slab} min={2.4} max={4} step={0.05} format={v => `${v.toFixed(2)} м`} onChange={v => st.setSetting('slab', v)} />
          <Slider label="Пирог пола" value={settings.floorPie} min={0} max={0.3} step={0.01} format={v => `${Math.round(v * 100)} см`} onChange={v => st.setSetting('floorPie', v)} />
          <Slider label="Потолок" value={settings.ceilDrop} min={0} max={0.4} step={0.01} format={v => `${Math.round(v * 100)} см`} onChange={v => st.setSetting('ceilDrop', v)} />
          <Slider label="Радиус изгиба" value={settings.filletRadius} min={0} max={0.35} step={0.01} format={v => `${Math.round(v * 100)} см`} onChange={v => st.setSetting('filletRadius', v)} />
          <Slider label="Магнит" value={settings.magnetDistance} min={0} max={0.2} step={0.01} format={v => `${Math.round(v * 100)} см`} onChange={v => st.setSetting('magnetDistance', v)} />
          <Slider label="Шаг сетки" value={settings.grid} min={0.01} max={0.2} step={0.01} format={v => `${Math.round(v * 100)} см`} onChange={v => st.setSetting('grid', v)} />
          <label className="cp-field"><span>Уровень трасс</span>
            <select value={settings.routeLevel} onChange={e => st.setSetting('routeLevel', e.target.value)}>
              <option value="floor">В стяжке</option><option value="wall">По стене</option><option value="ceil">За потолком</option>
            </select>
          </label>
          <label className="cp-field"><span>Система магистралей</span>
            <select value={st.trunkSys} onChange={e => st.setTrunkSys(e.target.value as 'elec' | 'water' | 'drain' | 'vent')}>
              <option value="elec">Электрика</option><option value="water">Вода</option><option value="drain">Слив</option><option value="vent">Вентиляция</option>
            </select>
          </label>
          <div className="cp-toggles">
            <label><input type="checkbox" checked={settings.magnet} onChange={e => st.setSetting('magnet', e.target.checked)} />Магнит</label>
            <label><input type="checkbox" checked={settings.heatmap} onChange={e => st.setSetting('heatmap', e.target.checked)} />Тепловая карта</label>
            <label><input type="checkbox" checked={settings.sound} onChange={e => st.setSetting('sound', e.target.checked)} />Звук</label>
          </div>
          <div className="cp-sub">
            {(['elec', 'water', 'drain', 'vent', 'light', 'low'] as const).map(key => (
              <label key={key} className={`sub-${key}`}>
                <input type="checkbox" checked={settings.sub[key] !== false} onChange={e => st.setSub(key, e.target.checked)} />
                {key === 'elec' ? 'ЭМ' : key === 'water' ? 'ХВ/ГВ' : key === 'drain' ? 'Слив' : key === 'vent' ? 'ОВ' : key === 'light' ? 'Свет' : 'Слаботочка'}
              </label>
            ))}
          </div>
          <p className="cp-note">Чистая высота: {derived.clearHeight.toFixed(2)} м · уровень трасс: {derived.level.toFixed(2)} м</p>
        </section>

        <section className="cp-block">
          <div className="cp-title">КОНСТРУКТОР ШКАФА</div>
          <label className="cp-field"><span>Пресет</span>
            <select value={preset} onChange={e => { setPreset(e.target.value); st.setSpec(createCabinetModule(e.target.value)); }}>
              <option value="base">Нижний шкаф</option><option value="drawers">Тумба с ящиками</option>
              <option value="wall">Навесной</option><option value="tall">Пенал</option><option value="open">Открытый</option><option value="tv">ТВ-тумба</option>
            </select>
          </label>
          <Slider label="Ширина" value={st.ctor.spec.W} min={0.3} max={1.2} step={0.05} format={v => `${v.toFixed(2)} м`} onChange={v => st.setSpec({ W: v })} />
          <Slider label="Глубина" value={st.ctor.spec.D} min={0.3} max={0.7} step={0.02} format={v => `${v.toFixed(2)} м`} onChange={v => st.setSpec({ D: v })} />
          <Slider label="Высота корпуса" value={st.ctor.spec.H} min={0.3} max={2.2} step={0.05} format={v => `${v.toFixed(2)} м`} onChange={v => st.setSpec({ H: v })} />
          <div className="cp-actions">
            <button type="button" onClick={st.applyCtor}>Поставить</button>
            <button type="button" onClick={st.ctorToLibrary}>В библиотеку</button>
          </div>
        </section>
      </div>
    </aside>
  );
}
