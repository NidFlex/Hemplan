import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Html, Line, OrbitControls, RoundedBox } from '@react-three/drei';
import type { Line2, LineMaterial } from 'three-stdlib';
import { buildCabinetParts, normalizeCabinetModule, type CabinetModule } from '../domain/cabinet';
import { buildFurniture, type FurniturePart, type MaterialKey, type PrismPart } from '../domain/furniture3d';
import { buildRooms, openingCenter, openingEndpoints, wallFrame, wallStripPolygon } from '../domain/geometry';
import { calculateRoomHeatmap } from '../domain/heatmap';
import { findTrunkTap } from '../domain/trunks';
import { linkColor } from '../domain/network';
import { resolveTier, TIERS } from '../domain/quality-tiers';
import type { Circuit, Floor, Item, Pt, Room, Trunk, Wall } from '../domain/types';
import type { Selection } from './Plan2D';

type Props = {
  floor: Floor;
  circuits: Circuit[];
  selected: Selection;
  routeHeight: number;
  settings: Record<string, unknown>;
  showHeatmap?: boolean;
  onUpdateSetting: (key: string, value: string | number | boolean) => void;
  onSelect: (selection: Selection) => void;
};

type SceneSettings = {
  rotation: number;
  tilt: number;
  wallHeight: number;
  scale: number;
  cutaway: number;
  heightSpread: number;
  glow: number;
  trunkThickness: number;
  cutNearWalls: boolean;
  shadows: boolean;
  quality: string;
  grid: boolean;
  wireframe: boolean;
  dimensions: boolean;
  furniture: boolean;
  flow: boolean;
  flowSpeed: number;
  electrical: boolean;
  water: boolean;
  drain: boolean;
  ventilation: boolean;
};

function readScene(settings: Record<string, unknown>): SceneSettings {
  return {
    rotation: Number(settings['scene3d.rotation'] ?? 35),
    tilt: Number(settings['scene3d.tilt'] ?? 58),
    wallHeight: Number(settings['scene3d.wallHeight'] ?? 2.7),
    scale: Number(settings['scene3d.scale'] ?? 100),
    cutaway: Number(settings['scene3d.cutaway'] ?? 16),
    heightSpread: Number(settings['scene3d.heightSpread'] ?? 0),
    glow: Number(settings['scene3d.glow'] ?? 55),
    trunkThickness: Number(settings['scene3d.trunkThickness'] ?? 2),
    cutNearWalls: Boolean(settings['scene3d.cutNearWalls'] ?? false),
    shadows: Boolean(settings['scene3d.shadows'] ?? true),
    quality: String(settings['scene3d.quality'] ?? 'balanced'),
    grid: Boolean(settings['scene3d.grid'] ?? true),
    wireframe: Boolean(settings['scene3d.wireframe'] ?? false),
    dimensions: Boolean(settings['scene3d.dimensions'] ?? true),
    furniture: Boolean(settings['scene3d.furniture'] ?? true),
    flow: Boolean(settings['scene3d.flow'] ?? true),
    flowSpeed: Number(settings['scene3d.flowSpeed'] ?? 1),
    electrical: Boolean(settings['scene3d.electrical'] ?? true),
    water: Boolean(settings['scene3d.water'] ?? true),
    drain: Boolean(settings['scene3d.drain'] ?? true),
    ventilation: Boolean(settings['scene3d.ventilation'] ?? true),
  };
}

const MATERIAL_PRESETS: Record<MaterialKey, { roughness: number; metalness: number; opacity?: number }> = {
  wood: { roughness: 0.55, metalness: 0.02 },
  fabric: { roughness: 0.92, metalness: 0 },
  metal: { roughness: 0.35, metalness: 0.85 },
  glass: { roughness: 0.08, metalness: 0.05, opacity: 0.35 },
  stone: { roughness: 0.3, metalness: 0.05 },
  porcelain: { roughness: 0.18, metalness: 0.02 },
  plastic: { roughness: 0.55, metalness: 0.02 },
  leather: { roughness: 0.6, metalness: 0.05 },
  matte: { roughness: 0.85, metalness: 0 },
};

const WALL_PRESETS: Record<string, { color: string; material: MaterialKey }> = {
  concrete: { color: '#c2c6cb', material: 'matte' },
  brick: { color: '#b06a5e', material: 'matte' },
  block: { color: '#aab4c0', material: 'matte' },
  gypsum: { color: '#e6e2da', material: 'matte' },
  wood: { color: '#b58a5c', material: 'wood' },
  glass: { color: '#a8c8d8', material: 'glass' },
  other: { color: '#d8d4cc', material: 'matte' },
};

const COLORS = {
  water: '#56c9d8',
  hotWater: '#e18a64',
  drain: '#8fa0b8',
  ventilation: '#a4d17c',
  electrical: '#d7854c',
  shaft: '#a777ff',
  glass: '#43b9d1',
  panel: '#ffac57',
  jbox: '#a777ff',
  node: '#5d8fff',
  selected: '#39e6b0',
};

type Bounds = { x: number; y: number; width: number; height: number };

function floorBounds(walls: Wall[]): Bounds {
  const points = walls.flatMap(wall => wallStripPolygon(wall, 0, wallFrame(wall).length));
  if (!points.length) return { x: 0, y: 0, width: 8, height: 6 };
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x: x - 0.4,
    y: y - 0.4,
    width: Math.max(...xs) - x + 0.8,
    height: Math.max(...ys) - y + 0.8,
  };
}

