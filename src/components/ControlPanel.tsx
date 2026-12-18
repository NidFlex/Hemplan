import type { Floor, Trunk } from '../domain/types';
import { resolveItemMove } from '../domain/placement';
import { resolveTier } from '../domain/quality-tiers';

type Props = {
  floor: Floor;
  settings: Record<string, unknown>;
  showHeatmap: boolean;
  planView: '2d' | '3d';
  onChange: (update: (floor: Floor) => Floor) => void;
  onUpdateSetting: (key: string, value: string | number | boolean) => void;
  onToggleHeatmap: () => void;
  onOpenConstructor: () => void;
  onAutoLink: () => void;
  onBuildTrunks: () => void;
};

export default function ControlPanel({
  floor,
  settings,
  showHeatmap,
  planView,
  onChange,
  onUpdateSetting,
  onToggleHeatmap,
  onOpenConstructor,
  onAutoLink,
  onBuildTrunks,
}: Props) {
  // ===== Чтение настроек физики =====
  const physics = {
    wallsSolid: Boolean(settings['physics.wallsSolid'] ?? true),
    wallMagnet: Boolean(settings['physics.wallMagnet'] ?? true),
    itemCollision: Boolean(settings['physics.itemCollision'] ?? false),
    surfaceSnap: Boolean(settings['physics.surfaceSnap'] ?? false),
    magnetThreshold: Number(settings['physics.magnetThreshold'] ?? 0.08),
    wallGap: Number(settings['physics.wallGap'] ?? 0),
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

  const globalWallHeight = typeof settings.wallHeight === 'number' ? settings.wallHeight : 2.7;
  const filletRadius = typeof settings.filletRadius === 'number' ? settings.filletRadius : 0.12;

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
    // D3: стабильный якорь [data-export-frame] + стартовый селектор как fallback.
    const canvas = document.querySelector<HTMLCanvasElement>(
      "[data-export-frame='scene3d'] canvas, .plan-3d-canvas canvas",
    );
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `hemplan-3d-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  return (
    <section className="control-panel shell-glass-3 shell-scroll">
      {/* ===== ФИЗИКА РАССТАНОВКИ ===== */}
      <details className="control-section" open>
        <summary><strong>ФИЗИКА РАССТАНОВКИ</strong></summary>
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
        <label className="control-toggle" title="Выключено: мебель свободно проходит друг сквозь друга, пересечения подсвечиваются. Включено: наезд запрещён.">
          <input
            type="checkbox"
            checked={physics.itemCollision}
            onChange={event => onUpdateSetting('physics.itemCollision', event.target.checked)}
          />
          <span>Запрет пересечения мебели</span>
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
      </details>

      {/* ===== ВЫСОТА КВАРТИРЫ ===== */}
      <details className="control-section">
        <summary><strong>ВЫСОТА КВАРТИРЫ</strong></summary>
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
      </details>

      {/* ===== НАСТРОЙКИ 3D-СЦЕНЫ ===== */}
      {planView === '3d' && (
        <details className="control-section">
          <summary><strong>НАСТРОЙКИ 3D-СЦЕНЫ</strong></summary>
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
              value={resolveTier(scene3d.quality)}
              onChange={event => onUpdateSetting('scene3d.quality', event.target.value)}
            >
              <option value="T0">T0 · эконом</option>
              <option value="T1">T1 · баланс</option>
              <option value="T2">T2 · полный</option>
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
        </details>
      )}

      {/* ===== ПАРАМЕТРЫ СЦЕНЫ ===== */}
      <details className="control-section">
        <summary><strong>ПАРАМЕТРЫ СЦЕНЫ</strong></summary>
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
      </details>

      {/* ===== КАСТОМ ===== */}
      <details className="control-section" open>
        <summary><strong>КАСТОМ</strong></summary>
        <div className="control-buttons">
          <button type="button" onClick={onOpenConstructor}>✚ Конструктор мебели</button>
        </div>
      </details>
    </section>
  );
}