import { useState } from 'react';
import type {
  Circuit,
  Floor,
  Opening,
  Trunk,
  Wall,
} from '../domain/types';
import type { CatalogEntry } from '../domain/catalog';
import { cabinetCatalogEntry, createCabinetModule, type CabinetModule } from '../domain/cabinet';
import { resolveItemMove } from '../domain/placement';
import CabinetConstructor from './CabinetConstructor';
import FurnitureConstructor from './FurnitureConstructor';

type Selection =
  | { kind: 'wall'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'item'; id: string }
  | { kind: 'node'; id: string }
  | { kind: 'water'; id: string }
  | { kind: 'vent'; id: string }
  | { kind: 'shaft'; id: string }
  | { kind: 'trunk'; id: string }
  | { kind: 'room'; id: string }
  | null;

type Tool = 'select' | 'wall' | 'room' | 'contour' | 'poly' | 'measure' | 'delete' | 'route' | 'trunk' | 'place';

type Props = {
  floor: Floor;
  circuits: Circuit[];
  settings: Record<string, unknown>;
  selected: Selection;
  tool: Tool;
  placement: CatalogEntry | null;
  routeHeight: number;
  routeFillet: number;
  showHeatmap: boolean;
  planView: '2d' | '3d';
  onSelect: (selection: Selection) => void;
  onChange: (update: (floor: Floor) => Floor) => void;
  onUpdateSetting: (key: string, value: string | number | boolean) => void;
  onSetTool: (tool: Tool) => void;
  onBeginPlacement: (entry: CatalogEntry) => void;
  onCancelPlacement: () => void;
  onToggleHeatmap: () => void;
  onSaveCabinet: (module: CabinetModule) => void;
  onAutoLink: () => void;
  onAutoWater: () => void;
  onAutoVent: () => void;
  onBuildTrunks: () => void;
  onClearRoutes: () => void;
};