function trunkHeight(trunkId: string, trunks: Trunk[], routeHeight: number) {
  const trunk = trunks.find(candidate => candidate.id === trunkId);
  if (!trunk) return routeHeight - 0.08;
  return typeof trunk.level === 'number' ? trunk.level
    : trunk.level === 'ceil' ? routeHeight - 0.08
    : trunk.level === 'wall' ? routeHeight * 0.68 : 0.12;
}

type Shared = {
  box: THREE.BoxGeometry;
  cylinder: THREE.CylinderGeometry;
  sphere: THREE.SphereGeometry;
  material: (color: string, key: MaterialKey) => THREE.MeshStandardMaterial;
};

function useSharedResources(wireframe: boolean): Shared {
  // Кэш материалов живёт в useState: стабильный экземпляр без мутации аргумента хука.
  const [cache] = useState(() => new Map<string, THREE.MeshStandardMaterial>());
  const geometries = useMemo(() => ({
    box: new THREE.BoxGeometry(1, 1, 1),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 24),
    sphere: new THREE.SphereGeometry(1, 20, 16),
  }), []);
  const disposeTimer = useRef<number | null>(null);
  useEffect(() => {
    // D5: StrictMode в dev монтирует компонент дважды (mount → cleanup → mount).
    // Удаление отложено на тик, а ремаунт отменяет отложенный dispose —
    // общие ресурсы переживают «симуляцию» размонтирования.
    if (disposeTimer.current !== null) {
      window.clearTimeout(disposeTimer.current);
      disposeTimer.current = null;
    }
    return () => {
      disposeTimer.current = window.setTimeout(() => {
        disposeTimer.current = null;
        cache.forEach(material => material.dispose());
        cache.clear();
        geometries.box.dispose();
        geometries.cylinder.dispose();
        geometries.sphere.dispose();
      }, 0);
    };
  }, [cache, geometries]);
  return useMemo(() => ({
    ...geometries,
    material: (color: string, key: MaterialKey) => {
      const cacheKey = `${key}|${color}|${wireframe}`;
      let found = cache.get(cacheKey);
      if (!found) {
        const preset = MATERIAL_PRESETS[key];
        found = new THREE.MeshStandardMaterial({
          color,
          roughness: preset.roughness,
          metalness: preset.metalness,
          transparent: preset.opacity !== undefined,
          opacity: preset.opacity ?? 1,
          wireframe,
        });
        cache.set(cacheKey, found);
      }
      return found;
    },
  }), [cache, geometries, wireframe]);
}

const castsShadow = (key: MaterialKey) => MATERIAL_PRESETS[key].opacity === undefined;

/** Тело, выдавленное из 2D-контура предмета (овальный стол, Г/П-гарнитур…). */
function PrismMesh({ part, shared }: { part: PrismPart; shared: Shared }) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape(part.points.map(point => new THREE.Vector2(point.x, -point.y)));
    return new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.005, part.h), bevelEnabled: false });
  }, [part.points, part.h]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh
      geometry={geometry}
      material={shared.material(part.color, part.material)}
      position={[0, part.z, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      castShadow={castsShadow(part.material)}
      receiveShadow
    />
  );
}

function renderPart(part: FurniturePart, shared: Shared, index: number): ReactNode {
  if (part.shape === 'prism') {
    return <PrismMesh key={index} part={part} shared={shared} />;
  }
  if (part.shape === 'sphere') {
    return (
      <mesh key={index} geometry={shared.sphere} material={shared.material(part.color, part.material)}
        position={[part.x, part.z, part.y]} scale={[part.radius, part.radius, part.radius]} castShadow receiveShadow />
    );
  }
  if (part.shape === 'cylinder') {
    const rotation: [number, number, number] = part.axis === 'x' ? [0, 0, -Math.PI / 2] : part.axis === 'z' ? [Math.PI / 2, 0, 0] : [0, 0, 0];
    return (
      <mesh key={index} geometry={shared.cylinder} material={shared.material(part.color, part.material)}
        position={[part.x, part.z, part.y]} rotation={rotation} scale={[part.radius, part.height, part.radius]}
        castShadow={castsShadow(part.material)} receiveShadow />
    );
  }
  if ((part.round ?? 0) > 0) {
    return (
      <RoundedBox key={index} args={[part.w, part.h, part.d]} radius={part.round ?? 0} smoothness={3}
        position={[part.x, part.z, part.y]} material={shared.material(part.color, part.material)}
        castShadow={castsShadow(part.material)} receiveShadow />
    );
  }
  return (
    <mesh key={index} geometry={shared.box} material={shared.material(part.color, part.material)}
      position={[part.x, part.z, part.y]} scale={[part.w, part.h, part.d]}
      castShadow={castsShadow(part.material)} receiveShadow />
  );
}

function FurnitureMesh({ item, shared, onSelect }: {
  item: Item;
  shared: Shared;
  onSelect: (selection: Selection) => void;
}) {
  const parts = useMemo(() => buildFurniture(item), [item]);
  return (
    <group
      position={[item.x, item.z0, item.y]}
      rotation={[0, -item.rot * Math.PI / 180, 0]}
      onClick={event => {
        if (event.delta < 8) onSelect({ kind: 'item', id: item.id });
      }}
    >
      {parts.map((part, index) => renderPart(part, shared, index))}
    </group>
  );
}

