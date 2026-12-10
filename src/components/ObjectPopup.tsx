import { useState } from 'react';
import type { Circuit, Floor, Item } from '../domain/types';
import { wallFrame } from '../domain/geometry';
import { clampOpeningsToWalls, setWallLength as applyWallLength } from '../domain/wall-editing';
import { resolveItemMove } from '../domain/placement';
import { autoLinkFloor } from '../domain/network';

type Selection = {
  kind: 'wall' | 'opening' | 'item' | 'node' | 'water' | 'vent' | 'shaft' | 'trunk' | 'room';
  id: string;
} | null;

type Props = {
  floor: Floor;
  circuits: Circuit[];
  selected: NonNullable<Selection>;
  style: { left: number; top: number };
  onChange: (updater: (current: Floor) => Floor, options?: { skipHistory?: boolean }) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onRotate: (delta: number) => void;
  onSaveLibrary: (item: Item) => void;
  onEditObject: (item: Item) => void;
  onCutList?: (item: Item) => void;
};

export default function ObjectPopup({
  floor, circuits, selected, style, onChange,
  onDelete, onDuplicate, onRotate, onSaveLibrary, onEditObject, onCutList,
}: Props) {
  const item = selected.kind === 'item' ? floor.items.find(candidate => candidate.id === selected.id) : undefined;
  const node = selected.kind === 'node' ? floor.nodes.find(candidate => candidate.id === selected.id) : undefined;
  const opening = selected.kind === 'opening' ? floor.openings.find(candidate => candidate.id === selected.id) : undefined;
  const openingWall = opening ? floor.walls.find(candidate => candidate.id === opening.wallId) : undefined;
  const wall = selected.kind === 'wall' ? floor.walls.find(candidate => candidate.id === selected.id) : undefined;
  const water = selected.kind === 'water' ? floor.waterNodes.find(candidate => candidate.id === selected.id) : undefined;
  const vent = selected.kind === 'vent' ? floor.ventNodes.find(candidate => candidate.id === selected.id) : undefined;
  const shaft = selected.kind === 'shaft' ? floor.shafts.find(candidate => candidate.id === selected.id) : undefined;
  const trunk = selected.kind === 'trunk' ? floor.trunks.find(candidate => candidate.id === selected.id) : undefined;

  const patchItem = (patch: Partial<Item>) => onChange(current => ({
    ...current,
    items: current.items.map(candidate => candidate.id === selected.id ? { ...candidate, ...patch } : candidate),
  }));
  const patchNode = (patch: Record<string, unknown>) => onChange(current => {
    const updated = {
      ...current,
      nodes: current.nodes.map(candidate => candidate.id === selected.id ? { ...candidate, ...patch } : candidate),
    };
    return 'feedId' in patch ? autoLinkFloor(updated, circuits) : updated;
  });
  const patchOpening = (patch: Record<string, unknown>) => onChange(current => ({
    ...current,
    openings: current.openings.map(candidate => candidate.id === selected.id ? { ...candidate, ...patch } : candidate),
  }));
  const patchWall = (patch: Record<string, unknown>) => onChange(current => ({
    ...current,
    walls: current.walls.map(candidate => candidate.id === selected.id ? { ...candidate, ...patch } : candidate),
  }));
  const [lengthDraft, setLengthDraft] = useState<{ id: string; value: string } | null>(null);
  const commitWallLength = () => {
    if (!wall || wall.arcMid || !lengthDraft || lengthDraft.id !== wall.id) {
      setLengthDraft(null);
      return;
    }
    const value = Number(lengthDraft.value.replace(',', '.'));
    setLengthDraft(null);
    if (!Number.isFinite(value) || value <= 0) return;
    onChange(current => {
      const walls = applyWallLength(current.walls, wall.id, value, 0.12);
      return { ...current, walls, openings: clampOpeningsToWalls(current.openings, walls) };
    });
  };
  const patchWater = (patch: Record<string, unknown>) => onChange(current => ({
    ...current,
    waterNodes: current.waterNodes.map(candidate => candidate.id === selected.id ? { ...candidate, ...patch } : candidate),
  }));
  const patchVent = (patch: Record<string, unknown>) => onChange(current => ({
    ...current,
    ventNodes: current.ventNodes.map(candidate => candidate.id === selected.id ? { ...candidate, ...patch } : candidate),
  }));
  const patchShaft = (patch: Record<string, unknown>) => onChange(current => ({
    ...current,
    shafts: current.shafts.map(candidate => candidate.id === selected.id ? { ...candidate, ...patch } : candidate),
  }));
  const patchTrunk = (patch: Record<string, unknown>) => onChange(current => ({
    ...current,
    trunks: current.trunks.map(candidate => candidate.id === selected.id ? { ...candidate, ...patch } : candidate),
  }));

  const title = item?.label ?? node?.label ?? opening?.type ?? wall?.kind ?? water?.note ?? vent?.note ?? shaft?.label ?? trunk?.label ?? 'Объект';

  return (
    <div className="plan-context-menu object-popup" style={style}>
      <strong>{title}</strong>
      <div className="object-popup-fields">
        {item && (
          <>
            <label className="wide">Название<input value={item.label} maxLength={80} onChange={event => patchItem({ label: event.target.value })} /></label>
            <label>Ш, м<input type="number" step="0.05" min="0.1" value={Number(item.w.toFixed(2))} onChange={event => patchItem({ w: Math.max(0.1, Number(event.target.value) || 0.1) })} /></label>
            <label>Г, м<input type="number" step="0.05" min="0.1" value={Number(item.h.toFixed(2))} onChange={event => patchItem({ h: Math.max(0.1, Number(event.target.value) || 0.1) })} /></label>
            <label>Низ z0, м<input type="number" step="0.05" min="0" value={Number(item.z0.toFixed(2))} onChange={event => patchItem({ z0: Math.max(0, Number(event.target.value) || 0) })} /></label>
            <label>Верх z1, м<input type="number" step="0.05" min="0" value={Number(item.z1.toFixed(2))} onChange={event => patchItem({ z1: Math.max(0, Number(event.target.value) || 0) })} /></label>
            <label>Поворот, °<input type="number" step="5" value={Math.round(item.rot)} onChange={event => patchItem({ rot: Number(event.target.value) || 0 })} /></label>
            <label>Мощность, Вт<input type="number" step="50" min="0" value={item.watt} onChange={event => patchItem({ watt: Math.max(0, Number(event.target.value) || 0) })} /></label>
            <label>Цвет<input type="color" value={item.color ?? '#b78354'} onChange={event => patchItem({ color: event.target.value })} /></label>
            {item.kind === 'sofa' && (
              <label>Спинка, м<input type="number" step="0.02" min="0.05" max="0.6" value={Number((item.back ?? 0.22).toFixed(2))} onChange={event => patchItem({ back: Math.max(0.05, Number(event.target.value) || 0.05) })} /></label>
            )}
          </>
        )}
        {node && (
          <>
            <label className="wide">Название<input value={node.label} maxLength={80} onChange={event => patchNode({ label: event.target.value })} /></label>
            <label>Высота, м<input type="number" step="0.05" value={Number(node.h.toFixed(2))} onChange={event => patchNode({ h: Number(event.target.value) || 0 })} /></label>
            <label>Количество<input type="number" step="1" min="1" value={node.count} onChange={event => patchNode({ count: Math.max(1, Number(event.target.value) || 1) })} /></label>
            <label className="wide">Группа питания
              <select value={node.circuitId ?? ''} onChange={event => patchNode({ circuitId: event.target.value || null })}>
                <option value="">Без группы</option>
                {circuits.map(circuit => <option key={circuit.id} value={circuit.id}>{circuit.tag} · {circuit.name}</option>)}
              </select>
            </label>
            <label className="wide">Подключение от
              <select value={node.feedId ?? ''} onChange={event => patchNode({ feedId: event.target.value || null })}>
                <option value="">Автоматически</option>
                {floor.nodes
                  .filter(candidate => candidate.id !== node.id && ['panel', 'jbox'].includes(candidate.kind))
                  .map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.label || candidate.kind}</option>)}
              </select>
            </label>
            {['switch', 'pass'].includes(node.kind) && (
              <label className="wide">Управляет светом (пунктир на плане)
                <span className="object-popup-checks">
                  {floor.nodes.filter(candidate => ['light', 'spot', 'led'].includes(candidate.kind)).map(light => (
                    <label key={light.id} className="check">
                      <input
                        type="checkbox"
                        checked={(node.controls ?? []).includes(light.id)}
                        onChange={event => {
                          const controls = event.target.checked
                            ? [...(node.controls ?? []), light.id]
                            : (node.controls ?? []).filter(id => id !== light.id);
                          patchNode({ controls });
                        }}
                      />
                      {light.label}
                    </label>
                  ))}
                </span>
              </label>
            )}
          </>
        )}
        {opening && (
          <>
            <label className="wide">Тип
              <select value={opening.type} onChange={event => patchOpening({ type: event.target.value })}>
                <option value="door">Дверь</option>
                <option value="slide">Купе</option>
                <option value="proem">Проём</option>
                <option value="glass">Стекло</option>
                <option value="window">Окно</option>
              </select>
            </label>
            {opening.type === 'door' && (
              <>
                <label>Сторона
                  <select value={opening.side ?? 1} onChange={event => patchOpening({ side: Number(event.target.value) })}>
                    <option value={1}>Сторона A</option>
                    <option value={-1}>Сторона B</option>
                  </select>
                </label>
                <label>Петли
                  <select value={opening.hinge ?? 'b'} onChange={event => patchOpening({ hinge: event.target.value })}>
                    <option value="a">У начала</option>
                    <option value="b">У конца</option>
                  </select>
                </label>
                <label className="wide">Посадка в толщине стены
                  <select value={opening.mount ?? 'center'} onChange={event => patchOpening({ mount: event.target.value })}>
                    <option value="center">По центру</option>
                    <option value="side-a">У стороны A</option>
                    <option value="side-b">У стороны B</option>
                  </select>
                </label>
              </>
            )}
            <label>Ширина, м<input type="number" step="0.05" min="0.1" max={openingWall ? wallFrame(openingWall).length : undefined} value={Number(opening.width.toFixed(2))} onChange={event => {
              const length = openingWall ? wallFrame(openingWall).length : opening.width;
              const width = Math.min(length, Math.max(0.1, Number(event.target.value) || 0.1));
              patchOpening({ width, offset: Math.max(width / 2, Math.min(length - width / 2, opening.offset)) });
            }} /></label>
            <label>Высота, м<input type="number" step="0.05" min="0" value={Number(opening.height.toFixed(2))} onChange={event => patchOpening({ height: Math.max(0, Number(event.target.value) || 0) })} /></label>
            <label>Порог, м<input type="number" step="0.05" min="0" value={Number(opening.sill.toFixed(2))} onChange={event => patchOpening({ sill: Math.max(0, Number(event.target.value) || 0) })} /></label>
            <label>Положение, м<input type="number" step="0.05" min={opening.width / 2} max={openingWall ? Math.max(opening.width / 2, wallFrame(openingWall).length - opening.width / 2) : undefined} value={Number(opening.offset.toFixed(2))} onChange={event => {
              const length = openingWall ? wallFrame(openingWall).length : opening.offset;
              patchOpening({ offset: Math.max(opening.width / 2, Math.min(length - opening.width / 2, Number(event.target.value) || opening.width / 2)) });
            }} /></label>
            {openingWall && (
              <label className="wide">Переместить по стене
                <input
                  type="range"
                  min={opening.width / 2}
                  max={Math.max(opening.width / 2, wallFrame(openingWall).length - opening.width / 2)}
                  step="0.01"
                  value={Math.max(opening.width / 2, Math.min(wallFrame(openingWall).length - opening.width / 2, opening.offset))}
                  onChange={event => patchOpening({ offset: Number(event.target.value) })}
                />
              </label>
            )}
          </>
        )}
        {wall && (
          <>
            {!wall.arcMid && (
              <label>Длина, м
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  value={lengthDraft?.id === wall.id ? lengthDraft.value : Number(wallFrame(wall).length.toFixed(2))}
                  onChange={event => setLengthDraft({ id: wall.id, value: event.target.value })}
                  onBlur={commitWallLength}
                  onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commitWallLength(); } }}
                />
              </label>
            )}
            {!wall.arcMid && <span className="object-popup-hint">Концы стены тянутся мышью; соседние стены сохраняют стык. Длина привязывается к сети стен.</span>}
            <label>Толщина, м<input type="number" step="0.02" min="0.05" value={Number(wall.thickness.toFixed(2))} onChange={event => patchWall({ thickness: Math.max(0.05, Number(event.target.value) || 0.05) })} /></label>
            <label>Высота, м<input type="number" step="0.05" min="0.1" value={Number(wall.height.toFixed(2))} onChange={event => patchWall({ height: Math.max(0.1, Number(event.target.value) || 0.1) })} /></label>
            <label className="wide">Тип
              <select value={wall.kind} onChange={event => patchWall({ kind: event.target.value })}>
                <option value="ext">Наружная стена</option>
                <option value="int">Внутренняя стена</option>
                <option value="part">Полуперегородка</option>
              </select>
            </label>
            <label className="wide">Материал
              <select value={wall.material ?? 'other'} onChange={event => patchWall({ material: event.target.value })}>
                <option value="concrete">Железобетон</option>
                <option value="brick">Кирпич</option>
                <option value="block">Блок</option>
                <option value="gypsum">Гипсокартон</option>
                <option value="wood">Дерево</option>
                <option value="glass">Стекло</option>
                <option value="other">Другое</option>
              </select>
            </label>
            <label className="check"><input type="checkbox" checked={wall.loadBearing ?? wall.kind === 'ext'} onChange={event => patchWall({ loadBearing: event.target.checked })} />Несущая</label>
            <label className="check"><input type="checkbox" checked={wall.demolishable ?? wall.kind !== 'ext'} onChange={event => patchWall({ demolishable: event.target.checked })} />Можно снести</label>
          </>
        )}
        {water && (
          <>
            <label className="wide">Название<input value={water.note} maxLength={80} onChange={event => patchWater({ note: event.target.value })} /></label>
            <label>Высота, м<input type="number" step="0.05" value={Number(water.h.toFixed(2))} onChange={event => patchWater({ h: Number(event.target.value) || 0 })} /></label>
            <label>Расход, л/с<input type="number" step="0.05" min="0" value={water.flow} onChange={event => patchWater({ flow: Math.max(0, Number(event.target.value) || 0) })} /></label>
            <label className="check"><input type="checkbox" checked={water.cold} onChange={event => patchWater({ cold: event.target.checked })} />ХВ</label>
            <label className="check"><input type="checkbox" checked={water.hot} onChange={event => patchWater({ hot: event.target.checked })} />ГВ</label>
            <label>Слив, мм<input type="number" step="10" min="0" value={water.drainDia} onChange={event => patchWater({ drainDia: Math.max(0, Number(event.target.value) || 0) })} /></label>
          </>
        )}
        {vent && (
          <>
            <label className="wide">Название<input value={vent.note} maxLength={80} onChange={event => patchVent({ note: event.target.value })} /></label>
            <label>Высота, м<input type="number" step="0.05" value={Number(vent.h.toFixed(2))} onChange={event => patchVent({ h: Number(event.target.value) || 0 })} /></label>
            <label>Расход, м³/ч<input type="number" step="10" min="0" value={vent.flow} onChange={event => patchVent({ flow: Math.max(0, Number(event.target.value) || 0) })} /></label>
            <label>Диаметр, мм<input type="number" step="10" min="0" value={vent.ductDia} onChange={event => patchVent({ ductDia: Math.max(0, Number(event.target.value) || 0) })} /></label>
            <label className="wide">Шахта
              <select value={vent.shaftId ?? ''} onChange={event => patchVent({ shaftId: event.target.value || null })}>
                <option value="">Не назначена</option>
                {floor.shafts.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.label}</option>)}
              </select>
            </label>
            <label className="check wide"><input type="checkbox" checked={vent.checkValve} onChange={event => patchVent({ checkValve: event.target.checked })} />Обратный клапан</label>
          </>
        )}
        {selected.kind === 'room' && (
          <label className="wide">Название помещения
            <input
              value={floor.roomNames[selected.id] ?? ''}
              placeholder="Кухня, спальня, санузел…"
              maxLength={40}
              onChange={event => onChange(current => ({
                ...current,
                roomNames: { ...current.roomNames, [selected.id]: event.target.value },
              }))}
            />
          </label>
        )}
        {shaft && (
          <>
            <label className="wide">Название<input value={shaft.label} maxLength={80} onChange={event => patchShaft({ label: event.target.value })} /></label>
            <label className="wide">Сечение, м²<input type="number" step="0.005" min="0.005" value={shaft.area} onChange={event => patchShaft({ area: Math.max(0.005, Number(event.target.value) || 0.005) })} /></label>
          </>
        )}
        {trunk && (
          <>
            <label className="wide">Название<input value={trunk.label} maxLength={80} onChange={event => patchTrunk({ label: event.target.value })} /></label>
            <label className="wide">Уровень
              <select value={trunk.level} onChange={event => patchTrunk({ level: event.target.value })}>
                <option value="floor">По полу</option>
                <option value="wall">По стене</option>
                <option value="ceil">Под потолком</option>
              </select>
            </label>
          </>
        )}
      </div>
      <div className="plan-context-buttons">
        {item && (
          <>
            <button type="button" onClick={onDuplicate}>Дублировать</button>
            <button type="button" onClick={() => onRotate(15)}>⟳ 15°</button>
            <button type="button" onClick={() => onRotate(-15)}>⟲ 15°</button>
            <button type="button" onClick={() => onSaveLibrary(item)}>В библиотеку</button>
            <button
              type="button"
              className="wide"
              title="Повернуть и притянуть вплотную к ближайшей стене (подгонка под встраивание)"
              onClick={() => {
                const result = resolveItemMove(floor, item, { x: item.x, y: item.y }, { magnet: true, alignToWall: true, magnetDistance: 0.6 });
                onChange(current => ({
                  ...current,
                  items: current.items.map(candidate => candidate.id === item.id ? { ...candidate, x: result.x, y: result.y, rot: result.rot } : candidate),
                }));
              }}
            >Прижать к стене</button>
            <button type="button" className="wide" onClick={() => onEditObject(item)}>Конструктор</button>
            {onCutList && (item.module || ['wardrobe', 'cab', 'commode', 'desk'].includes(item.kind)) && (
              <button type="button" className="wide" title="Спецификация деталей, усилений и раскрой по материалам" onClick={() => onCutList(item)}>Спецификация и раскрой</button>
            )}
          </>
        )}
        <button type="button" className="plan-context-delete wide" onClick={onDelete}>Удалить</button>
      </div>
    </div>
  );
}