export default function ControlPanel({
  floor,
  circuits,
  settings,
  selected,
  showHeatmap,
  planView,
  onChange,
  onUpdateSetting,
  onToggleHeatmap,
  onSaveCabinet,
  onBeginPlacement,
  onAutoLink,
  onAutoWater,
  onAutoVent,
  onBuildTrunks,
  onClearRoutes,
}: Props) {
  const [cabinetOpen, setCabinetOpen] = useState(false);
  const [cabinetInitial, setCabinetInitial] = useState<CabinetModule | undefined>(undefined);
  const [furnitureOpen, setFurnitureOpen] = useState(false);
  const hasInspector = selected != null &&
    ['item', 'node', 'water', 'vent', 'shaft', 'wall', 'opening', 'trunk'].includes(selected.kind);

  // ===== Чтение настроек физики =====
  const physics = {
    wallsSolid: Boolean(settings['physics.wallsSolid'] ?? true),
    wallMagnet: Boolean(settings['physics.wallMagnet'] ?? true),
    itemCollision: Boolean(settings['physics.itemCollision'] ?? true),
    surfaceSnap: Boolean(settings['physics.surfaceSnap'] ?? false),
    magnetThreshold: Number(settings['physics.magnetThreshold'] ?? 0.08),
    wallGap: Number(settings['physics.wallGap'] ?? 0.02),
  };

  // ===== Чтение настроек высоты квартиры =====
  const height = {
    slab: Number(settings['height.slab'] ?? 2.85),
    floorPie: Number(settings['height.floorPie'] ?? 0.08),
    ceilDrop: Number(settings['height.ceilDrop'] ?? 0.07),
    routeLevel: String(settings['height.routeLevel'] ?? 'ceil'),
  };

  // ===== Чтение настроек 3D-сцены =====
  const scene3d = {
    scale: Number(settings['scene3d.scale'] ?? 100),
    rotation: Number(settings['scene3d.rotation'] ?? 35),
    tilt: Number(settings['scene3d.tilt'] ?? 58),
    wallHeight: Number(settings['scene3d.wallHeight'] ?? 2.7),
    cutaway: Number(settings['scene3d.cutaway'] ?? 16),
    heightSpread: Number(settings['scene3d.heightSpread'] ?? 0),
    glow: Number(settings['scene3d.glow'] ?? 55),
    flowSpeed: Number(settings['scene3d.flowSpeed'] ?? 1.0),
    flow: Boolean(settings['scene3d.flow'] ?? true),
    trunkThickness: Number(settings['scene3d.trunkThickness'] ?? 2),
    quality: String(settings['scene3d.quality'] ?? 'balanced'),
    cutNearWalls: Boolean(settings['scene3d.cutNearWalls'] ?? false),
    grid: Boolean(settings['scene3d.grid'] ?? true),
    shadows: Boolean(settings['scene3d.shadows'] ?? true),
    wireframe: Boolean(settings['scene3d.wireframe'] ?? false),
    dimensions: Boolean(settings['scene3d.dimensions'] ?? true),
  };

  const selectedItem = selected?.kind === 'item' ? floor.items.find(i => i.id === selected.id) : null;
  const selectedNode = selected?.kind === 'node' ? floor.nodes.find(n => n.id === selected.id) : null;
  const selectedWaterNode = selected?.kind === 'water' ? floor.waterNodes.find(n => n.id === selected.id) : null;
  const selectedVentNode = selected?.kind === 'vent' ? floor.ventNodes.find(n => n.id === selected.id) : null;
  const selectedShaft = selected?.kind === 'shaft' ? floor.shafts.find(s => s.id === selected.id) : null;
  const selectedWall = selected?.kind === 'wall' ? floor.walls.find(w => w.id === selected.id) : null;
  const selectedOpening = selected?.kind === 'opening' ? floor.openings.find(o => o.id === selected.id) : null;
  const selectedTrunk = selected?.kind === 'trunk' ? floor.trunks.find(t => t.id === selected.id) : null;

  const globalWallHeight = typeof settings.wallHeight === 'number' ? settings.wallHeight : 2.7;
  const filletRadius = typeof settings.filletRadius === 'number' ? settings.filletRadius : 0.12;

  function handleSaveCabinet(module: CabinetModule) {
    onSaveCabinet(module);
  }

  function handlePlaceCabinet(module: CabinetModule) {
    const entry = cabinetCatalogEntry(module);
    onBeginPlacement(entry);
    setCabinetOpen(false);
    setCabinetInitial(undefined);
  }

  // ===== Массовые операции физики =====
  function clampAllItems() {
    const updatedItems = floor.items.map(item => {
      const result = resolveItemMove(
        floor,
        item,
        { x: item.x, y: item.y },
        {
          magnet: physics.wallMagnet,
          alignToWall: physics.wallsSolid,
          magnetDistance: physics.magnetThreshold,
          wallGap: physics.wallGap,
        },
      );
      if (!result.ok) return item;
      return { ...item, x: result.x, y: result.y, rot: result.rot };
    });
    onChange(current => ({ ...current, items: updatedItems }));
  }

  function spreadItems() {
    const gap = physics.wallGap + 0.05;
    const updatedItems = floor.items.map(item => {
      const result = resolveItemMove(
        floor,
        item,
        { x: item.x, y: item.y },
        {
          magnet: physics.wallMagnet,
          alignToWall: physics.wallsSolid,
          magnetDistance: physics.magnetThreshold,
          wallGap: gap,
        },
      );
      if (!result.ok) return item;
      return { ...item, x: result.x, y: result.y, rot: result.rot };
    });
    onChange(current => ({ ...current, items: updatedItems }));
  }

  // ===== Операции высоты квартиры =====
  function rerouteAll() {
    // Сначала очистить старые трассы и автоматические магистрали
    onChange(current => ({
      ...current,
      links: [],
      trunks: current.trunks.filter(trunk => trunk.manual),
    }));
    // Затем запустить авторазводку на чистом этаже
    setTimeout(() => {
      onAutoLink();
      setTimeout(() => onBuildTrunks(), 50);
    }, 50);
  }

  // Сдвигает только ПРОМЕЖУТОЧНЫЕ waypoints к центру, сохраняя ортогональность
  function pullTrunksInward() {
    const xs = floor.walls.flatMap(w => [w.a.x, w.b.x]);
    const ys = floor.walls.flatMap(w => [w.a.y, w.b.y]);
    if (!xs.length) return;
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;

    onChange(current => {
      // Сдвигаем промежуточные waypoints у links (трасс между узлами)
      const newLinks = current.links.map(link => {
        if (link.waypoints.length < 1) return link;
        const pulled = link.waypoints.map(point => {
          const dx = cx - point.x;
          const dy = cy - point.y;
          const factor = 0.15;
          return { x: point.x + dx * factor, y: point.y + dy * factor };
        });
        return { ...link, waypoints: pulled };
      });

      // Сдвигаем waypoints у trunks (магистралей)
      const newTrunks = current.trunks.map(trunk => {
        if (trunk.waypoints.length < 2) return trunk;
        const pulled = trunk.waypoints.map(point => {
          const dx = cx - point.x;
          const dy = cy - point.y;
          const factor = 0.15;
          return { x: point.x + dx * factor, y: point.y + dy * factor };
        });
        return { ...trunk, waypoints: pulled, manual: true };
      });

      return { ...current, links: newLinks, trunks: newTrunks };
    });
  }

  function setAllTrunksToCeiling() {
    const targetLevel: Trunk['level'] = 'ceil';
    onChange(current => ({
      ...current,
      trunks: current.trunks.map(trunk => ({ ...trunk, level: targetLevel, manual: true })),
    }));
    onUpdateSetting('height.routeLevel', 'ceil');
  }

  // ===== Сброс 3D =====
  function resetScene3D() {
    onUpdateSetting('scene3d.scale', 100);
    onUpdateSetting('scene3d.rotation', 35);
    onUpdateSetting('scene3d.tilt', 58);
    onUpdateSetting('scene3d.wallHeight', 2.7);
    onUpdateSetting('scene3d.cutaway', 16);
    onUpdateSetting('scene3d.heightSpread', 0);
    onUpdateSetting('scene3d.glow', 55);
    onUpdateSetting('scene3d.flowSpeed', 1.0);
    onUpdateSetting('scene3d.flow', true);
    onUpdateSetting('scene3d.trunkThickness', 2);
    onUpdateSetting('scene3d.quality', 'balanced');
    onUpdateSetting('scene3d.cutNearWalls', false);
    onUpdateSetting('scene3d.grid', true);
    onUpdateSetting('scene3d.shadows', true);
    onUpdateSetting('scene3d.wireframe', false);
    onUpdateSetting('scene3d.dimensions', true);
  }

  function exportFrame() {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas.plan-3d-canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `electroplan-3d-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  return (
    <section className="control-panel">
      {/* ===== ФИЗИКА РАССТАНОВКИ ===== */}
      <div className="control-section">
        <strong>ФИЗИКА РАССТАНОВКИ</strong>
        <label className="control-toggle">
          <input
            type="checkbox"
            checked={physics.wallsSolid}
            onChange={event => onUpdateSetting('physics.wallsSolid', event.target.checked)}
          />
          <span>Стены непроходимы</span>
        </label>
        <label className="control-toggle">
          <input
            type="checkbox"
            checked={physics.wallMagnet}
            onChange={event => onUpdateSetting('physics.wallMagnet', event.target.checked)}
          />
          <span>Магнит к стенам</span>
        </label>
        <label className="control-toggle">
          <input
            type="checkbox"
            checked={physics.itemCollision}
            onChange={event => onUpdateSetting('physics.itemCollision', event.target.checked)}
          />
          <span>Мебель не пересекается</span>
        </label>
        <label className="control-toggle">
          <input
            type="checkbox"
            checked={physics.surfaceSnap}
            onChange={event => onUpdateSetting('physics.surfaceSnap', event.target.checked)}
          />
          <span>Ставить на поверхности</span>
        </label>
        <label>
          <span>Порог прилипания (см)</span>
          <input
            type="range"
            min="0"
            max="20"
            step="1"
            value={Math.round(physics.magnetThreshold * 100)}
            onChange={event => onUpdateSetting('physics.magnetThreshold', Number(event.target.value) / 100)}
          />
          <strong>{Math.round(physics.magnetThreshold * 100)}</strong>
        </label>
        <label>
          <span>Зазор от стены (мм)</span>
          <input
            type="range"
            min="0"
            max="50"
            step="1"
            value={Math.round(physics.wallGap * 1000)}
            onChange={event => onUpdateSetting('physics.wallGap', Number(event.target.value) / 1000)}
          />
          <strong>{Math.round(physics.wallGap * 1000)}</strong>
        </label>
        <div className="control-buttons">
          <button type="button" onClick={clampAllItems}>Прижать всё</button>
          <button type="button" onClick={spreadItems}>Разнести</button>
        </div>
      </div>

      {/* ===== ВЫСОТА КВАРТИРЫ ===== */}
      <div className="control-section">
        <strong>ВЫСОТА КВАРТИРЫ</strong>
        <label>
          <span>Плита перекрытия (см)</span>
          <input
            type="range"
            min="200"
            max="400"
            step="1"
            value={Math.round(height.slab * 100)}
            onChange={event => onUpdateSetting('height.slab', Number(event.target.value) / 100)}
          />
          <strong>{Math.round(height.slab * 100)}</strong>
        </label>
        <label>
          <span>Пирог пола (см)</span>
          <input
            type="range"
            min="0"
            max="30"
            step="1"
            value={Math.round(height.floorPie * 100)}
            onChange={event => onUpdateSetting('height.floorPie', Number(event.target.value) / 100)}
          />
          <strong>{Math.round(height.floorPie * 100)}</strong>
        </label>
        <label>
          <span>Опуск потолка (см)</span>
          <input
            type="range"
            min="0"
            max="40"
            step="1"
            value={Math.round(height.ceilDrop * 100)}
            onChange={event => onUpdateSetting('height.ceilDrop', Number(event.target.value) / 100)}
          />
          <strong>{Math.round(height.ceilDrop * 100)}</strong>
        </label>
        <label>
          <span>Уровень трасс</span>
          <select
            value={height.routeLevel}
            onChange={event => onUpdateSetting('height.routeLevel', event.target.value)}
          >
            <option value="ceil">Запотолочный</option>
            <option value="wall">По стенам</option>
            <option value="floor">В стяжке</option>
          </select>
        </label>
        <div className="control-buttons">
          <button type="button" onClick={rerouteAll}>Перетрассировать</button>
          <button type="button" onClick={pullTrunksInward}>Втянуть внутрь</button>
          <button type="button" onClick={setAllTrunksToCeiling}>Под потолок</button>
        </div>
      </div>

      {/* ===== НАСТРОЙКИ 3D-СЦЕНЫ ===== */}
      {planView === '3d' && (
        <div className="control-section">
          <strong>НАСТРОЙКИ 3D-СЦЕНЫ</strong>
          <label>
            <span>Масштаб (%)</span>
            <input
              type="range"
              min="50"
              max="200"
              step="1"
              value={scene3d.scale}
              onChange={event => onUpdateSetting('scene3d.scale', Number(event.target.value))}
            />
            <strong>{scene3d.scale}</strong>
          </label>
          <label>
            <span>Поворот (°)</span>
            <input
              type="range"
              min="0"
              max="360"
              step="1"
              value={scene3d.rotation}
              onChange={event => onUpdateSetting('scene3d.rotation', Number(event.target.value))}
            />
            <strong>{scene3d.rotation}</strong>
          </label>
          <label>
            <span>Наклон (°)</span>
            <input
              type="range"
              min="25"
              max="78"
              step="1"
              value={scene3d.tilt}
              onChange={event => onUpdateSetting('scene3d.tilt', Number(event.target.value))}
            />
            <strong>{scene3d.tilt}</strong>
          </label>
          <label>
            <span>Высота стен (м)</span>
            <input
              type="range"
              min="2.4"
              max="4"
              step="0.1"
              value={scene3d.wallHeight}
              onChange={event => onUpdateSetting('scene3d.wallHeight', Number(event.target.value))}
            />
            <strong>{scene3d.wallHeight.toFixed(1)}</strong>
          </label>
          <label>
            <span>Срез передних стен (см)</span>
            <input
              type="range"
              min="0"
              max="30"
              step="1"
              value={scene3d.cutaway}
              onChange={event => onUpdateSetting('scene3d.cutaway', Number(event.target.value))}
            />
            <strong>{scene3d.cutaway}</strong>
          </label>
          <label>
            <span>Разнос по высоте (%)</span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={scene3d.heightSpread}
              onChange={event => onUpdateSetting('scene3d.heightSpread', Number(event.target.value))}
            />
            <strong>{scene3d.heightSpread}</strong>
          </label>
          <label>
            <span>Свечение трасс (%)</span>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value={scene3d.glow}
              onChange={event => onUpdateSetting('scene3d.glow', Number(event.target.value))}
            />
            <strong>{scene3d.glow}</strong>
          </label>
          <label>
            <span>Толщина трасс (px)</span>
            <input
              type="range"
              min="1"
              max="5"
              step="1"
              value={scene3d.trunkThickness}
              onChange={event => onUpdateSetting('scene3d.trunkThickness', Number(event.target.value))}
            />
            <strong>{scene3d.trunkThickness}</strong>
          </label>
          <label>
            <span>Качество рендера</span>
            <select
              value={scene3d.quality}
              onChange={event => onUpdateSetting('scene3d.quality', event.target.value)}
            >
              <option value="fast">Быстрое</option>
              <option value="balanced">Сбалансированное</option>
              <option value="high">Высокое</option>
            </select>
          </label>
          <label className="control-toggle">
            <input
              type="checkbox"
              checked={scene3d.cutNearWalls}
              onChange={event => onUpdateSetting('scene3d.cutNearWalls', event.target.checked)}
            />
            <span>Срезать стены у камеры</span>
          </label>
          <label className="control-toggle">
            <input
              type="checkbox"
              checked={scene3d.grid}
              onChange={event => onUpdateSetting('scene3d.grid', event.target.checked)}
            />
            <span>Сетка</span>
          </label>
          <label className="control-toggle">
            <input
              type="checkbox"
              checked={scene3d.shadows}
              onChange={event => onUpdateSetting('scene3d.shadows', event.target.checked)}
            />
            <span>Тени</span>
          </label>
          <label className="control-toggle">
            <input
              type="checkbox"
              checked={scene3d.wireframe}
              onChange={event => onUpdateSetting('scene3d.wireframe', event.target.checked)}
            />
            <span>Каркас / wireframe</span>
          </label>
          <label className="control-toggle">
            <input
              type="checkbox"
              checked={scene3d.dimensions}
              onChange={event => onUpdateSetting('scene3d.dimensions', event.target.checked)}
            />
            <span>Размеры и подписи</span>
          </label>
          <div className="control-buttons">
            <button type="button" onClick={resetScene3D}>Сброс</button>
            <button type="button" onClick={exportFrame}>Кадр (PNG)</button>
          </div>
        </div>
      )}

      {/* ===== ИНСПЕКТОР ОБЪЕКТА ===== */}
      <div className="control-section">
        <strong>ИНСПЕКТОР ОБЪЕКТА</strong>
        {selectedItem && (
          <div className="inspector-item">
            <label>
              <span>Название</span>
              <input
                type="text"
                value={selectedItem.label}
                onChange={event => {
                  onChange(current => ({
                    ...current,
                    items: current.items.map(item =>
                      item.id === selectedItem.id ? { ...item, label: event.target.value } : item
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Мощность (Вт)</span>
              <input
                type="number"
                min="0"
                value={selectedItem.watt}
                onChange={event => {
                  const watt = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    items: current.items.map(item =>
                      item.id === selectedItem.id ? { ...item, watt } : item
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Ширина (м)</span>
              <input
                type="number"
                step="0.01"
                min="0.1"
                value={selectedItem.w}
                onChange={event => {
                  const w = Math.max(0.1, Number(event.target.value) || 0.1);
                  onChange(current => ({
                    ...current,
                    items: current.items.map(item =>
                      item.id === selectedItem.id ? { ...item, w } : item
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Глубина (м)</span>
              <input
                type="number"
                step="0.01"
                min="0.1"
                value={selectedItem.h}
                onChange={event => {
                  const h = Math.max(0.1, Number(event.target.value) || 0.1);
                  onChange(current => ({
                    ...current,
                    items: current.items.map(item =>
                      item.id === selectedItem.id ? { ...item, h } : item
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Высота низа z0 (м)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={selectedItem.z0}
                onChange={event => {
                  const z0 = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    items: current.items.map(item =>
                      item.id === selectedItem.id ? { ...item, z0 } : item
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Высота верха z1 (м)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={selectedItem.z1}
                onChange={event => {
                  const z1 = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    items: current.items.map(item =>
                      item.id === selectedItem.id ? { ...item, z1 } : item
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Поворот (°)</span>
              <input
                type="number"
                step="1"
                min="-360"
                max="360"
                value={selectedItem.rot}
                onChange={event => {
                  const rot = Number(event.target.value) || 0;
                  onChange(current => ({
                    ...current,
                    items: current.items.map(item =>
                      item.id === selectedItem.id ? { ...item, rot } : item
                    ),
                  }));
                }}
              />
            </label>
          </div>
        )}
        {selectedNode && (
          <div className="inspector-node">
            <label>
              <span>Название</span>
              <input
                type="text"
                value={selectedNode.label}
                onChange={event => {
                  onChange(current => ({
                    ...current,
                    nodes: current.nodes.map(node =>
                      node.id === selectedNode.id ? { ...node, label: event.target.value } : node
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Высота (м)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={selectedNode.h}
                onChange={event => {
                  const h = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    nodes: current.nodes.map(node =>
                      node.id === selectedNode.id ? { ...node, h } : node
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Количество</span>
              <input
                type="number"
                min="1"
                value={selectedNode.count}
                onChange={event => {
                  const count = Math.max(1, Number(event.target.value) || 1);
                  onChange(current => ({
                    ...current,
                    nodes: current.nodes.map(node =>
                      node.id === selectedNode.id ? { ...node, count } : node
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Группа питания</span>
              <select
                value={selectedNode.circuitId ?? ''}
                onChange={event => {
                  const circuitId = event.target.value || null;
                  onChange(current => ({
                    ...current,
                    nodes: current.nodes.map(node =>
                      node.id === selectedNode.id ? { ...node, circuitId } : node
                    ),
                  }));
                }}
              >
                <option value="">Без группы</option>
                {circuits.map(circuit => (
                  <option key={circuit.id} value={circuit.id}>
                    {circuit.tag} · {circuit.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        {selectedWaterNode && (
          <div className="inspector-water">
            <label>
              <span>Примечание</span>
              <input
                type="text"
                value={selectedWaterNode.note ?? ''}
                onChange={event => {
                  onChange(current => ({
                    ...current,
                    waterNodes: current.waterNodes.map(node =>
                      node.id === selectedWaterNode.id ? { ...node, note: event.target.value } : node
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Высота (м)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={selectedWaterNode.h}
                onChange={event => {
                  const h = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    waterNodes: current.waterNodes.map(node =>
                      node.id === selectedWaterNode.id ? { ...node, h } : node
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Диаметр слива (мм)</span>
              <input
                type="number"
                min="0"
                value={selectedWaterNode.drainDia}
                onChange={event => {
                  const drainDia = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    waterNodes: current.waterNodes.map(node =>
                      node.id === selectedWaterNode.id ? { ...node, drainDia } : node
                    ),
                  }));
                }}
              />
            </label>
          </div>
        )}
        {selectedVentNode && (
          <div className="inspector-vent">
            <label>
              <span>Примечание</span>
              <input
                type="text"
                value={selectedVentNode.note ?? ''}
                onChange={event => {
                  onChange(current => ({
                    ...current,
                    ventNodes: current.ventNodes.map(node =>
                      node.id === selectedVentNode.id ? { ...node, note: event.target.value } : node
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Высота (м)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={selectedVentNode.h}
                onChange={event => {
                  const h = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    ventNodes: current.ventNodes.map(node =>
                      node.id === selectedVentNode.id ? { ...node, h } : node
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Расход (м³/ч)</span>
              <input
                type="number"
                min="0"
                value={selectedVentNode.flow}
                onChange={event => {
                  const flow = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    ventNodes: current.ventNodes.map(node =>
                      node.id === selectedVentNode.id ? { ...node, flow } : node
                    ),
                  }));
                }}
              />
            </label>
          </div>
        )}
        {selectedShaft && (
          <div className="inspector-shaft">
            <label>
              <span>Название</span>
              <input
                type="text"
                value={selectedShaft.label}
                onChange={event => {
                  onChange(current => ({
                    ...current,
                    shafts: current.shafts.map(shaft =>
                      shaft.id === selectedShaft.id ? { ...shaft, label: event.target.value } : shaft
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Площадь (м²)</span>
              <input
                type="number"
                step="0.001"
                min="0"
                value={selectedShaft.area}
                onChange={event => {
                  const area = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    shafts: current.shafts.map(shaft =>
                      shaft.id === selectedShaft.id ? { ...shaft, area } : shaft
                    ),
                  }));
                }}
              />
            </label>
          </div>
        )}
        {selectedWall && (
          <div className="inspector-wall">
            <label>
              <span>Тип</span>
              <select
                value={selectedWall.kind}
                onChange={event => {
                  const kind = event.target.value as Wall['kind'];
                  onChange(current => ({
                    ...current,
                    walls: current.walls.map(wall =>
                      wall.id === selectedWall.id ? { ...wall, kind } : wall
                    ),
                  }));
                }}
              >
                <option value="ext">Наружная</option>
                <option value="int">Внутренняя</option>
                <option value="part">Перегородка</option>
              </select>
            </label>
            <label>
              <span>Толщина (м)</span>
              <input
                type="number"
                step="0.01"
                min="0.05"
                value={selectedWall.thickness}
                onChange={event => {
                  const thickness = Math.max(0.05, Number(event.target.value) || 0.05);
                  onChange(current => ({
                    ...current,
                    walls: current.walls.map(wall =>
                      wall.id === selectedWall.id ? { ...wall, thickness } : wall
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Высота (м)</span>
              <input
                type="number"
                step="0.01"
                min="0.1"
                value={selectedWall.height}
                onChange={event => {
                  const height = Math.max(0.1, Number(event.target.value) || 0.1);
                  onChange(current => ({
                    ...current,
                    walls: current.walls.map(wall =>
                      wall.id === selectedWall.id ? { ...wall, height } : wall
                    ),
                  }));
                }}
              />
            </label>
          </div>
        )}
        {selectedOpening && (
          <div className="inspector-opening">
            <label>
              <span>Тип</span>
              <select
                value={selectedOpening.type}
                onChange={event => {
                  const type = event.target.value as Opening['type'];
                  onChange(current => ({
                    ...current,
                    openings: current.openings.map(opening =>
                      opening.id === selectedOpening.id ? { ...opening, type } : opening
                    ),
                  }));
                }}
              >
                <option value="door">Дверь</option>
                <option value="window">Окно</option>
                <option value="slide">Раздвижная</option>
                <option value="proem">Проём</option>
                <option value="glass">Стекло</option>
              </select>
            </label>
            {selectedOpening.type === 'door' && (
              <>
                <label>
                  <span>Сторона открывания</span>
                  <select
                    value={selectedOpening.side ?? 1}
                    onChange={event => {
                      const side = Number(event.target.value);
                      onChange(current => ({
                        ...current,
                        openings: current.openings.map(opening =>
                          opening.id === selectedOpening.id ? { ...opening, side } : opening
                        ),
                      }));
                    }}
                  >
                    <option value={1}>По нормали стены</option>
                    <option value={-1}>Против нормали</option>
                  </select>
                </label>
                <label>
                  <span>Петли</span>
                  <select
                    value={selectedOpening.hinge ?? 'b'}
                    onChange={event => {
                      const hinge = event.target.value as 'a' | 'b';
                      onChange(current => ({
                        ...current,
                        openings: current.openings.map(opening =>
                          opening.id === selectedOpening.id ? { ...opening, hinge } : opening
                        ),
                      }));
                    }}
                  >
                    <option value="a">У начала стены</option>
                    <option value="b">У конца стены</option>
                  </select>
                </label>
              </>
            )}
            <label>
              <span>Ширина (м)</span>
              <input
                type="number"
                step="0.01"
                min="0.1"
                value={selectedOpening.width}
                onChange={event => {
                  const width = Math.max(0.1, Number(event.target.value) || 0.1);
                  onChange(current => ({
                    ...current,
                    openings: current.openings.map(opening =>
                      opening.id === selectedOpening.id ? { ...opening, width } : opening
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Высота (м)</span>
              <input
                type="number"
                step="0.01"
                min="0.1"
                value={selectedOpening.height}
                onChange={event => {
                  const height = Math.max(0.1, Number(event.target.value) || 0.1);
                  onChange(current => ({
                    ...current,
                    openings: current.openings.map(opening =>
                      opening.id === selectedOpening.id ? { ...opening, height } : opening
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Отступ от начала стены (м)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={selectedOpening.offset}
                onChange={event => {
                  const offset = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    openings: current.openings.map(opening =>
                      opening.id === selectedOpening.id ? { ...opening, offset } : opening
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Подоконник (м)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={selectedOpening.sill}
                onChange={event => {
                  const sill = Math.max(0, Number(event.target.value) || 0);
                  onChange(current => ({
                    ...current,
                    openings: current.openings.map(opening =>
                      opening.id === selectedOpening.id ? { ...opening, sill } : opening
                    ),
                  }));
                }}
              />
            </label>
          </div>
        )}
        {selectedTrunk && (
          <div className="inspector-trunk">
            <label>
              <span>Название</span>
              <input
                type="text"
                value={selectedTrunk.label}
                onChange={event => {
                  onChange(current => ({
                    ...current,
                    trunks: current.trunks.map(trunk =>
                      trunk.id === selectedTrunk.id ? { ...trunk, label: event.target.value } : trunk
                    ),
                  }));
                }}
              />
            </label>
            <label>
              <span>Уровень</span>
              <select
                value={typeof selectedTrunk.level === 'number' ? 'custom' : selectedTrunk.level}
                onChange={event => {
                  const value = event.target.value;
                  const level = value === 'custom'
                    ? selectedTrunk.level
                    : value === 'ceil' || value === 'wall' || value === 'floor'
                      ? value
                      : Number(value);
                  if (typeof level === 'number' && !Number.isFinite(level)) return;
                  onChange(current => ({
                    ...current,
                    trunks: current.trunks.map(trunk =>
                      trunk.id === selectedTrunk.id ? { ...trunk, level, manual: true } : trunk
                    ),
                  }));
                }}
              >
                {typeof selectedTrunk.level === 'number' && (
                  <option value="custom">Отметка {selectedTrunk.level} м</option>
                )}
                <option value="ceil">За потолком</option>
                <option value="wall">По стене</option>
                <option value="floor">В стяжке</option>
              </select>
            </label>
          </div>
        )}
        {!hasInspector && <p className="inspector-empty">Выберите объект на плане для редактирования</p>}
      </div>

      {/* ===== ИНЖЕНЕРНЫЕ ОПЕРАЦИИ ===== */}
      <div className="control-section">
        <strong>ИНЖЕНЕРНЫЕ ОПЕРАЦИИ</strong>
        <div className="control-buttons">
          <button type="button" onClick={onAutoLink}>Авторазводка</button>
          <button type="button" onClick={onAutoWater}>Автокомплект ВК</button>
          <button type="button" onClick={onAutoVent}>Автокомплект ОВ</button>
          <button type="button" onClick={onBuildTrunks}>Магистрали</button>
          <button type="button" onClick={onClearRoutes}>Очистить трассы</button>
        </div>
      </div>

      {/* ===== ПАРАМЕТРЫ СЦЕНЫ ===== */}
      <div className="control-section">
        <strong>ПАРАМЕТРЫ СЦЕНЫ</strong>
        <label>
          <span>Высота стен (м)</span>
          <input
            type="range"
            min="2.4"
            max="4"
            step="0.01"
            value={globalWallHeight}
            onChange={event => onUpdateSetting('wallHeight', Number(event.target.value))}
          />
          <strong>{globalWallHeight.toFixed(2)}</strong>
        </label>
        <label>
          <span>Радиус изгиба трасс (см)</span>
          <input
            type="range"
            min="0"
            max="35"
            step="1"
            value={Math.round(filletRadius * 100)}
            onChange={event => onUpdateSetting('filletRadius', Number(event.target.value) / 100)}
          />
          <strong>{Math.round(filletRadius * 100)}</strong>
        </label>
        <label className="control-toggle">
          <input
            type="checkbox"
            checked={showHeatmap}
            onChange={onToggleHeatmap}
          />
          <span>Тепловая карта нагрузки</span>
        </label>
        <label className="control-toggle">
          <input
            type="checkbox"
            checked={scene3d.flow}
            onChange={event => onUpdateSetting('scene3d.flow', event.target.checked)}
          />
          <span>Анимация потоков</span>
        </label>
        <label>
          <span>Скорость потоков (×)</span>
          <input
            type="range"
            min="0"
            max="3"
            step="0.1"
            value={scene3d.flowSpeed}
            onChange={event => onUpdateSetting('scene3d.flowSpeed', Number(event.target.value))}
          />
          <strong>{scene3d.flowSpeed.toFixed(1)}</strong>
        </label>
      </div>

      {/* ===== КАСТОМ ===== */}
      <div className="control-section">
        <strong>КАСТОМ</strong>
        <div className="control-buttons">
          <button type="button" onClick={() => { setCabinetInitial(createCabinetModule()); setCabinetOpen(true); }}>
            ✚ Конструктор шкафа
          </button>
          <button type="button" onClick={() => setFurnitureOpen(true)}>
            ✚ Конструктор мебели
          </button>
        </div>
      </div>

      {furnitureOpen && (
        <div className="catalog-modal-backdrop" onClick={() => setFurnitureOpen(false)}>
          <div className="catalog-modal" onClick={event => event.stopPropagation()}>
            <FurnitureConstructor
              onPlace={entry => {
                onBeginPlacement(entry);
                setFurnitureOpen(false);
              }}
              onClose={() => setFurnitureOpen(false)}
            />
          </div>
        </div>
      )}

      {cabinetOpen && (
        <div className="catalog-modal-backdrop" onClick={() => { setCabinetOpen(false); setCabinetInitial(undefined); }}>
          <div className="catalog-modal" onClick={event => event.stopPropagation()}>
            <CabinetConstructor
              initialModule={cabinetInitial}
              onSave={handleSaveCabinet}
              onPlace={handlePlaceCabinet}
              onClose={() => { setCabinetOpen(false); setCabinetInitial(undefined); }}
            />
          </div>
        </div>
      )}
    </section>
  );
}