function CabinetItemMesh({ item, module, shared, onSelect }: {
  item: Item;
  module: CabinetModule;
  shared: Shared;
  onSelect: (selection: Selection) => void;
}) {
  const parts = useMemo(() => buildCabinetParts(module), [module]);
  return (
    <group
      position={[item.x, item.z0, item.y]}
      rotation={[0, -item.rot * Math.PI / 180, 0]}
      onClick={event => {
        if (event.delta < 8) onSelect({ kind: 'item', id: item.id });
      }}
    >
      {parts.map((part, index) => (
        <mesh key={index} geometry={shared.box} material={shared.material(part.color, 'wood')}
          position={[part.x + part.w / 2, (part.z0 + part.z1) / 2, part.y + part.d / 2]}
          scale={[part.w, Math.max(0.01, part.z1 - part.z0), part.d]} castShadow receiveShadow />
      ))}
    </group>
  );
}

function WallSegment({ wall, start, end, height, shared, onSelect }: {
  wall: Wall;
  start: number;
  end: number;
  height: number;
  shared: Shared;
  onSelect: (selection: Selection) => void;
}) {
  const polygon = useMemo(() => wallStripPolygon(wall, start, end), [wall, start, end]);
  const geometry = useMemo(() => {
    const shape = new THREE.Shape(polygon.map(point => new THREE.Vector2(point.x, -point.y)));
    return new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.05, height), bevelEnabled: false });
  }, [polygon, height]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  if (polygon.length < 3) return null;
  const preset = wall.material ? WALL_PRESETS[wall.material] ?? WALL_PRESETS.other
    : wall.kind === 'ext' ? WALL_PRESETS.concrete : WALL_PRESETS.gypsum;
  return (
    <mesh
      geometry={geometry}
      rotation={[-Math.PI / 2, 0, 0]}
      material={shared.material(preset.color, preset.material)}
      castShadow={castsShadow(preset.material)}
      receiveShadow
      onClick={event => {
        if (event.delta < 8) onSelect({ kind: 'wall', id: wall.id });
      }}
    />
  );
}

function SplitWalls({ walls, height, shared, onSelect, openings }: {
  walls: Wall[];
  height: number;
  shared: Shared;
  onSelect: (selection: Selection) => void;
  openings: Floor['openings'];
}) {
  return (
    <>
      {walls.map(wall => {
        const frame = wallFrame(wall);
        const bounds = openings
          .filter(opening => opening.wallId === wall.id)
          .map(opening => ({
            start: Math.max(0, opening.offset - opening.width / 2),
            end: Math.min(frame.length, opening.offset + opening.width / 2),
          }))
          .filter(entry => entry.end > entry.start + 0.005);
        const boundaries = [...new Set([0, frame.length, ...bounds.flatMap(entry => [entry.start, entry.end])])].sort((a, b) => a - b);
        const segments: Array<{ start: number; end: number }> = [];
        for (let index = 0; index < boundaries.length - 1; index += 1) {
          if (boundaries[index + 1] - boundaries[index] > 0.005) {
            segments.push({ start: boundaries[index], end: boundaries[index + 1] });
          }
        }
        return segments.map((segment, index) => (
          <WallSegment key={`${wall.id}-${index}`} wall={wall} start={segment.start} end={segment.end} height={height} shared={shared} onSelect={onSelect} />
        ));
      })}
    </>
  );
}

function OpeningMeshes({ wall, openings, height, shared, onSelect }: {
  wall: Wall;
  openings: Floor['openings'];
  height: number;
  shared: Shared;
  onSelect: (selection: Selection) => void;
}) {
  const frame = wallFrame(wall);
  return (
    <>
      {openings.filter(opening => opening.wallId === wall.id).map(opening => {
        const start = Math.max(0, opening.offset - opening.width / 2);
        const end = Math.min(frame.length, opening.offset + opening.width / 2);
        if (end - start <= 0.005) return null;
        const [a, b] = openingEndpoints(wall, opening);
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        const center = openingCenter(wall, opening);
        const top = Math.min(height, opening.sill + opening.height);
        const paneHeight = top - opening.sill;
        if (paneHeight <= 0.01) return null;
        const isGlass = opening.type !== 'door';
        return (
          <mesh
            key={opening.id}
            geometry={shared.box}
            material={shared.material(isGlass ? COLORS.glass : '#b58a5c', isGlass ? 'glass' : 'wood')}
            position={[center.x, opening.sill + paneHeight / 2, center.y]}
            rotation={[0, -angle, 0]}
            scale={[length, paneHeight, Math.max(0.02, wall.thickness * 0.5)]}
            receiveShadow
            onClick={event => {
              if (event.delta < 8) onSelect({ kind: 'opening', id: opening.id });
            }}
          />
        );
      })}
    </>
  );
}

function FloorMeshes({ rooms, bounds, shared }: { rooms: Room[]; bounds: Bounds; shared: Shared }) {
  return (
    <>
      <mesh
        geometry={shared.box}
        material={shared.material('#141d2b', 'matte')}
        position={[bounds.x + bounds.width / 2, -0.1, bounds.y + bounds.height / 2]}
        scale={[bounds.width, 0.1, bounds.height]}
        receiveShadow
      />
      {rooms.map(room => (
        <mesh
          key={room.id}
          geometry={shared.box}
          material={shared.material('#cfa473', 'wood')}
          position={[room.bbox.x + room.bbox.w / 2, -0.04, room.bbox.y + room.bbox.h / 2]}
          scale={[room.bbox.w, 0.08, room.bbox.h]}
          receiveShadow
        />
      ))}
    </>
  );
}

function GridLines({ bounds }: { bounds: Bounds }) {
  const geometry = useMemo(() => {
    const positions: number[] = [];
    const startX = Math.ceil(bounds.x);
    const endX = Math.floor(bounds.x + bounds.width);
    const startY = Math.ceil(bounds.y);
    const endY = Math.floor(bounds.y + bounds.height);
    for (let x = startX; x <= endX; x += 1) {
      positions.push(x, 0, bounds.y, x, 0, bounds.y + bounds.height);
    }
    for (let y = startY; y <= endY; y += 1) {
      positions.push(bounds.x, 0, y, bounds.x + bounds.width, 0, y);
    }
    const built = new THREE.BufferGeometry();
    built.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    return built;
  }, [bounds.x, bounds.y, bounds.width, bounds.height]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments geometry={geometry} position={[0, 0.02, 0]}>
      <lineBasicMaterial color="#4a5a70" transparent opacity={0.45} />
    </lineSegments>
  );
}

type RoutePoint = Pt & { z: number };

function SolidLine({ points, color, width, dashed, glow }: {
  points: RoutePoint[];
  color: string;
  width: number;
  dashed?: boolean;
  glow?: number;
}) {
  const coords = useMemo(() => points.map(point => [point.x, point.z, point.y] as [number, number, number]), [points]);
  if (coords.length < 2) return null;
  // «Свечение трасс» (0-100%): яркость линии как прозрачность —
  // LineMaterial не имеет emissive, поэтому свечение = opacity.
  const opacity = glow === undefined ? 1 : Math.max(0.35, Math.min(1, 0.55 + (glow / 100) * 0.45));
  return (
    <Line
      points={coords}
      color={color}
      lineWidth={width}
      dashed={dashed}
      dashSize={dashed ? 0.16 : undefined}
      gapSize={dashed ? 0.12 : undefined}
      transparent
      opacity={opacity}
    />
  );
}

function FlowLine({ points, color, speed }: { points: RoutePoint[]; color: string; speed: number }) {
  const ref = useRef<Line2 | null>(null);
  const coords = useMemo(() => points.map(point => [point.x, point.z, point.y] as [number, number, number]), [points]);
  useFrame((_, delta) => {
    const material = ref.current?.material as LineMaterial | undefined;
    if (material) material.dashOffset -= speed * delta * 0.6;
  });
  if (coords.length < 2) return null;
  return (
    <Line
      ref={ref}
      points={coords}
      color={color}
      lineWidth={1.4}
      dashed
      dashSize={0.16}
      gapSize={0.12}
      transparent
      opacity={0.85}
    />
  );
}

function SystemsLayer({ floor, circuits, routeHeight, scene, shared, onSelect }: {
  floor: Floor;
  circuits: Circuit[];
  routeHeight: number;
  scene: SceneSettings;
  shared: Shared;
  onSelect: (selection: Selection) => void;
}) {
  const flow = scene.flow && scene.flowSpeed > 0;
  const defaultRoute = (start: Pt, end: Pt, startZ: number, endZ: number): RoutePoint[] => {
    const routeZ = Math.max(startZ, endZ, Math.min(routeHeight - 0.05, 2.1));
    const corner = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y)
      ? { x: end.x, y: start.y }
      : { x: start.x, y: end.y };
    return [
      { ...start, z: startZ },
      { ...corner, z: routeZ },
      { ...end, z: endZ },
    ];
  };
  const heightOf = (trunkId: string) => trunkHeight(trunkId, floor.trunks, routeHeight);

  return (
    <>
      {scene.electrical && floor.links.map(link => {
        const start = floor.nodes.find(node => node.id === link.fromId);
        const end = floor.nodes.find(node => node.id === link.toId);
        if (!start || !end) return null;
        const circuit = circuits.find(candidate => candidate.id === link.circuitId);
        const color = linkColor(circuit?.kind, link.role);
        const toTap = findTrunkTap(end, end.id, 'elec', floor.trunks);
        const fromTap = toTap ? null : findTrunkTap(start, start.id, 'elec', floor.trunks);
        const points: RoutePoint[] = toTap
          ? [{ x: end.x, y: end.y, z: end.h }, { ...toTap.point, z: heightOf(toTap.trunkId) }]
          : fromTap
            ? [{ x: start.x, y: start.y, z: start.h }, { ...fromTap.point, z: heightOf(fromTap.trunkId) }]
            : [
              { x: start.x, y: start.y, z: start.h },
              ...link.waypoints.map(point => ({ ...point, z: Math.max(start.h, end.h, Math.min(routeHeight - 0.05, 2.1)) })),
              { x: end.x, y: end.y, z: end.h },
            ];
        if (points.length < 2) return null;
        return (
          <group key={link.id}>
            <SolidLine points={points} color={color} width={circuit?.direct ? 2.6 : 1.8} glow={scene.glow} />
            {flow && circuit?.direct && <FlowLine points={points} color={color} speed={scene.flowSpeed} />}
          </group>
        );
      })}
      {scene.drain && floor.waterNodes.map(node => {
        if (node.drainDia <= 0) return null;
        const endpoint = { x: node.x, y: node.y };
        const points: RoutePoint[] = node.drainWaypoints?.length
          ? node.drainWaypoints.map(point => ({ x: point.x, y: point.y, z: point.z ?? 0.05 }))
          : [{ ...endpoint, z: node.h }, { ...floor.riser, z: 0.05 }];
        if (points.length < 2) return null;
        return <SolidLine key={node.id} points={points} color={COLORS.drain} width={Math.max(0.8, scene.trunkThickness * 0.75)} dashed glow={scene.glow} />;
      })}
      {scene.water && floor.waterNodes.map(node => {
        const endpoint = { x: node.x, y: node.y };
        const origin = floor.collector;
        const trunkTap = findTrunkTap(node, node.id, 'water', floor.trunks);
        const route: RoutePoint[] = trunkTap
          ? [{ ...endpoint, z: node.h }, { ...trunkTap.point, z: heightOf(trunkTap.trunkId) }]
          : node.waypoints?.length
            ? [{ ...origin, z: floor.collector.h }, ...node.waypoints.map(point => ({ ...point, z: node.h })), { ...endpoint, z: node.h }]
            : defaultRoute(origin, endpoint, floor.collector.h, node.h);
        if (route.length < 2) return null;
        const markers = [];
        if (node.cold) markers.push(<SolidLine key="cold" points={route} color={COLORS.water} width={Math.max(0.8, scene.trunkThickness)} glow={scene.glow} />);
        if (node.hot) {
          markers.push(<SolidLine key="hot" points={route} color={COLORS.hotWater} width={Math.max(0.8, scene.trunkThickness)} glow={scene.glow} />);
          if (flow) markers.push(<FlowLine key="hotflow" points={route} color={COLORS.hotWater} speed={scene.flowSpeed} />);
        }
        return (
          <group key={node.id}>
            {markers}
            <mesh
              geometry={shared.sphere}
              material={shared.material(COLORS.water, 'plastic')}
              position={[node.x, node.h, node.y]}
              scale={[0.05, 0.05, 0.05]}
              onClick={event => {
                if (event.delta < 8) onSelect({ kind: 'water', id: node.id });
              }}
            />
          </group>
        );
      })}
      {scene.ventilation && floor.ventNodes.map(node => {
        const shaft = node.shaftId ? floor.shafts.find(candidate => candidate.id === node.shaftId) : undefined;
        const endpoint = { x: node.x, y: node.y };
        const trunkTap = findTrunkTap(node, node.id, 'vent', floor.trunks);
        const route: RoutePoint[] = trunkTap
          ? [{ ...endpoint, z: node.h }, { ...trunkTap.point, z: heightOf(trunkTap.trunkId) }]
          : node.waypoints?.length
            ? [{ ...endpoint, z: node.h }, ...node.waypoints.map(point => ({ ...point, z: point.z ?? node.h }))]
            : shaft
              ? [{ ...endpoint, z: node.h }, { x: shaft.x, y: shaft.y, z: node.h }, { x: shaft.x, y: shaft.y, z: 0.05 }]
              : [];
        return (
          <group key={node.id}>
            {route.length > 1 && (
              <>
                <SolidLine points={route} color={COLORS.ventilation} width={Math.max(0.8, scene.trunkThickness)} glow={scene.glow} />
                {flow && <FlowLine points={route} color={COLORS.ventilation} speed={scene.flowSpeed} />}
              </>
            )}
            <mesh
              geometry={shared.sphere}
              material={shared.material(COLORS.ventilation, 'plastic')}
              position={[node.x, node.h, node.y]}
              scale={[0.05, 0.05, 0.05]}
              onClick={event => {
                if (event.delta < 8) onSelect({ kind: 'vent', id: node.id });
              }}
            />
          </group>
        );
      })}
      {floor.trunks.map(trunk => {
        if (trunk.waypoints.length < 2) return null;
        if (trunk.system === 'elec' && !scene.electrical) return null;
        if (trunk.system === 'water' && !scene.water) return null;
        if (trunk.system === 'drain' && !scene.drain) return null;
        if (trunk.system === 'vent' && !scene.ventilation) return null;
        const z = heightOf(trunk.id);
        const color = trunk.system === 'water' ? COLORS.water
          : trunk.system === 'vent' ? COLORS.ventilation
          : trunk.system === 'drain' ? COLORS.drain
          : COLORS.electrical;
        const points = trunk.waypoints.map(point => ({ ...point, z }));
        return (
          <group key={trunk.id}>
            <SolidLine points={points} color={color} width={Math.max(0.8, scene.trunkThickness * 1.6)} glow={scene.glow} />
            {flow && <FlowLine points={points} color={color} speed={scene.flowSpeed} />}
          </group>
        );
      })}
      {scene.electrical && floor.shafts.map(shaft => (
        <mesh
          key={shaft.id}
          geometry={shared.box}
          material={shared.material(COLORS.shaft, 'glass')}
          position={[shaft.x, routeHeight / 2, shaft.y]}
          scale={[Math.max(0.4, Math.sqrt(shaft.area)), routeHeight, Math.max(0.4, Math.sqrt(shaft.area))]}
        />
      ))}
      {scene.electrical && floor.nodes.map(node => (
        node.kind === 'panel' || node.kind === 'jbox' ? (
          <mesh
            key={node.id}
            geometry={shared.box}
            material={shared.material(node.kind === 'panel' ? COLORS.panel : COLORS.jbox, 'plastic')}
            position={[node.x, node.h, node.y]}
            scale={node.kind === 'panel' ? [0.3, 0.42, 0.08] : [0.16, 0.16, 0.08]}
            castShadow
          />
        ) : (
          <mesh key={node.id} geometry={shared.sphere} material={shared.material(COLORS.node, 'plastic')}
            position={[node.x, node.h, node.y]} scale={[0.05, 0.05, 0.05]} />
        )
      ))}
    </>
  );
}



function HeatmapLayer({ floor, rooms }: { floor: Floor; rooms: Room[] }) {
  const heatmap = useMemo(() => calculateRoomHeatmap(floor), [floor]);
  return (
    <>
      {rooms.map(room => {
        const heat = heatmap[room.id];
        if (!heat) return null;
        return (
          <mesh key={room.id} position={[room.bbox.x + room.bbox.w / 2, 0.03, room.bbox.y + room.bbox.h / 2]} scale={[room.bbox.w, 0.01, room.bbox.h]}>
            <meshStandardMaterial color="#ff3d8a" transparent opacity={heat.opacity * 0.5} />
          </mesh>
        );
      })}
    </>
  );
}

function RoomLabels({ rooms }: { rooms: Room[] }) {
  return (
    <>
      {rooms.map(room => (
        <Html key={room.id} position={[room.centroid.x, 0.05, room.centroid.y]} center distanceFactor={14} className="scene3d-label-wrap">
          <div className="scene3d-label">
            <span>{room.name}</span>
            <span>{room.bbox.w.toFixed(2)} × {room.bbox.h.toFixed(2)} м · {room.area.toFixed(1)} м²</span>
          </div>
        </Html>
      ))}
    </>
  );
}

function HighlightShell({ selected, floor, shared }: {
  selected: Selection;
  floor: Floor;
  shared: Shared;
}) {
  const bounds = useMemo(() => {
    if (!selected) return null;
    if (selected.kind === 'item') {
      const item = floor.items.find(candidate => candidate.id === selected.id);
      if (!item) return null;
      return {
        x: item.x + item.w / 2,
        y: item.z0 + Math.max(0.03, item.z1 - item.z0) / 2,
        z: item.y + item.h / 2,
        w: item.w + 0.12,
        h: Math.max(0.03, item.z1 - item.z0) + 0.12,
        d: item.h + 0.12,
      };
    }
    if (selected.kind === 'wall') {
      const wall = floor.walls.find(candidate => candidate.id === selected.id);
      if (!wall) return null;
      const polygon = wallStripPolygon(wall, 0, wallFrame(wall).length);
      const xs = polygon.map(point => point.x);
      const ys = polygon.map(point => point.y);
      return {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: wall.height / 2,
        z: (Math.min(...ys) + Math.max(...ys)) / 2,
        w: Math.max(...xs) - Math.min(...xs) + 0.14,
        h: wall.height + 0.14,
        d: Math.max(...ys) - Math.min(...ys) + 0.14,
      };
    }
    if (selected.kind === 'opening') {
      const opening = floor.openings.find(candidate => candidate.id === selected.id);
      const wall = opening ? floor.walls.find(candidate => candidate.id === opening.wallId) : undefined;
      if (!opening || !wall) return null;
      const center = openingCenter(wall, opening);
      const [a, b] = openingEndpoints(wall, opening);
      return {
        x: center.x,
        y: opening.sill + opening.height / 2,
        z: center.y,
        w: Math.hypot(b.x - a.x, b.y - a.y) + 0.1,
        h: opening.height + 0.1,
        d: wall.thickness + 0.12,
      };
    }
    if (selected.kind === 'room') {
      const { rooms } = buildRooms({ walls: floor.walls, openings: floor.openings, roomNames: floor.roomNames });
      const room = rooms.find(candidate => candidate.id === selected.id);
      if (!room) return null;
      return { x: room.bbox.x + room.bbox.w / 2, y: 0.06, z: room.bbox.y + room.bbox.h / 2, w: room.bbox.w, h: 0.12, d: room.bbox.h };
    }
    if (selected.kind === 'node' || selected.kind === 'water' || selected.kind === 'vent') {
      const marker = floor.nodes.find(candidate => candidate.id === selected.id)
        ?? floor.waterNodes.find(candidate => candidate.id === selected.id)
        ?? floor.ventNodes.find(candidate => candidate.id === selected.id);
      if (!marker) return null;
      return { x: marker.x, y: marker.h, z: marker.y, w: 0.3, h: 0.3, d: 0.3 };
    }
    return null;
  }, [selected, floor]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({
    color: COLORS.selected,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  if (!bounds) return null;
  return (
    <mesh geometry={shared.box} material={material} position={[bounds.x, bounds.y, bounds.z]} scale={[bounds.w, bounds.h, bounds.d]} />
  );
}

type OrbitLike = { target: THREE.Vector3; update: () => void };

function CameraRig({ bounds, floorId, rotation, tilt }: {
  bounds: Bounds;
  floorId: string;
  rotation: number;
  tilt: number;
}) {
  const camera = useThree(state => state.camera);
  const controls = useThree(state => state.controls) as OrbitLike | null;
  const framed = useRef('');
  useEffect(() => {
    const key = `${floorId}|${bounds.x}|${bounds.y}|${bounds.width}|${bounds.height}|${rotation}|${tilt}`;
    if (framed.current === key) return;
    framed.current = key;
    const centerX = bounds.x + bounds.width / 2;
    const centerZ = bounds.y + bounds.height / 2;
    const span = Math.max(bounds.width, bounds.height, 2.7);
    const angle = rotation * Math.PI / 180;
    const elevation = Math.max(18, Math.min(80, tilt)) * Math.PI / 180;
    const distance = span * 1.55 + 4;
    camera.position.set(
      centerX + Math.cos(elevation) * Math.sin(angle) * distance,
      Math.sin(elevation) * distance,
      centerZ + Math.cos(elevation) * Math.cos(angle) * distance,
    );
    if (controls) {
      controls.target.set(centerX, 0.5, centerZ);
      controls.update();
    }
  }, [bounds.x, bounds.y, bounds.width, bounds.height, floorId, rotation, tilt, camera, controls]);
  return null;
}

function ShadowLight({ bounds }: { bounds: Bounds }) {
  const scene = useThree(state => state.scene);
  const ref = useRef<THREE.DirectionalLight | null>(null);
  const centerX = bounds.x + bounds.width / 2;
  const centerZ = bounds.y + bounds.height / 2;
  const span = Math.max(bounds.width, bounds.height) * 0.9 + 2;
  useEffect(() => {
    const light = ref.current;
    if (!light) return;
    light.target.position.set(centerX, 0, centerZ);
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene, centerX, centerZ]);
  return (
    <directionalLight
      ref={ref}
      position={[centerX + span * 0.8, span * 1.2, centerZ + span * 0.5]}
      intensity={1.6}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-camera-left={-span}
      shadow-camera-right={span}
      shadow-camera-top={span}
      shadow-camera-bottom={-span}
      shadow-camera-near={1}
      shadow-camera-far={span * 4}
      shadow-bias={-0.0004}
    />
  );
}

export default function Scene3D({
  floor,
  circuits,
  selected,
  routeHeight,
  settings,
  showHeatmap = false,
  onUpdateSetting,
  onSelect,
}: Props) {
  const tier = TIERS[resolveTier(String(settings['scene3d.quality'] ?? 'balanced'))];
  const scene = useMemo(() => {
    const raw = readScene(settings);
    // Тир (§6, Ф8) ограничивает dpr/тени/свечение поверх пользовательских настроек.
    return {
      ...raw,
      glow: Math.min(100, Math.round(raw.glow * tier.glowScale)),
      shadows: raw.shadows && tier.shadows,
    };
  }, [settings, tier]);
  const bounds = useMemo(() => floorBounds(floor.walls), [floor.walls]);
  // Свет/тени следуют за масштабом сцены, camera-риг — нет.
  const sceneScale = Math.max(0.2, scene.scale / 100);
  const scaledBounds: Bounds = {
    x: (bounds.x + bounds.width / 2) + (bounds.x - (bounds.x + bounds.width / 2)) * sceneScale,
    y: (bounds.y + bounds.height / 2) + (bounds.y - (bounds.y + bounds.height / 2)) * sceneScale,
    width: bounds.width * sceneScale,
    height: bounds.height * sceneScale,
  };
  const rooms = useMemo(
    () => buildRooms({ walls: floor.walls, openings: floor.openings, roomNames: floor.roomNames }).rooms,
    [floor.walls, floor.openings, floor.roomNames],
  );
  return (
    <div className="scene3d-root" data-export-frame="scene3d">
      <Canvas
        shadows={scene.shadows}
        dpr={[1, tier.dprCap]}
        camera={{ fov: 45, near: 0.1, far: 500 }}
        gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.15;
        }}
      >
        <CameraRig bounds={bounds} floorId={floor.id} rotation={scene.rotation} tilt={scene.tilt} />
        <ShadowLight bounds={scaledBounds} />
        <ambientLight intensity={0.28} />
        <Environment resolution={128} frames={1}>
          <Lightformer form="rect" intensity={1.8} position={[0, 5, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[14, 10, 1]} color="#fff4e6" />
          <Lightformer form="rect" intensity={0.9} position={[-8, 2.5, 0]} rotation={[0, Math.PI / 2, 0]} scale={[9, 5, 1]} color="#dde8ff" />
          <Lightformer form="rect" intensity={0.7} position={[8, 2.5, 0]} rotation={[0, -Math.PI / 2, 0]} scale={[9, 5, 1]} color="#ffe6d4" />
        </Environment>
        <SceneBody
          floor={floor}
          circuits={circuits}
          selected={selected}
          routeHeight={routeHeight}
          scene={scene}
          bounds={bounds}
          rooms={rooms}
          showHeatmap={showHeatmap}
          onSelect={onSelect}
        />
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.1}
          zoomSpeed={0.7}
          rotateSpeed={0.8}
          minPolarAngle={Math.PI * 0.05}
          maxPolarAngle={Math.PI * 0.49}
          minDistance={1.5}
          maxDistance={90}
        />
      </Canvas>
      <div className="scene3d-toolbar" role="group" aria-label="Слои 3D-сцены">
        <button type="button" className="scene3d-chip" aria-pressed={scene.furniture} onClick={() => onUpdateSetting('scene3d.furniture', !scene.furniture)}>Мебель</button>
        <button type="button" className="scene3d-chip" aria-pressed={scene.electrical} onClick={() => onUpdateSetting('scene3d.electrical', !scene.electrical)}>Электрика</button>
        <button type="button" className="scene3d-chip" aria-pressed={scene.water} onClick={() => onUpdateSetting('scene3d.water', !scene.water)}>Вода</button>
        <button type="button" className="scene3d-chip" aria-pressed={scene.ventilation} onClick={() => onUpdateSetting('scene3d.ventilation', !scene.ventilation)}>Вентиляция</button>
        <button type="button" className="scene3d-chip" aria-pressed={scene.grid} onClick={() => onUpdateSetting('scene3d.grid', !scene.grid)}>Сетка</button>
        <button type="button" className="scene3d-chip" aria-pressed={scene.dimensions} onClick={() => onUpdateSetting('scene3d.dimensions', !scene.dimensions)}>Подписи</button>
      </div>
      <div className="scene3d-footer">
        {selected
          ? <span>Выбран объект · правка — во «Плане 2D»</span>
          : <span>ЛКМ — вращение · Shift+ЛКМ — панорама · колесо — масштаб · клик по объекту — выбор</span>}
      </div>
    </div>
  );
}

function SceneBody({
  floor,
  circuits,
  selected,
  routeHeight,
  scene,
  bounds,
  rooms,
  showHeatmap,
  onSelect,
}: {
  floor: Floor;
  circuits: Circuit[];
  selected: Selection;
  routeHeight: number;
  scene: SceneSettings;
  bounds: Bounds;
  rooms: Room[];
  showHeatmap: boolean;
  onSelect: (selection: Selection) => void;
}) {
  const shared = useSharedResources(scene.wireframe);
  const wallHeight = scene.wallHeight;
  // Единый масштаб сцены (scene3d.scale %): группа трансформируется
  // вокруг центра плана, camera-риг не масштабируется.
  const scale = Math.max(0.2, scene.scale / 100);
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;
  // Направление камеры из азимута поворота: стены со стороны камеры —
  // «передние» (вид домом срезает их, чтобы показать интерьер).
  const camRad = (scene.rotation * Math.PI) / 180;
  const camDir = { x: Math.cos(camRad), y: Math.sin(camRad) };
  const isFrontWall = (wall: Wall): boolean => {
    const midX = (wall.a.x + wall.b.x) / 2;
    const midY = (wall.a.y + wall.b.y) / 2;
    return (midX - centerX) * camDir.x + (midY - centerY) * camDir.y > 0;
  };
  // «Срез передних стен (см)»: передние стены укорочены на cutaway см
  // сверху; «Срезать стены у камеры» убирает передние стены вовсе.
  const wallHeightOf = (wall: Wall): number =>
    Math.max(0.3, wallHeight - (isFrontWall(wall) ? scene.cutaway / 100 : 0));
  const visibleWalls = scene.cutNearWalls ? floor.walls.filter(wall => !isFrontWall(wall)) : floor.walls;
  // «Разнос по высоте (%)»: мебель в комнате поднимается в порядке
  // размещения — детерминированно, без случайности.
  const liftMap = useMemo(() => {
    const map = new Map<string, number>();
    if (scene.heightSpread <= 0) return map;
    const step = (scene.heightSpread / 100) * 0.35;
    for (const room of rooms) {
      const inRoom = floor.items
        .filter(item => item.x >= room.bbox.x && item.x <= room.bbox.x + room.bbox.w
          && item.y >= room.bbox.y && item.y <= room.bbox.y + room.bbox.h)
        .sort((a, b) => (a.x + a.y) - (b.x + b.y));
      inRoom.forEach((item, index) => map.set(item.id, index * step));
    }
    return map;
  }, [rooms, floor.items, scene.heightSpread]);
  const lifted = (item: Item): Item => ({ ...item, z0: item.z0 + (liftMap.get(item.id) ?? 0) });
  return (
    <group scale={[scale, scale, scale]} position={[centerX * (1 - scale), 0, centerY * (1 - scale)]}>
      <FloorMeshes rooms={rooms} bounds={bounds} shared={shared} />
      {scene.grid && <GridLines bounds={bounds} />}
      {visibleWalls.map(wall => (
        <SplitWalls key={wall.id} walls={[wall]} height={wallHeightOf(wall)} shared={shared} onSelect={onSelect} openings={floor.openings} />
      ))}
      {visibleWalls.map(wall => (
        <OpeningMeshes key={`${wall.id}-openings`} wall={wall} openings={floor.openings} height={wallHeightOf(wall)} shared={shared} onSelect={onSelect} />
      ))}
      {scene.furniture && floor.items.map(item => {
        const liftedItem = lifted(item);
        const module = item.module ? normalizeCabinetModule(item.module) : null;
        return module
          ? <CabinetItemMesh key={item.id} item={liftedItem} module={module} shared={shared} onSelect={onSelect} />
          : <FurnitureMesh key={item.id} item={liftedItem} shared={shared} onSelect={onSelect} />;
      })}
      <SystemsLayer floor={floor} circuits={circuits} routeHeight={routeHeight} scene={scene} shared={shared} onSelect={onSelect} />
      {showHeatmap && <HeatmapLayer floor={floor} rooms={rooms} />}
      {scene.dimensions && <RoomLabels rooms={rooms} />}
      <HighlightShell selected={selected} floor={floor} shared={shared} />
    </group>
  );
}