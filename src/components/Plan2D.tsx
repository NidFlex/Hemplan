import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { normalizeCabinetModule } from '../domain/cabinet';
import { buildRooms, clampOpeningOffset, openingCenter, openingEndpoints, openingSwing, polyBounds, projectPointToWall, rectPolygon, snapPointToWallNetwork, wallFrame, wallFrameAt, wallPathData, wallPointAt, wallPolygon, wallRenderGeometry } from '../domain/geometry';
import { shade } from '../domain/color';
import { itemSymbol } from './ItemGlyph';
import ObjectPopup from './ObjectPopup';
import { calculateRoomHeatmap } from '../domain/heatmap';
import { findClashes, resolveItemMove, type PlacementOptions } from '../domain/placement';
import { clampOpeningsToWalls, moveWallEndpoint, translateWallConnected } from '../domain/wall-editing';
import { createOrthogonalRouter } from '../domain/routing';
import { linkColor } from '../domain/network';
import { systemLegend } from '../domain/legend';
import { placeCatalogEntry, type CatalogEntry } from '../domain/catalog';
import { areTrunksParallel, detachTrunkMember, findTrunkTap } from '../domain/trunks';
import {
  filletRoute,
  insertRoutePoint,
  moveRouteSegment,
  moveRouteVertex,
  orthogonalizeRoute,
  prepareRouteSegment,
} from '../domain/route-editing';
import type { PrintSystem } from '../domain/print-sheets';
import type { Circuit, Floor, Item, Node, Opening, Pt, RoutePoint, Shaft, VentNode, Wall, WaterNode } from '../domain/types';

type Tool = 'select' | 'wall' | 'arc' | 'room' | 'contour' | 'poly' | 'measure' | 'delete' | 'route' | 'trunk' | 'place';
type RouteKind = 'link' | 'water' | 'drain' | 'vent' | 'trunk';
type LegendLayer = 'walls' | 'items' | 'sockets' | 'lighting' | 'power' | 'lowVoltage' | 'water' | 'drain' | 'ventilation' | 'trunks' | 'conflicts' | 'electrical';
type LegendVisibility = Record<LegendLayer, boolean>;
type RoutePath = { key: string; kind: RouteKind; id: string; system: PrintSystem; legendLayer: LegendLayer; color: string; points: RoutePoint[]; tap?: Pt };
export type Selection =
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
type Gesture =
  | { kind: 'pan'; x: number; y: number; centerX: number; centerY: number }
  | { kind: 'move-wall'; id: string; start: Pt; origin: Wall; originWalls: Wall[] }
  | { kind: 'wall-endpoint'; id: string; end: 'a' | 'b'; start: Pt; originWalls: Wall[] }
  | { kind: 'move-item'; id: string; start: Pt; origin: Pt; clientStart: { x: number; y: number }; moved: boolean }
  | { kind: 'move-opening'; id: string; grabOffset: number }
  | { kind: 'resize-item'; id: string; corner: number; start: Pt; origin: { x: number; y: number; w: number; h: number; rot: number } }
  | { kind: 'poly-vertex'; id: string; index: number; origin: Item }
  | { kind: 'move-node'; id: string; start: Pt; origin: Pt }
  | { kind: 'move-water'; id: string; start: Pt; origin: Pt }
  | { kind: 'move-vent'; id: string; start: Pt; origin: Pt }
  | { kind: 'move-shaft'; id: string; start: Pt; origin: Pt }
  | { kind: 'move-route-vertex'; route: RoutePath; index: number; points: RoutePoint[] }
  | { kind: 'move-route-segment'; route: RoutePath; index: number; horizontal: boolean; startAxis: number; points: RoutePoint[] }
  | { kind: 'draw-wall'; start: Pt; end: Pt; free: boolean }
  | { kind: 'draw-room'; points: Pt[] }
  | { kind: 'draw-contour'; points: Pt[] }
  | { kind: 'measure'; start: Pt; end: Pt };

type WallMovementPreview = {
  start: Pt;
  end: Pt;
  dx: number;
  dy: number;
  length: number;
  committed: boolean;
};

type Props = {
  floor: Floor;
  tool: Tool;
  placement: CatalogEntry | null;
  circuits: Circuit[];
  selected: Selection;
  librarySaved: boolean;
  routeHeight: number;
  routeFillet: number;
  gridStep: number;
  onPrintSheet: (system: PrintSystem) => void;
  onSelect: (selection: Selection) => void;
  onChange: (update: (floor: Floor) => Floor, options?: { skipHistory?: boolean }) => void;
  onCancelPlacement: () => void;
  onSaveToLibrary: (item: Item) => void;
  onEditObject: (item: Item) => void;
  onCutList?: (item: Item) => void;
  onOpenWizard?: () => void;
  onSetTool?: (tool: Tool) => void;
  onOpenCatalog?: () => void;
  onNotify?: (message: string) => void;
  showHeatmap?: boolean;
  showLegend?: boolean;
  onToggleLegend?: () => void;
  legendVisibility?: LegendVisibility;
  onToggleLegendLayer?: (layer: LegendLayer) => void;
  flowEnabled?: boolean;
  flowSpeed?: number;
  placementOptions?: Partial<PlacementOptions>;
  highlightClashes?: boolean;
};

const colors = {
  room: '#111b2a',
  grid: '#243247',
  gridMajor: '#34445d',
  wall: '#73849b',
  exterior: '#bac6d8',
  opening: '#111b2a',
  glass: '#39b8d5',
  item: '#b78354',
  itemSelected: '#57e6bf',
  node: '#5d8fff',
  panel: '#ffac57',
  route: '#d7854c',
  water: '#56c9d8',
  vent: '#a4d17c',
  shaft: '#a777ff',
};

function snap(value: number, grid = 0.05) {
  if (grid <= 0) return value;
  return Math.round(value / grid) * grid;
}

function formatSignedMetres(value: number) {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)} м`;
}

function wallCenter(wall: Wall): Pt {
  return wallFrameAt(wall, wallFrame(wall).length / 2).point;
}
function polygonPoints(points: Pt[]) {
  return points.map(point => `${point.x},${point.y}`).join(' ');
}

function polygonArea(points: Pt[]) {
  return Math.abs(points.reduce((area, point, index) => {
    const next = points[(index + 1) % points.length];
    return area + point.x * next.y - next.x * point.y;
  }, 0)) / 2;
}

function routePathData(points: RoutePoint[], radius: number) {
  return filletRoute(points, radius)
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');
}

function closestSegment(points: RoutePoint[], point: Pt) {
  let best: { index: number; distance: number; horizontal: boolean } | null = null;
  for (let index = 0; index < points.length - 1; index++) {
    const start = points[index];
    const end = points[index + 1];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared < 1e-9) continue;
    const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
    const distance = Math.hypot(point.x - (start.x + dx * t), point.y - (start.y + dy * t));
    if (!best || distance < best.distance) {
      best = { index, distance, horizontal: Math.abs(dx) >= Math.abs(dy) };
    }
  }
  return best;
}

function routeWithEndpoints(
  manual: RoutePoint[] | undefined,
  start: RoutePoint,
  end: RoutePoint,
  route: (from: Pt, to: Pt) => Pt[],
): RoutePoint[] {
  if (manual && manual.length > 1) {
    const points = manual.map(point => ({ ...point }));
    points[0] = { ...points[0], ...start };
    points[points.length - 1] = { ...points[points.length - 1], ...end };
    return orthogonalizeRoute(points);
  }
  const points = route(start, end).map((point, index, all) => ({
    ...point,
    z: index === 0 ? start.z : index === all.length - 1 ? end.z : ((start.z ?? 0) + (end.z ?? 0)) / 2,
  }));
  return orthogonalizeRoute(points);
}

function getWorldPoint(svg: SVGSVGElement, clientX: number, clientY: number): Pt {
  const matrix = svg.getScreenCTM();
  if (!matrix) throw new Error('План пока не готов к взаимодействию');
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  const transformed = point.matrixTransform(matrix.inverse());
  return { x: transformed.x, y: transformed.y };
}

function itemColor(kind: string) {
  if (['fridge', 'washer', 'dw', 'oven'].includes(kind)) return '#8897aa';
  if (['sink', 'basin', 'wc', 'tub', 'shower'].includes(kind)) return '#56aebe';
  if (kind === 'rug') return '#78634a';
  if (kind === 'solid') return '#9b6bff';
  return colors.item;
}

function electricalLegendLayer(kind: string): LegendLayer {
  if (['light', 'spot', 'led', 'sensor', 'switch', 'pass'].includes(kind)) return 'lighting';
  if (['outlet380', 'power', 'ac_out'].includes(kind)) return 'power';
  if (['rj45', 'tv', 'hdmi'].includes(kind)) return 'lowVoltage';
  if (['outlet', 'outlet_hi', 'usb', 'smart'].includes(kind)) return 'sockets';
  return 'electrical';
}

const legendRows: Array<{ layer: LegendLayer; label: string; color: string }> = [
  { layer: 'sockets', ...systemLegend[0] },
  { layer: 'lighting', ...systemLegend[1] },
  { layer: 'power', ...systemLegend[2] },
  { layer: 'lowVoltage', ...systemLegend[3] },
  { layer: 'water', ...systemLegend[4] },
  { layer: 'drain', ...systemLegend[5] },
  { layer: 'ventilation', ...systemLegend[6] },
  { layer: 'trunks', ...systemLegend[7] },
  { layer: 'conflicts', ...systemLegend[8] },
  { layer: 'electrical', label: 'Щит и коробки', color: colors.shaft },
  { layer: 'walls', label: 'Стены и проёмы', color: colors.wall },
  { layer: 'items', label: 'Мебель и техника', color: colors.item },
];

function wallColor(wall: Wall) {
  if (!wall.material) return wall.kind === 'ext' ? colors.exterior : colors.wall;
  const materials: Record<string, string> = {
    concrete: '#bac6d8',
    brick: '#a26d61',
    block: '#9eacbd',
    gypsum: '#73849b',
    wood: '#a8753d',
    glass: '#4cabbc',
    other: '#73849b',
  };
  return materials[wall.material] ?? colors.wall;
}

const cabinetCounterColors: Record<string, string> = {
  stone: '#B9BFC8', wood: '#B07C46', steel: '#A8B2BE', dark: '#4A5260',
};

function markerColor(node: Node) {
  if (node.kind === 'panel') return colors.panel;
  if (node.kind === 'jbox') return '#a777ff';
  if (['light', 'spot', 'led', 'switch'].includes(node.kind)) return '#ffca64';
  if (node.kind === 'outlet380') return '#e75d9d';
  if (['rj45', 'tv', 'hdmi'].includes(node.kind)) return '#20e3d6';
  return colors.node;
}

function nodeSymbol(node: Node, color: string) {
  const { x, y } = node;
  if (node.kind === 'panel') {
    return (
      <>
        <rect x={x - 0.14} y={y - 0.1} width="0.28" height="0.2" rx="0.03" fill={colors.route} stroke="#101825" strokeWidth="0.022" />
        {[0, 1, 2, 3].map(index => (
          <line key={index} x1={x - 0.1 + index * 0.055} y1={y - 0.06} x2={x - 0.1 + index * 0.055} y2={y + 0.06} stroke="#101825" strokeWidth="0.016" />
        ))}
      </>
    );
  }
  if (node.kind === 'jbox') {
    return (
      <>
        <rect x={x - 0.09} y={y - 0.09} width="0.18" height="0.18" rx="0.02" fill="#101825" stroke={color} strokeWidth="0.03" />
        <path d={`M ${x - 0.055} ${y - 0.055} L ${x + 0.055} ${y + 0.055} M ${x + 0.055} ${y - 0.055} L ${x - 0.055} ${y + 0.055}`} stroke={color} strokeWidth="0.022" />
      </>
    );
  }
  if (['outlet', 'usb', 'smart', 'outlet380', 'power', 'ac_out'].includes(node.kind)) {
    return (
      <>
        <circle cx={x} cy={y} r="0.078" fill="#101825" stroke={color} strokeWidth="0.026" />
        <line x1={x - 0.026} y1={y - 0.04} x2={x - 0.026} y2={y + 0.008} stroke={color} strokeWidth="0.02" />
        <line x1={x + 0.026} y1={y - 0.04} x2={x + 0.026} y2={y + 0.008} stroke={color} strokeWidth="0.02" />
      </>
    );
  }
  if (['switch', 'pass'].includes(node.kind)) {
    return (
      <>
        <circle cx={x} cy={y} r="0.075" fill="#101825" stroke={color} strokeWidth="0.026" />
        <line x1={x - 0.035} y1={y + 0.035} x2={x + 0.04} y2={y - 0.04} stroke={color} strokeWidth="0.024" />
      </>
    );
  }
  if (['light', 'spot', 'led', 'sensor'].includes(node.kind)) {
    if (node.kind === 'led') return <circle cx={x} cy={y} r="0.07" fill="none" stroke={color} strokeWidth="0.03" strokeDasharray=".05 .04" />;
    if (node.kind === 'spot') return <circle cx={x} cy={y} r="0.055" fill={color} />;
    return (
      <>
        <circle cx={x} cy={y} r="0.095" fill="none" stroke={color} strokeWidth="0.026" />
        <path d={`M ${x - 0.065} ${y - 0.065} l 0.13 0.13 M ${x + 0.065} ${y - 0.065} l -0.13 0.13`} stroke={color} strokeWidth="0.02" />
      </>
    );
  }
  return (
    <>
      <rect x={x - 0.065} y={y - 0.065} width="0.13" height="0.13" rx="0.02" fill="#101825" stroke={color} strokeWidth="0.024" />
      <circle cx={x} cy={y} r="0.026" fill={color} />
    </>
  );
}

function waterSymbol(node: WaterNode) {
  const { x, y } = node;
  if (node.type === 'drain') {
    return (
      <>
        <circle cx={x} cy={y} r="0.075" fill="#101825" stroke="#8793a4" strokeWidth="0.026" />
        <path d={`M ${x - 0.04} ${y - 0.04} L ${x + 0.04} ${y + 0.04} M ${x + 0.04} ${y - 0.04} L ${x - 0.04} ${y + 0.04}`} stroke="#8793a4" strokeWidth="0.02" />
      </>
    );
  }
  return (
    <>
      <circle cx={x} cy={y} r="0.078" fill="#101825" stroke={colors.water} strokeWidth="0.026" />
      {node.cold && <path d={`M ${x - 0.05} ${y + 0.01} a 0.05 0.05 0 0 1 0.05 -0.05`} fill="none" stroke={colors.water} strokeWidth="0.022" />}
      {node.hot && <path d={`M ${x} ${y - 0.04} a 0.05 0.05 0 0 1 0.05 0.05`} fill="none" stroke="#e18a64" strokeWidth="0.022" />}
    </>
  );
}

function ventSymbol(node: VentNode) {
  const { x, y } = node;
  const color = colors.vent;
  if (node.type === 'fan') {
    return (
      <>
        <circle cx={x} cy={y} r="0.085" fill="#101825" stroke={color} strokeWidth="0.028" />
        {[0, 1, 2, 3].map(index => {
          const angle = index * Math.PI / 2;
          return (
            <path
              key={index}
              d={`M ${x} ${y} Q ${x + Math.cos(angle) * 0.07} ${y + Math.sin(angle) * 0.07} ${x + Math.cos(angle + 0.6) * 0.05} ${y + Math.sin(angle + 0.6) * 0.05}`}
              fill={color}
              fillOpacity=".7"
            />
          );
        })}
      </>
    );
  }
  if (node.type === 'hood') {
    return <path d={`M ${x - 0.1} ${y + 0.06} L ${x - 0.06} ${y - 0.07} L ${x + 0.06} ${y - 0.07} L ${x + 0.1} ${y + 0.06} Z`} fill="#101825" stroke={color} strokeWidth="0.026" />;
  }
  return (
    <>
      <circle cx={x} cy={y} r="0.075" fill="#101825" stroke={color} strokeWidth="0.026" />
      <path d={`M ${x - 0.04} ${y} h 0.08 M ${x + 0.01} ${y - 0.03} l 0.03 0.03 l -0.03 0.03`} fill="none" stroke={color} strokeWidth="0.02" />
    </>
  );
}

export default function Plan2D({
  floor, tool, placement, circuits, selected, librarySaved, routeHeight, routeFillet, gridStep,
  onSelect, onChange, onCancelPlacement, onSaveToLibrary, onEditObject, onCutList, onPrintSheet,
  onOpenWizard, onSetTool, onOpenCatalog, onNotify,
  showHeatmap = false,
  showLegend = true,
  onToggleLegend,
  legendVisibility = {
    walls: true, items: true, sockets: true, lighting: true, power: true, lowVoltage: true,
    water: true, drain: true, ventilation: true, trunks: true, conflicts: true, electrical: true,
  },
  onToggleLegendLayer,
  flowEnabled = true,
  flowSpeed = 1,
  placementOptions = {},
  highlightClashes = false,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const spaceRef = useRef(false);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);
  const [drawingPreview, setDrawingPreview] = useState<{ start: Pt; end: Pt } | null>(null);
  const [wallMovementPreview, setWallMovementPreview] = useState<WallMovementPreview | null>(null);
  const [drawingPointer, setDrawingPointer] = useState<Pt | null>(null);
  const [roomPreview, setRoomPreview] = useState<Pt[] | null>(null);
  const [contourPreview, setContourPreview] = useState<Pt[] | null>(null);
  const [arcPreview, setArcPreview] = useState<Pt[] | null>(null);
  const [polyPreview, setPolyPreview] = useState<Pt[] | null>(null);
  const [interacting, setInteracting] = useState(false);
  const [annotationsOn, setAnnotationsOn] = useState(true);
  const [gapDimsOn, setGapDimsOn] = useState(false);
  const [emptyHintDismissed, setEmptyHintDismissed] = useState(false);
  const [measurePreview, setMeasurePreview] = useState<{ start: Pt; end: Pt } | null>(null);
  const [placementMessage, setPlacementMessage] = useState('');
  const [trunkMemberSelectionState, setTrunkMemberSelectionState] = useState({ trunkId: '', memberId: '' });
  const [placementRotationState, setPlacementRotationState] = useState<{ entryId: string | null; degrees: number }>({ entryId: null, degrees: 0 });
  const placementRotation = placement?.id === placementRotationState.entryId ? placementRotationState.degrees : 0;
  const [placePointer, setPlacePointer] = useState<Pt | null>(null);
  const [popupSize, setPopupSize] = useState({ w: 240, h: 320 });
  // Реальный размер панели объекта: позиционируем по фактическим габаритам,
  // а не по максимальным, чтобы панель точнее помещалась рядом с объектом.
  useLayoutEffect(() => {
    const el = svgRef.current?.parentElement?.querySelector<HTMLElement>('.object-popup');
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    setPopupSize(prev => (prev.w === w && prev.h === h ? prev : { w, h }));
  }, [selected, tool, interacting, floor]);

  const placementGhost = useMemo(() => {
    if (tool !== 'place' || !placement || !placePointer) return null;
    if (placement.kind === 'item') {
      const candidate: Item = {
        id: 'placement-ghost',
        kind: placement.itemKind,
        x: snap(placePointer.x - placement.width / 2, gridStep),
        y: snap(placePointer.y - placement.depth / 2, gridStep),
        w: placement.width,
        h: placement.depth,
        rot: placementRotation,
        z0: placement.elevation,
        z1: placement.elevation + placement.height,
        label: placement.label,
        watt: placement.watt,
        poly: placement.poly,
      };
      const result = resolveItemMove(floor, candidate, { x: candidate.x, y: candidate.y }, placementOptions);
      return {
        kind: 'item' as const,
        x: result.x, y: result.y, rot: result.rot, ok: result.ok, clash: Boolean(result.clash),
        w: placement.width, h: placement.depth, itemKind: placement.itemKind,
        poly: placement.poly,
      };
    }
    if (placement.kind === 'opening') {
      let nearest: { wall: Wall; offset: number; distance: number } | null = null;
      for (const wall of floor.walls) {
        const projection = projectPointToWall(placePointer, wall);
        if (!nearest || projection.distance < nearest.distance) {
          nearest = { wall, offset: projection.offset, distance: projection.distance };
        }
      }
      if (!nearest || nearest.distance > 0.4) {
        return { kind: 'opening' as const, ok: false, wallId: '', offset: 0, width: placement.width, openingType: placement.openingType };
      }
      const length = wallFrame(nearest.wall).length;
      const width = Math.min(placement.width, length);
      const offset = Math.max(width / 2, Math.min(length - width / 2, nearest.offset));
      return { kind: 'opening' as const, ok: true, wallId: nearest.wall.id, offset, width, openingType: placement.openingType };
    }
    return { kind: 'point' as const, x: snap(placePointer.x, gridStep), y: snap(placePointer.y, gridStep), ok: true };
  }, [tool, placement, placePointer, floor, gridStep, placementRotation, placementOptions]);

  const clashIds = useMemo(() => {
    if (!highlightClashes) return new Set<string>();
    return new Set(findClashes(floor).flatMap(clash => clash.bId ? [clash.aId, clash.bId] : [clash.aId]));
  }, [floor, highlightClashes]);
  const [camera, setCamera] = useState<{ x: number | null; y: number | null; zoom: number }>({ x: null, y: null, zoom: 1 });

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const zoomFactor = Math.exp(-event.deltaY * 0.001);
      setCamera(current => ({ ...current, zoom: Math.min(5, Math.max(0.35, current.zoom * zoomFactor)) }));
    };
    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, []);

  const roomWalls = floor.walls;
  const roomOpenings = floor.openings;
  const roomNames = floor.roomNames;
  const { rooms } = useMemo(
    () => buildRooms({ walls: roomWalls, openings: roomOpenings, roomNames }),
    [roomWalls, roomOpenings, roomNames],
  );
  const router = useMemo(
    () => createOrthogonalRouter({ walls: floor.walls, openings: floor.openings }),
    [floor.walls, floor.openings],
  );
  const pipeRouter = useMemo(
    () => createOrthogonalRouter({ walls: floor.walls, openings: floor.openings }, { allowWallCrossing: true }),
    [floor.walls, floor.openings],
  );

  const routePaths = useMemo(() => {
    const result: RoutePath[] = [];
    for (const link of floor.links) {
      const from = floor.nodes.find(node => node.id === link.fromId);
      const to = floor.nodes.find(node => node.id === link.toId);
      if (!from || !to) continue;
      const basePoints = routeWithEndpoints(
        link.waypoints.length ? [from, ...link.waypoints, to] : undefined,
        { ...from, z: from.h },
        { ...to, z: to.h },
        router,
      );
      const toTap = tool === 'route' ? null : findTrunkTap(to, to.id, 'elec', floor.trunks);
      // Магистраль доходит до самого узла — полоса пучка уже показывает подключение
      if (toTap && Math.hypot(toTap.point.x - to.x, toTap.point.y - to.y) < 0.05) continue;
      const circuit = circuits.find(candidate => candidate.id === link.circuitId);
      result.push({
        key: `link:${link.id}`,
        kind: 'link',
        id: link.id,
        system: 'elec',
        legendLayer: electricalLegendLayer(to.kind),
        color: linkColor(circuit?.kind, link.role),
        points: toTap
          ? [{ ...toTap.point, z: to.h }, { x: to.x, y: to.y, z: to.h }]
          : basePoints,
        ...(toTap ? { tap: toTap.point } : {}),
      });
    }
    for (const node of floor.waterNodes) {
      if (node.cold || node.hot) {
        const trunkTap = tool === 'route' ? null : findTrunkTap(node, node.id, 'water', floor.trunks);
        result.push({
          key: `water:${node.id}`,
          kind: 'water',
          id: node.id,
          system: 'water',
          legendLayer: 'water',
          color: colors.water,
          points: trunkTap
            ? [{ ...trunkTap.point, z: node.h }, { x: node.x, y: node.y, z: node.h }]
            : routeWithEndpoints(
              node.waypoints,
              { ...floor.collector, z: floor.collector.h },
              { x: node.x, y: node.y, z: node.h },
              pipeRouter,
            ),
          ...(trunkTap ? { tap: trunkTap.point } : {}),
        });
      }
      if (node.drainDia > 0) {
        result.push({
          key: `drain:${node.id}`,
          kind: 'drain',
          id: node.id,
          system: 'water',
          legendLayer: 'drain',
          color: '#8793a4',
          points: routeWithEndpoints(
            node.drainWaypoints,
            { x: node.x, y: node.y, z: node.h },
            { ...floor.riser, z: 0.05 },
            pipeRouter,
          ),
        });
      }
    }
    for (const node of floor.ventNodes) {
      const shaft = floor.shafts.find(candidate => candidate.id === node.shaftId);
      if (!shaft || node.type === 'supply') continue;
      const trunkTap = tool === 'route' ? null : findTrunkTap(node, node.id, 'vent', floor.trunks);
      result.push({
        key: `vent:${node.id}`,
        kind: 'vent',
        id: node.id,
        system: 'vent',
        legendLayer: 'ventilation',
        color: colors.vent,
        points: trunkTap
          ? [{ x: node.x, y: node.y, z: node.h }, { ...trunkTap.point, z: routeHeight }]
          : routeWithEndpoints(
            node.waypoints,
            { x: node.x, y: node.y, z: node.h },
            { x: shaft.x, y: shaft.y, z: routeHeight },
            pipeRouter,
          ),
        ...(trunkTap ? { tap: trunkTap.point } : {}),
      });
    }
    for (const trunk of floor.trunks) {
      if (trunk.waypoints.length < 2 || (!trunk.manual && trunk.members.length < 2)) continue;
      result.push({
        key: `trunk:${trunk.id}`,
        kind: 'trunk',
        id: trunk.id,
        system: trunk.system === 'vent' ? 'vent' : trunk.system === 'water' || trunk.system === 'drain' ? 'water' : 'elec',
        legendLayer: 'trunks',
        color: trunk.system === 'water' ? colors.water : trunk.system === 'vent' ? colors.vent : colors.route,
        points: trunk.waypoints.map(point => ({ ...point, z: 0 })),
      });
    }
    return result;
  }, [floor, routeHeight, router, pipeRouter, tool, circuits]);

  // Группировка trunks в пучки
  const trunkGroups = useMemo(() => {
    const trunkRoutes = routePaths.filter(r => r.kind === 'trunk');
    const groups: RoutePath[][] = [];
    const used = new Set<string>();

    for (const route of trunkRoutes) {
      if (used.has(route.id)) continue;
      const group = [route];
      used.add(route.id);

      for (const other of trunkRoutes) {
        if (used.has(other.id)) continue;
        if (areTrunksParallel(route, other)) {
          group.push(other);
          used.add(other.id);
        }
      }

      groups.push(group);
    }

    return groups;
  }, [routePaths]);

  // Разведение параллельных магистралей, чтобы пучок читался, а не сливался в одну линию
  const trunkOffsets = useMemo(() => {
    const offsets = new Map<string, Pt>();
    for (const group of trunkGroups) {
      if (group.length < 2) continue;
      const first = group[0];
      let horizontal = true;
      let longest = -1;
      for (let index = 0; index < first.points.length - 1; index++) {
        const dx = first.points[index + 1].x - first.points[index].x;
        const dy = first.points[index + 1].y - first.points[index].y;
        const length = Math.hypot(dx, dy);
        if (length > longest) {
          longest = length;
          horizontal = Math.abs(dx) >= Math.abs(dy);
        }
      }
      group.forEach((route, index) => {
        const shift = (index - (group.length - 1) / 2) * 0.16;
        offsets.set(route.key, horizontal ? { x: 0, y: shift } : { x: shift, y: 0 });
      });
    }
    return offsets;
  }, [trunkGroups]);

  const geometry = useMemo(() => {
    const points = [
      ...floor.walls.flatMap(wall => wallPolygon(wall)),
      ...floor.items.flatMap(item => rectPolygon(item)),
      ...floor.nodes.map(node => ({ x: node.x, y: node.y })),
      ...floor.waterNodes.map(node => ({ x: node.x, y: node.y })),
      ...floor.ventNodes.map(node => ({ x: node.x, y: node.y })),
      ...floor.shafts.map(shaft => ({ x: shaft.x, y: shaft.y })),
    ];
    if (!points.length) return { x: -1, y: -1, w: 12, h: 9 };
    const x = Math.min(...points.map(point => point.x));
    const y = Math.min(...points.map(point => point.y));
    return {
      x: x - 0.8,
      y: y - 0.8,
      w: Math.max(...points.map(point => point.x)) - x + 1.6,
      h: Math.max(...points.map(point => point.y)) - y + 1.6,
    };
  }, [floor]);

  const view = {
    x: (camera.x ?? geometry.x + geometry.w / 2) - geometry.w / camera.zoom / 2,
    y: (camera.y ?? geometry.y + geometry.h / 2) - geometry.h / camera.zoom / 2,
    w: geometry.w / camera.zoom,
    h: geometry.h / camera.zoom,
  };

  function getSnapTolerance() {
    const rect = svgRef.current?.getBoundingClientRect();
    return rect ? Math.max(0.025, Math.min(view.w / rect.width, view.h / rect.height) * 12) : 0.1;
  }

  function snapDrawingPoint(point: Pt, draftPoints: Pt[] = []): Pt {
    const tolerance = getSnapTolerance();
    const candidates = [
      ...draftPoints,
      ...floor.walls.flatMap(wall => [wall.a, wall.b]),
    ];
    const wallSnap = snapPointToWallNetwork(point, floor.walls, tolerance);
    if (wallSnap) candidates.push(wallSnap);
    let best: Pt | null = null;
    let bestDistance = tolerance;
    for (const candidate of candidates) {
      const distance = Math.hypot(candidate.x - point.x, candidate.y - point.y);
      if (distance <= bestDistance) {
        best = candidate;
        bestDistance = distance;
      }
    }
    if (best) return { x: best.x, y: best.y };
    const step = gridStep > 0 ? gridStep : 0.1;
    return { x: snap(point.x, step), y: snap(point.y, step) };
  }

  const wallRenderings = useMemo(() => floor.walls
    .map(wall => ({ wall, ...wallRenderGeometry(wall, floor.walls) }))
    .sort((first, second) => {
      const rank = { part: 0, int: 1, ext: 2 };
      return rank[first.wall.kind] - rank[second.wall.kind]
        || Number(first.wall.loadBearing ?? false) - Number(second.wall.loadBearing ?? false)
        || first.wall.thickness - second.wall.thickness;
    }), [floor.walls]);

  const selectedWall = selected?.kind === 'wall' ? floor.walls.find(wall => wall.id === selected.id) : null;
  const selectedOpening = selected?.kind === 'opening' ? floor.openings.find(opening => opening.id === selected.id) : null;
  const selectedItem = selected?.kind === 'item' ? floor.items.find(item => item.id === selected.id) : null;
  const selectedNode = selected?.kind === 'node' ? floor.nodes.find(node => node.id === selected.id) : null;
  const selectedWaterNode = selected?.kind === 'water' ? floor.waterNodes.find(node => node.id === selected.id) : null;
  const selectedVentNode = selected?.kind === 'vent' ? floor.ventNodes.find(node => node.id === selected.id) : null;
  const selectedShaft = selected?.kind === 'shaft' ? floor.shafts.find(shaft => shaft.id === selected.id) : null;
  const selectedTrunk = selected?.kind === 'trunk' ? floor.trunks.find(trunk => trunk.id === selected.id) : null;
  const trunkMemberSelection = selectedTrunk?.id === trunkMemberSelectionState.trunkId
    ? trunkMemberSelectionState.memberId
    : '';
  const attachedMemberIds = new Set(floor.trunks
    .filter(trunk => trunk.system === selectedTrunk?.system)
    .flatMap(trunk => trunk.members));
  const availableTrunkMembers = !selectedTrunk ? [] : selectedTrunk.system === 'elec'
    ? floor.nodes.filter(node => node.kind !== 'panel' && !attachedMemberIds.has(node.id))
      .map(node => ({ id: node.id, label: trunkMemberName(node.id) }))
    : selectedTrunk.system === 'water'
      ? floor.waterNodes.filter(node => (node.cold || node.hot) && !attachedMemberIds.has(node.id))
        .map(node => ({ id: node.id, label: trunkMemberName(node.id) }))
      : selectedTrunk.system === 'drain'
        ? floor.waterNodes.filter(node => node.drainDia > 0 && !attachedMemberIds.has(node.id))
          .map(node => ({ id: node.id, label: trunkMemberName(node.id) }))
        : floor.ventNodes.filter(node => node.type !== 'supply' && node.shaftId && !attachedMemberIds.has(node.id))
          .map(node => ({ id: node.id, label: trunkMemberName(node.id) }));

  function updateRoute(route: RoutePath, points: RoutePoint[], skipHistory = false) {
    const historyOptions = skipHistory ? { skipHistory: true } : undefined;
    onChange(current => {
      if (route.kind === 'link') {
        return {
          ...current,
          links: current.links.map(link => link.id === route.id
            ? { ...link, waypoints: points.slice(1, -1).map(({ x, y }) => ({ x, y })) }
            : link),
        };
      }
      if (route.kind === 'water') {
        return {
          ...current,
          waterNodes: current.waterNodes.map(node => node.id === route.id
            ? { ...node, waypoints: points.map(({ x, y }) => ({ x, y })) }
            : node),
        };
      }
      if (route.kind === 'drain') {
        return {
          ...current,
          waterNodes: current.waterNodes.map(node => node.id === route.id
            ? { ...node, drainWaypoints: points }
            : node),
        };
      }
      if (route.kind === 'trunk') {
        return {
          ...current,
          trunks: current.trunks.map(trunk => trunk.id === route.id
            ? { ...trunk, waypoints: points.map(({ x, y }) => ({ x, y })), manual: true }
            : trunk),
        };
      }
      return {
        ...current,
        ventNodes: current.ventNodes.map(node => node.id === route.id ? { ...node, waypoints: points } : node),
      };
    }, historyOptions);
  }

  function pointerDown(event: React.PointerEvent<SVGSVGElement>) {
    if (event.button === 2) return;
    const svg = svgRef.current;
    if (!svg) return;
    setWallMovementPreview(null);
    event.currentTarget.focus({ preventScroll: true });
    svg.setPointerCapture(event.pointerId);
    setInteracting(true);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointersRef.current.size === 2) {
      const [first, second] = [...pointersRef.current.values()];
      pinchRef.current = { dist: Math.hypot(second.x - first.x, second.y - first.y), zoom: camera.zoom };
      gestureRef.current = null;
      return;
    }
    const point = getWorldPoint(svg, event.clientX, event.clientY);

    const emptyArea = !(event.target as Element).closest('[data-kind]');
    if (emptyArea && tool === 'select') {
      gestureRef.current = {
        kind: 'pan',
        x: event.clientX,
        y: event.clientY,
        centerX: camera.x ?? geometry.x + geometry.w / 2,
        centerY: camera.y ?? geometry.y + geometry.h / 2,
      };
      return;
    }

    if (spaceRef.current || event.button === 1) {
      gestureRef.current = {
        kind: 'pan',
        x: event.clientX,
        y: event.clientY,
        centerX: camera.x ?? geometry.x + geometry.w / 2,
        centerY: camera.y ?? geometry.y + geometry.h / 2,
      };
      return;
    }

    if (tool === 'place' && placement) {
      const result = placeCatalogEntry(
        floor,
        circuits,
        placement,
        { x: snap(point.x, gridStep), y: snap(point.y, gridStep) },
        placementRotation,
        placementOptions,
      );
      if (result.error) {
        setPlacementMessage(result.error);
        return;
      }
      setPlacementMessage('');
      onChange(() => result.floor);
      onSelect(result.selection);
      if (!event.shiftKey) onCancelPlacement();
      return;
    }

    if (tool === 'wall') {
      const start = snapDrawingPoint(point);
      gestureRef.current = { kind: 'draw-wall', start, end: start, free: event.shiftKey };
      setDrawingPreview({ start, end: start });
      setDrawingPointer(start);
      onSelect(null);
      return;
    }

    if (tool === 'room') {
      const snapped = snapDrawingPoint(point, roomPreview ?? []);
      if (roomPreview && roomPreview.length >= 3 &&
          Math.hypot(snapped.x - roomPreview[0].x, snapped.y - roomPreview[0].y) <= getSnapTolerance()) {
        finishRoom();
        return;
      }
      setRoomPreview(current => {
        if (current?.length && Math.hypot(snapped.x - current[current.length - 1].x, snapped.y - current[current.length - 1].y) < 0.02) return current;
        return current ? [...current, snapped] : [snapped];
      });
      return;
    }

    if (tool === 'arc') {
      const snapped = snapDrawingPoint(point, arcPreview ?? []);
      const points = arcPreview ? [...arcPreview, snapped] : [snapped];
      if (points.length < 3) {
        setArcPreview(points);
        return;
      }
      const [a, arcMid, b] = points;
      const curveArea = (arcMid.x - a.x) * (b.y - a.y) - (arcMid.y - a.y) * (b.x - a.x);
      if (Math.abs(curveArea) < 0.01) {
        setArcPreview(null);
        setDrawingPointer(null);
        onNotify?.('Для дуги выберите точку изгиба, не лежащую на прямой между концами');
        return;
      }
      if (Math.hypot(b.x - a.x, b.y - a.y) >= 0.1) {
        const wall: Wall = {
          id: `wall-${crypto.randomUUID()}`,
          a,
          b,
          arcMid,
          thickness: 0.12,
          kind: 'part',
          height: 2.7,
          material: 'gypsum',
          loadBearing: false,
          demolishable: true,
        };
        onChange(current => ({ ...current, walls: [...current.walls, wall] }));
        onSelect({ kind: 'wall', id: wall.id });
      }
      setArcPreview(null);
      setDrawingPointer(null);
      return;
    }

    if (tool === 'contour') {
      const snapped = snapDrawingPoint(point, contourPreview ?? []);
      if (contourPreview && contourPreview.length >= 3 &&
          Math.hypot(snapped.x - contourPreview[0].x, snapped.y - contourPreview[0].y) <= getSnapTolerance()) {
        finishContour(true);
        return;
      }
      setContourPreview(current => {
        if (current?.length && Math.hypot(snapped.x - current[current.length - 1].x, snapped.y - current[current.length - 1].y) < 0.02) return current;
        return current ? [...current, snapped] : [snapped];
      });
      return;
    }

    if (tool === 'poly') {
      const snapped = snapDrawingPoint(point, polyPreview ?? []);
      if (polyPreview && polyPreview.length >= 3 &&
          Math.hypot(snapped.x - polyPreview[0].x, snapped.y - polyPreview[0].y) <= getSnapTolerance()) {
        finishPoly();
        return;
      }
      setPolyPreview(current => {
        if (current?.length && Math.hypot(snapped.x - current[current.length - 1].x, snapped.y - current[current.length - 1].y) < 0.02) return current;
        return current ? [...current, snapped] : [snapped];
      });
      return;
    }

    if (tool === 'measure') {
      const snapped = { x: snap(point.x, gridStep > 0 ? gridStep : 0.1), y: snap(point.y, gridStep > 0 ? gridStep : 0.1) };
      gestureRef.current = { kind: 'measure', start: snapped, end: snapped };
      setMeasurePreview({ start: snapped, end: snapped });
      return;
    }

    if (tool === 'delete') {
      const target = (event.target as Element).closest<SVGElement>('[data-kind][data-id]');
      if (!target) return;
      const kind = target.dataset.kind;
      const id = target.dataset.id;
      if (!kind || !id) return;
      deleteById(kind as NonNullable<Selection>['kind'], id);
      return;
    }

    if (tool === 'trunk') {
      const routeElement = (event.target as Element).closest<SVGElement>('[data-route-key]');
      const route = routePaths.find(candidate => candidate.key === routeElement?.dataset.routeKey);
      onSelect(route?.kind === 'trunk' ? { kind: 'trunk', id: route.id } : null);
      return;
    }

    const target = (event.target as Element).closest<SVGElement>('[data-kind][data-id]');
    if (tool === 'route') {
      const routeElement = (event.target as Element).closest<SVGElement>('[data-route-key]');
      const route = routePaths.find(candidate => candidate.key === routeElement?.dataset.routeKey);
      if (route) {
        const routeIndex = routeElement?.dataset.routeIndex;
        if (routeIndex !== undefined) {
          gestureRef.current = {
            kind: 'move-route-vertex',
            route,
            index: Number(routeIndex),
            points: route.points.map(value => ({ ...value })),
          };
          return;
        }
        const segment = closestSegment(route.points, point);
        if (!segment) return;
        const prepared = prepareRouteSegment(route.points, segment.index, segment.horizontal);
        gestureRef.current = {
          kind: 'move-route-segment',
          route,
          index: prepared.index,
          horizontal: segment.horizontal,
          startAxis: segment.horizontal
            ? prepared.points[prepared.index].y
            : prepared.points[prepared.index].x,
          points: prepared.points,
        };
        return;
      }
      const nearest = routePaths
        .map(candidate => ({ route: candidate, segment: closestSegment(candidate.points, point) }))
        .filter((entry): entry is { route: RoutePath; segment: NonNullable<typeof entry.segment> } =>
          entry.segment !== null && entry.segment.distance <= 0.34)
        .sort((a, b) => a.segment.distance - b.segment.distance)[0];
      if (nearest) {
        updateRoute(nearest.route, insertRoutePoint(
          nearest.route.points,
          nearest.segment.index,
          { x: snap(point.x, gridStep), y: snap(point.y, gridStep) },
        ));
      }
      onSelect(null);
      return;
    }

    if (!target) {
      onSelect(null);
      return;
    }
    const kind = target.dataset.kind;
    const id = target.dataset.id;
    if (!kind || !id) return;
    onSelect({ kind: kind as NonNullable<Selection>['kind'], id });
    const polyVertex = (event.target as Element).closest<SVGElement>('[data-poly-vertex]')?.dataset.polyVertex;
    if (polyVertex !== undefined && kind === 'item') {
      const item = floor.items.find(candidate => candidate.id === id);
      if (item && !item.locked && item.poly) {
        gestureRef.current = { kind: 'poly-vertex', id, index: Number(polyVertex), origin: item };
        return;
      }
    }
    const resizeCorner = (event.target as Element).closest<SVGElement>('[data-resize-corner]')?.dataset.resizeCorner;
    if (resizeCorner !== undefined && kind === 'item') {
      const item = floor.items.find(candidate => candidate.id === id);
      if (item && !item.locked) {
        gestureRef.current = {
          kind: 'resize-item',
          id,
          corner: Number(resizeCorner),
          start: point,
          origin: { x: item.x, y: item.y, w: item.w, h: item.h, rot: item.rot },
        };
        return;
      }
    }
    if (kind === 'item') {
      const item = floor.items.find(candidate => candidate.id === id);
      if (item && !item.locked) {
        setPlacementMessage('');
        gestureRef.current = { kind: 'move-item', id, start: point, origin: { x: item.x, y: item.y }, clientStart: { x: event.clientX, y: event.clientY }, moved: false };
      }
    } else if (kind === 'wall') {
      const wall = floor.walls.find(candidate => candidate.id === id);
      if (wall) {
        const wallEnd = (event.target as Element).closest<SVGElement>('[data-wall-end]')?.dataset.wallEnd;
        if ((wallEnd === 'a' || wallEnd === 'b') && !wall.arcMid) {
          gestureRef.current = { kind: 'wall-endpoint', id, end: wallEnd, start: point, originWalls: floor.walls };
          return;
        }
        const center = wallCenter(wall);
        gestureRef.current = { kind: 'move-wall', id, start: point, origin: wall, originWalls: floor.walls };
        setWallMovementPreview({
          start: center,
          end: center,
          dx: 0,
          dy: 0,
          length: wallFrame(wall).length,
          committed: false,
        });
      }
    } else if (kind === 'opening') {
      const opening = floor.openings.find(candidate => candidate.id === id);
      const wall = opening && floor.walls.find(candidate => candidate.id === opening.wallId);
      if (opening && wall) {
        gestureRef.current = {
          kind: 'move-opening',
          id,
          grabOffset: opening.offset - projectPointToWall(point, wall).offset,
        };
      }
    } else if (kind === 'node') {
      const node = floor.nodes.find(candidate => candidate.id === id);
      if (node) gestureRef.current = { kind: 'move-node', id, start: point, origin: { x: node.x, y: node.y } };
    } else if (kind === 'water') {
      const node = floor.waterNodes.find(candidate => candidate.id === id);
      if (node) gestureRef.current = { kind: 'move-water', id, start: point, origin: { x: node.x, y: node.y } };
    } else if (kind === 'vent') {
      const node = floor.ventNodes.find(candidate => candidate.id === id);
      if (node) gestureRef.current = { kind: 'move-vent', id, start: point, origin: { x: node.x, y: node.y } };
    } else if (kind === 'shaft') {
      const shaft = floor.shafts.find(candidate => candidate.id === id);
      if (shaft) gestureRef.current = { kind: 'move-shaft', id, start: point, origin: { x: shaft.x, y: shaft.y } };
    }
  }

  function pointerMove(event: React.PointerEvent<SVGSVGElement>) {
    if (pointersRef.current.has(event.pointerId)) {
      pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [first, second] = [...pointersRef.current.values()];
      const dist = Math.hypot(second.x - first.x, second.y - first.y);
      const base = pinchRef.current;
      setCamera(current => ({ ...current, zoom: Math.min(5, Math.max(0.35, base.zoom * dist / Math.max(1, base.dist))) }));
      return;
    }
    const gesture = gestureRef.current;
    if (!gesture) {
      const svg = svgRef.current;
      if (svg && ['room', 'contour', 'arc', 'poly'].includes(tool)) {
        const point = getWorldPoint(svg, event.clientX, event.clientY);
        const draft = tool === 'room' ? roomPreview ?? []
          : tool === 'contour' ? contourPreview ?? []
            : tool === 'arc' ? arcPreview ?? []
              : polyPreview ?? [];
        setDrawingPointer(snapDrawingPoint(point, draft));
      }
      if (tool === 'place' && placement) {
        if (svg) setPlacePointer(getWorldPoint(svg, event.clientX, event.clientY));
      }
      return;
    }
    if (gesture.kind === 'pan') {
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return;
      setCamera(current => ({
        ...current,
        x: gesture.centerX - ((event.clientX - gesture.x) / rect.width) * view.w,
        y: gesture.centerY - ((event.clientY - gesture.y) / rect.height) * view.h,
      }));
      return;
    }
    const svg = svgRef.current;
    if (!svg) return;
    const point = getWorldPoint(svg, event.clientX, event.clientY);
    if (gesture.kind === 'move-wall') {
      const dx = snap(point.x - gesture.start.x, gridStep);
      const dy = snap(point.y - gesture.start.y, gridStep);
      const walls = translateWallConnected(gesture.originWalls, gesture.id, { x: dx, y: dy });
      const moved = walls.find(wall => wall.id === gesture.id)!;
      onChange(current => ({
        ...current,
        walls,
        openings: clampOpeningsToWalls(current.openings, walls),
      }), { skipHistory: true });
      setWallMovementPreview({
        start: wallCenter(gesture.origin),
        end: wallCenter(moved),
        dx,
        dy,
        length: wallFrame(gesture.origin).length,
        committed: false,
      });
      return;
    }
    if (gesture.kind === 'wall-endpoint') {
      const target = { x: snap(point.x, gridStep), y: snap(point.y, gridStep) };
      const walls = moveWallEndpoint(gesture.originWalls, gesture.id, gesture.end, target, getSnapTolerance());
      onChange(current => ({
        ...current,
        walls,
        openings: clampOpeningsToWalls(current.openings, walls),
      }), { skipHistory: true });
      return;
    }
    if (gesture.kind === 'draw-wall') {
      const dx = point.x - gesture.start.x;
      const dy = point.y - gesture.start.y;
      const free = gesture.free || event.shiftKey;
      const candidate = free
        ? point
        : Math.abs(dx) >= Math.abs(dy)
          ? { x: point.x, y: gesture.start.y }
          : { x: gesture.start.x, y: point.y };
      const end = snapDrawingPoint(candidate);
      gestureRef.current = { ...gesture, end, free };
      setDrawingPreview({ start: gesture.start, end });
      setDrawingPointer(end);
      return;
    }
    if (gesture.kind === 'measure') {
      const snapped = { x: snap(point.x, gridStep > 0 ? gridStep : 0.1), y: snap(point.y, gridStep > 0 ? gridStep : 0.1) };
      gestureRef.current = { ...gesture, end: snapped };
      setMeasurePreview({ start: gesture.start, end: snapped });
      return;
    }
    if (gesture.kind === 'move-route-vertex') {
      updateRoute(gesture.route, moveRouteVertex(gesture.points, gesture.index, {
        x: snap(point.x, gridStep),
        y: snap(point.y, gridStep),
      }), true);
      return;
    }
    if (gesture.kind === 'move-route-segment') {
      const coordinate = snap(gesture.horizontal ? point.y : point.x, gridStep);
      const delta = coordinate - snap(gesture.startAxis, gridStep);
      updateRoute(
        gesture.route,
        moveRouteSegment(gesture.points, gesture.index, gesture.horizontal, delta),
        true,
      );
      return;
    }
    if (gesture.kind === 'move-opening') {
      const opening = floor.openings.find(candidate => candidate.id === gesture.id);
      const wall = opening && floor.walls.find(candidate => candidate.id === opening.wallId);
      if (!opening || !wall) return;
      const offset = clampOpeningOffset(wall, opening, snap(
        projectPointToWall(point, wall).offset + gesture.grabOffset,
        gridStep,
      ));
      onChange(current => ({
        ...current,
        openings: current.openings.map(candidate => candidate.id === gesture.id ? { ...candidate, offset } : candidate),
      }), { skipHistory: true });
      return;
    }
    if (gesture.kind === 'resize-item') {
      const origin = gesture.origin;
      const angle = -origin.rot * Math.PI / 180;
      const dx = point.x - gesture.start.x;
      const dy = point.y - gesture.start.y;
      const lx = dx * Math.cos(angle) - dy * Math.sin(angle);
      const ly = dx * Math.sin(angle) + dy * Math.cos(angle);
      // 0–3 — углы, 4–7 — середины сторон (верх/право/низ/лево):
      // стороны тянут только один габарит, круглые предметы растягиваются в овал.
      const corner = gesture.corner;
      const isLeft = corner === 0 || corner === 3 || corner === 7;
      const isRight = corner === 1 || corner === 2 || corner === 5;
      const isTop = corner === 0 || corner === 1 || corner === 4;
      const isBottom = corner === 2 || corner === 3 || corner === 6;
      const rawW = isLeft ? origin.w - lx : isRight ? origin.w + lx : origin.w;
      const rawH = isTop ? origin.h - ly : isBottom ? origin.h + ly : origin.h;
      const w = Math.max(0.1, rawW);
      const h = Math.max(0.1, rawH);
      const sx = isLeft ? origin.w - w : 0;
      const sy = isTop ? origin.h - h : 0;
      const cos = Math.cos(origin.rot * Math.PI / 180);
      const sin = Math.sin(origin.rot * Math.PI / 180);
      onChange(current => ({
        ...current,
        items: current.items.map(candidate => candidate.id === gesture.id
          ? { ...candidate, x: origin.x + sx * cos - sy * sin, y: origin.y + sx * sin + sy * cos, w, h }
          : candidate),
      }), { skipHistory: true });
      return;
    }
    if (gesture.kind === 'poly-vertex') {
      const item = floor.items.find(candidate => candidate.id === gesture.id);
      if (!item || !item.poly) return;
      const cx = item.x + item.w / 2;
      const cy = item.y + item.h / 2;
      const angle = -item.rot * Math.PI / 180;
      const dx = point.x - cx;
      const dy = point.y - cy;
      const lx = dx * Math.cos(angle) - dy * Math.sin(angle) + item.w / 2;
      const ly = dx * Math.sin(angle) + dy * Math.cos(angle) + item.h / 2;
      const poly = item.poly.map((vertex, index) => index === gesture.index
        ? { x: snap(lx, gridStep), y: snap(ly, gridStep) }
        : vertex);
      const minX = Math.min(...poly.map(vertex => vertex.x));
      const minY = Math.min(...poly.map(vertex => vertex.y));
      const maxX = Math.max(...poly.map(vertex => vertex.x));
      const maxY = Math.max(...poly.map(vertex => vertex.y));
      const cos = Math.cos(item.rot * Math.PI / 180);
      const sin = Math.sin(item.rot * Math.PI / 180);
      onChange(current => ({
        ...current,
        items: current.items.map(candidate => candidate.id === gesture.id ? {
          ...candidate,
          x: item.x + minX * cos - minY * sin,
          y: item.y + minX * sin + minY * cos,
          w: Math.max(0.1, maxX - minX),
          h: Math.max(0.1, maxY - minY),
          poly: poly.map(vertex => ({ x: vertex.x - minX, y: vertex.y - minY })),
        } : candidate),
      }), { skipHistory: true });
      return;
    }
    if (gesture.kind === 'draw-room' || gesture.kind === 'draw-contour') return;
    const x = snap(gesture.origin.x + point.x - gesture.start.x, gridStep);
    const y = snap(gesture.origin.y + point.y - gesture.start.y, gridStep);
    if (gesture.kind === 'move-item') {
      // Клик без.drag не должен двигать объект (в т.ч. магнитом к стене).
      if (!gesture.moved) {
        if (Math.hypot(event.clientX - gesture.clientStart.x, event.clientY - gesture.clientStart.y) < 4) return;
        gesture.moved = true;
      }
      const item = floor.items.find(candidate => candidate.id === gesture.id);
      if (!item) return;
      const result = resolveItemMove(floor, item, { x, y }, placementOptions);
      setPlacementMessage(result.ok ? '' : result.unlocked
        ? 'Конфликт со стеной или предметом — отпустите в свободном месте'
        : 'Перемещение заблокировано: столкновение со стеной или предметом');
      if (result.ok || result.unlocked) {
        const dx = result.x - item.x;
        const dy = result.y - item.y;
        onChange(current => ({
          ...current,
          items: current.items.map(candidate => candidate.id === gesture.id ? { ...candidate, x: result.x, y: result.y, rot: result.rot } : candidate),
          waterNodes: current.waterNodes.map(node => node.itemId === gesture.id
            ? {
              ...node,
              x: node.x + dx,
              y: node.y + dy,
              waypoints: node.waypoints?.map((point, index) => index === 0
                ? { ...point, x: point.x + dx, y: point.y + dy }
                : point),
              drainWaypoints: node.drainWaypoints?.map((point, index) => index === 0
                ? { ...point, x: point.x + dx, y: point.y + dy }
                : point),
            }
            : node),
        }), { skipHistory: true });
      }
    } else if (gesture.kind === 'move-node') {
      onChange(current => ({
        ...current,
        nodes: current.nodes.map(node => node.id === gesture.id ? { ...node, x, y } : node),
      }), { skipHistory: true });
    } else if (gesture.kind === 'move-water') {
      onChange(current => ({
        ...current,
        waterNodes: current.waterNodes.map(node => node.id === gesture.id ? {
          ...node,
          x,
          y,
          waypoints: node.waypoints?.map((point, index) => index === 0 ? { ...point, x, y } : point),
          drainWaypoints: node.drainWaypoints?.map((point, index) => index === 0 ? { ...point, x, y } : point),
        } : node),
      }), { skipHistory: true });
    } else if (gesture.kind === 'move-vent') {
      onChange(current => ({
        ...current,
        ventNodes: current.ventNodes.map(node => node.id === gesture.id ? {
          ...node, x, y,
          waypoints: node.waypoints?.map((point, index) => index === 0 ? { ...point, x, y } : point),
        } : node),
      }), { skipHistory: true });
    } else if (gesture.kind === 'move-shaft') {
      onChange(current => ({
        ...current,
        shafts: current.shafts.map(shaft => shaft.id === gesture.id ? { ...shaft, x, y } : shaft),
        ventNodes: current.ventNodes.map(node => node.shaftId === gesture.id && node.waypoints?.length
          ? {
            ...node,
            waypoints: node.waypoints.map((point, index) => index === node.waypoints!.length - 1
              ? { ...point, x, y }
              : point),
          }
          : node),
      }), { skipHistory: true });
    }
  }

  function pointerUp(event: React.PointerEvent<SVGSVGElement>) {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    const gesture = gestureRef.current;
    gestureRef.current = null;
    setInteracting(false);
    setDrawingPreview(null);
    setMeasurePreview(null);
    if (!gesture) return;
    // Жесты, которые меняют план только промежуточными кадрами (skipHistory),
    // фиксируются в истории один раз в конце — отмена возвращает сразу к началу жеста.
    if (['resize-item', 'poly-vertex', 'move-node', 'move-water', 'move-vent', 'move-shaft', 'move-route-vertex', 'move-route-segment'].includes(gesture.kind)) {
      onChange(current => current);
    }
    if (gesture.kind === 'move-wall') {
      const point = getWorldPoint(event.currentTarget, event.clientX, event.clientY);
      const dx = snap(point.x - gesture.start.x, gridStep);
      const dy = snap(point.y - gesture.start.y, gridStep);
      const walls = translateWallConnected(gesture.originWalls, gesture.id, { x: dx, y: dy });
      const moved = walls.find(wall => wall.id === gesture.id)!;
      const currentWall = floor.walls.find(wall => wall.id === gesture.id);
      const isAtOrigin = currentWall &&
        currentWall.a.x === gesture.origin.a.x && currentWall.a.y === gesture.origin.a.y &&
        currentWall.b.x === gesture.origin.b.x && currentWall.b.y === gesture.origin.b.y &&
        currentWall.arcMid?.x === gesture.origin.arcMid?.x &&
        currentWall.arcMid?.y === gesture.origin.arcMid?.y;
      if (dx === 0 && dy === 0 && isAtOrigin) {
        setWallMovementPreview(null);
        return;
      }
      onChange(current => ({
        ...current,
        walls,
        openings: clampOpeningsToWalls(current.openings, walls),
      }));
      setWallMovementPreview(dx === 0 && dy === 0 ? null : {
          start: wallCenter(gesture.origin),
          end: wallCenter(moved),
          dx,
          dy,
          length: wallFrame(gesture.origin).length,
          committed: true,
        });
      return;
    }
    if (gesture.kind === 'wall-endpoint') {
      const point = getWorldPoint(event.currentTarget, event.clientX, event.clientY);
      const target = { x: snap(point.x, gridStep), y: snap(point.y, gridStep) };
      const walls = moveWallEndpoint(gesture.originWalls, gesture.id, gesture.end, target, getSnapTolerance());
      const originWall = gesture.originWalls.find(wall => wall.id === gesture.id);
      const nextEnd = gesture.end === 'a' ? walls.find(wall => wall.id === gesture.id)!.a : walls.find(wall => wall.id === gesture.id)!.b;
      const prevEnd = originWall && (gesture.end === 'a' ? originWall.a : originWall.b);
      if (prevEnd && prevEnd.x === nextEnd.x && prevEnd.y === nextEnd.y) return;
      onChange(current => ({
        ...current,
        walls,
        openings: clampOpeningsToWalls(current.openings, walls),
      }));
      return;
    }
    if (gesture.kind === 'move-opening') {
      const point = getWorldPoint(event.currentTarget, event.clientX, event.clientY);
      const opening = floor.openings.find(candidate => candidate.id === gesture.id);
      const wall = opening && floor.walls.find(candidate => candidate.id === opening.wallId);
      if (!opening || !wall) return;
      const offset = clampOpeningOffset(wall, opening, snap(
        projectPointToWall(point, wall).offset + gesture.grabOffset,
        gridStep,
      ));
      onChange(current => ({
        ...current,
        openings: current.openings.map(candidate => candidate.id === gesture.id ? { ...candidate, offset } : candidate),
      }));
      return;
    }
    if (gesture.kind === 'move-item') {
      if (!gesture.moved) return;
      const point = getWorldPoint(event.currentTarget, event.clientX, event.clientY);
      const x = snap(gesture.origin.x + point.x - gesture.start.x, gridStep);
      const y = snap(gesture.origin.y + point.y - gesture.start.y, gridStep);
      const item = floor.items.find(candidate => candidate.id === gesture.id);
      if (!item) return;
      const result = resolveItemMove(floor, item, { x, y }, placementOptions);
      if (!result.ok && !result.unlocked) {
        setPlacementMessage('Перемещение заблокировано: столкновение со стеной или предметом');
        onChange(current => current);
        return;
      }
      const host = result.surfaceId ? floor.items.find(candidate => candidate.id === result.surfaceId) : undefined;
      const ownHeight = Math.max(0.01, item.z1 - item.z0);
      const updated: Item = {
        ...item,
        x: result.x,
        y: result.y,
        rot: result.rot,
        z0: host?.z1 ?? (item.hostId ? 0 : item.z0),
        z1: host ? host.z1 + ownHeight : item.hostId ? ownHeight : item.z1,
        hostId: host?.id,
      };
      setPlacementMessage('');
      onChange(current => ({
        ...current,
        items: current.items.map(candidate => candidate.id === gesture.id ? updated : candidate),
        waterNodes: current.waterNodes.map(node => {
          if (node.itemId !== gesture.id) return node;
          const dx = result.x - item.x;
          const dy = result.y - item.y;
          return {
            ...node,
            x: node.x + dx,
            y: node.y + dy,
            waypoints: node.waypoints?.map((point, index) => index === 0
              ? { ...point, x: point.x + dx, y: point.y + dy }
              : point),
            drainWaypoints: node.drainWaypoints?.map((point, index) => index === 0
              ? { ...point, x: point.x + dx, y: point.y + dy }
              : point),
          };
        }),
      }));
      return;
    }
    if (gesture.kind !== 'draw-wall') return;
    const point = getWorldPoint(event.currentTarget, event.clientX, event.clientY);
    const dx = point.x - gesture.start.x;
    const dy = point.y - gesture.start.y;
    const free = gesture.free || event.shiftKey;
    const candidate = free
      ? point
      : Math.abs(dx) >= Math.abs(dy)
        ? { x: point.x, y: gesture.start.y }
        : { x: gesture.start.x, y: point.y };
    const end = snapDrawingPoint(candidate);
    setDrawingPointer(null);
    if (Math.hypot(end.x - gesture.start.x, end.y - gesture.start.y) < 0.1) return;
    const wall: Wall = {
      id: `wall-${crypto.randomUUID()}`,
      a: gesture.start,
      b: end,
      thickness: 0.12,
      kind: 'part',
      height: 2.7,
      material: 'gypsum',
      loadBearing: false,
      demolishable: true,
    };
    onChange(current => ({ ...current, walls: [...current.walls, wall] }));
    onSelect({ kind: 'wall', id: wall.id });
  }

  function deleteById(kind: NonNullable<Selection>['kind'], id: string) {
    if (kind === 'item') onChange(current => ({
      ...current,
      items: current.items.filter(item => item.id !== id),
      waterNodes: current.waterNodes.filter(node => node.itemId !== id),
    }));
    if (kind === 'node') onChange(current => ({ ...current, nodes: current.nodes.filter(node => node.id !== id) }));
    if (kind === 'water') onChange(current => ({ ...current, waterNodes: current.waterNodes.filter(node => node.id !== id) }));
    if (kind === 'vent') onChange(current => ({ ...current, ventNodes: current.ventNodes.filter(node => node.id !== id) }));
    if (kind === 'shaft') onChange(current => ({
      ...current,
      shafts: current.shafts.filter(shaft => shaft.id !== id),
      ventNodes: current.ventNodes.map(node => node.shaftId === id ? { ...node, shaftId: null } : node),
    }));
    if (kind === 'wall') onChange(current => ({
      ...current,
      walls: current.walls.filter(wall => wall.id !== id),
      openings: current.openings.filter(opening => opening.wallId !== id),
    }));
    if (kind === 'trunk') onChange(current => {
      const trunks = current.trunks.filter(trunk => trunk.id !== id);
      const trunkIds = new Set(trunks.map(trunk => trunk.id));
      return {
        ...current,
        trunks: trunks.map(trunk => trunk.parentId && !trunkIds.has(trunk.parentId)
          ? { ...trunk, parentId: undefined }
          : trunk),
      };
    });
    onSelect(null);
  }

  function deleteSelected() {
    if (!selected) return;
    const label = selectedItem?.label ?? selectedNode?.label ?? selectedWaterNode?.note
      ?? selectedVentNode?.note ?? selectedShaft?.label ?? selectedTrunk?.label ?? 'Объект';
    deleteById(selected.kind, selected.id);
    onNotify?.(`Удалено: ${label} · Ctrl+Z — вернуть`);
  }

  function detachMemberFromTrunk(memberId: string) {
    const trunkRemains = Boolean(selectedTrunk && (
      selectedTrunk.manual ||
      selectedTrunk.members.filter(id => id !== memberId).length >= 2
    ));
    onChange(current => detachTrunkMember(current, memberId));
    if (!trunkRemains) onSelect(null);
  }

  function setTrunkLevel(value: string) {
    if (!selectedTrunk) return;
    const level = value === 'floor' || value === 'wall' || value === 'ceil' ? value : Number(value);
    if (typeof level === 'number' && !Number.isFinite(level)) return;
    onChange(current => ({
      ...current,
      trunks: current.trunks.map(trunk => trunk.id === selectedTrunk.id
        ? { ...trunk, level, manual: true }
        : trunk),
    }));
  }

  function addTrunkMember() {
    if (!selectedTrunk || !availableTrunkMembers.some(member => member.id === trunkMemberSelection)) return;
    const trunkId = selectedTrunk.id;
    const memberId = trunkMemberSelection;
    onChange(current => ({
      ...current,
      trunks: current.trunks.map(trunk => trunk.id === trunkId && !trunk.members.includes(memberId)
        ? { ...trunk, members: [...trunk.members, memberId], manual: true }
        : trunk),
    }));
    setTrunkMemberSelectionState({ trunkId: selectedTrunk.id, memberId: '' });
  }

  function trunkMemberName(id: string) {
    const node = floor.nodes.find(candidate => candidate.id === id);
    if (node) return node.label || node.note || node.kind;
    const waterNode = floor.waterNodes.find(candidate => candidate.id === id);
    if (waterNode) return waterNode.note || waterNode.type;
    const ventNode = floor.ventNodes.find(candidate => candidate.id === id);
    return ventNode ? ventNode.note || ventNode.type : id;
  }

  function finishRoom() {
    if (!roomPreview || roomPreview.length < 3) {
      onNotify?.('Для комнаты укажите не менее трёх точек');
      return;
    }
    const points = roomPreview.filter((point, index) => index === 0 ||
      Math.hypot(point.x - roomPreview[index - 1].x, point.y - roomPreview[index - 1].y) >= 0.02);
    if (points.length > 2 && Math.hypot(points[0].x - points[points.length - 1].x, points[0].y - points[points.length - 1].y) < 0.02) points.pop();
    if (points.length < 3 || polygonArea(points) < 0.01) {
      onNotify?.('Контур комнаты слишком мал или вырожден');
      return;
    }
    const walls: Wall[] = [];
    for (let i = 0; i < points.length; i++) {
      const start = points[i];
      const end = points[(i + 1) % points.length];
      walls.push({
        id: `wall-${crypto.randomUUID()}`,
        a: start,
        b: end,
        thickness: 0.12,
        kind: 'part',
        height: 2.7,
        material: 'gypsum',
        loadBearing: false,
        demolishable: true,
      });
    }
    onChange(current => ({ ...current, walls: [...current.walls, ...walls] }));
    onSelect({ kind: 'wall', id: walls[walls.length - 1].id });
    setRoomPreview(null);
    setDrawingPointer(null);
  }

  function finishContour(close = false) {
    if (!contourPreview || contourPreview.length < 2) {
      onNotify?.('Для цепи стен укажите не менее двух точек');
      return;
    }
    const points = contourPreview.filter((point, index) => index === 0 ||
      Math.hypot(point.x - contourPreview[index - 1].x, point.y - contourPreview[index - 1].y) >= 0.02);
    const closed = close || (points.length > 2 &&
      Math.hypot(points[0].x - points[points.length - 1].x, points[0].y - points[points.length - 1].y) < 0.02);
    if (closed && points.length > 2 &&
        Math.hypot(points[0].x - points[points.length - 1].x, points[0].y - points[points.length - 1].y) < 0.02) points.pop();
    if (points.length < 2) {
      onNotify?.('Для цепи стен укажите не менее двух точек');
      return;
    }
    const walls: Wall[] = [];
    const segmentCount = points.length - 1 + (closed && points.length > 2 ? 1 : 0);
    for (let i = 0; i < segmentCount; i++) {
      walls.push({
        id: `wall-${crypto.randomUUID()}`,
        a: points[i],
        b: points[(i + 1) % points.length],
        thickness: 0.12,
        kind: 'part',
        height: 2.7,
        material: 'gypsum',
        loadBearing: false,
        demolishable: true,
      });
    }
    onChange(current => ({ ...current, walls: [...current.walls, ...walls] }));
    onSelect({ kind: 'wall', id: walls[walls.length - 1].id });
    setContourPreview(null);
    setDrawingPointer(null);
  }

  function finishPoly() {
    if (!polyPreview || polyPreview.length < 3) {
      onNotify?.('Для контура укажите не менее трёх точек');
      return;
    }
    const bounds = polyBounds(polyPreview);
    const item: Item = {
      id: `solid-${crypto.randomUUID()}`,
      kind: 'solid',
      x: bounds.x,
      y: bounds.y,
      w: Math.max(0.01, bounds.w),
      h: Math.max(0.01, bounds.h),
      rot: 0,
      z0: 0,
      z1: 0.9,
      label: 'Свой контур',
      watt: 0,
      color: '#9b6bff',
      poly: polyPreview.map(point => ({ x: point.x - bounds.x, y: point.y - bounds.y })),
    };
    onChange(current => ({ ...current, items: [...current.items, item] }));
    onSelect({ kind: 'item', id: item.id });
    setPolyPreview(null);
    setPlacementMessage('Контур создан · задайте высоту в инспекторе');
    onNotify?.('Контур создан · задайте высоту в панели объекта');
  }

  function rotateSelectedItem(delta: number) {
    if (!selectedItem) return;
    onChange(current => ({
      ...current,
      items: current.items.map(item => item.id === selectedItem.id ? { ...item, rot: item.rot + delta } : item),
    }));
  }

  function duplicateSelectedItem() {
    if (!selectedItem) return;
    const copy: Item = {
      ...selectedItem,
      id: `${selectedItem.kind}-${crypto.randomUUID()}`,
      x: selectedItem.x + 0.25,
      y: selectedItem.y + 0.25,
      hostId: undefined,
    };
    onChange(current => ({ ...current, items: [...current.items, copy] }));
    onSelect({ kind: 'item', id: copy.id });
    onNotify?.(`Дубликат: ${copy.label}`);
  }

  // Габариты выделенного объекта в мировых координатах — панель встаёт рядом,
  // а не поверх объекта.
  let menuBounds: { x: number; y: number; w: number; h: number } | null = null;
  if (selected && tool === 'select' && !interacting) {
    const pointBounds = (point: Pt) => ({ x: point.x - 0.15, y: point.y - 0.15, w: 0.3, h: 0.3 });
    if (selectedOpening) {
      const wall = floor.walls.find(candidate => candidate.id === selectedOpening.wallId);
      if (wall) {
        const [start, end] = openingEndpoints(wall, selectedOpening);
        const swing = openingSwing(wall, selectedOpening);
        menuBounds = polyBounds([start, end, swing.hinge, swing.jamb, swing.leaf]);
      }
    } else if (selectedWall) {
      menuBounds = polyBounds(wallPolygon(selectedWall));
    } else if (selectedItem) {
      menuBounds = polyBounds(rectPolygon(selectedItem));
    } else if (selectedNode) menuBounds = pointBounds(selectedNode);
    else if (selectedWaterNode) menuBounds = pointBounds(selectedWaterNode);
    else if (selectedVentNode) menuBounds = pointBounds(selectedVentNode);
    else if (selectedShaft) menuBounds = pointBounds(selectedShaft);
    else if (selectedTrunk && selectedTrunk.waypoints.length) {
      menuBounds = polyBounds(selectedTrunk.waypoints);
    }
  }
  // Размер SVG-контейнера синхронизируется через ResizeObserver — ref не читаем при рендере.
  const [svgRect, setSvgRect] = useState<{ width: number; height: number } | null>(null);
  const measureSvg = useCallback(() => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (rect) setSvgRect({ width: rect.width, height: rect.height });
  }, []);
  useLayoutEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    measureSvg();
    const observer = new ResizeObserver(measureSvg);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measureSvg]);
  const menuPosition = (() => {
    if (!menuBounds || !svgRect) return null;
    const POPUP_W = popupSize.w;
    const POPUP_H = popupSize.h;
    const GAP = 12;
    const MARGIN = 8;
    const sx = ((menuBounds.x - view.x) / view.w) * svgRect.width;
    const sy = ((menuBounds.y - view.y) / view.h) * svgRect.height;
    const sw = (menuBounds.w / view.w) * svgRect.width;
    const sh = (menuBounds.h / view.h) * svgRect.height;
    const centerY = sy + sh / 2 - POPUP_H / 2;
    const centerX = sx + sw / 2 - POPUP_W / 2;
    // Четыре стороны без зажима: такая панель НИКОГДА не перекрывает объект
    // (она целиком за пределами его габаритов). Из них выбираем сторону с
    // наименьшим выходом за пределы холста — объект и его ручки всегда доступны.
    const candidates = [
      { left: sx + sw + GAP, top: centerY },
      { left: sx - GAP - POPUP_W, top: centerY },
      { left: centerX, top: sy + sh + GAP },
      { left: centerX, top: sy - GAP - POPUP_H },
    ];
    const overflow = (pos: { left: number; top: number }) =>
      Math.max(0, MARGIN - pos.left)
      + Math.max(0, pos.left + POPUP_W - (svgRect.width - MARGIN))
      + Math.max(0, MARGIN - pos.top)
      + Math.max(0, pos.top + POPUP_H - (svgRect.height - MARGIN));
    let best = candidates[0];
    let bestScore = overflow(best);
    for (const candidate of candidates.slice(1)) {
      const value = overflow(candidate);
      if (value < bestScore) {
        best = candidate;
        bestScore = value;
      }
    }
    return best;
  })();
  const wallDrawingMetrics = drawingPreview ? {
    dx: drawingPreview.end.x - drawingPreview.start.x,
    dy: drawingPreview.end.y - drawingPreview.start.y,
    length: Math.hypot(drawingPreview.end.x - drawingPreview.start.x, drawingPreview.end.y - drawingPreview.start.y),
    angle: (Math.atan2(drawingPreview.end.y - drawingPreview.start.y, drawingPreview.end.x - drawingPreview.start.x) * 180 / Math.PI + 360) % 360,
  } : null;

  return (
    <div className="plan-editor">
      <div className="plan-toolbar">
        <div><strong>ПЛАН ЭТАЖА</strong><span>{floor.name} · размеры в метрах</span></div>
        <div className="plan-actions">
          <button type="button" aria-pressed={annotationsOn} title="Выноски с названиями и габаритами мебели, как в дизайн-проекте" onClick={() => setAnnotationsOn(current => !current)}>Выноски</button>
          <button type="button" aria-pressed={gapDimsOn} title="Размеры проходов между мебелью в сантиметрах" onClick={() => setGapDimsOn(current => !current)}>Размеры</button>
          <button type="button" aria-label="Уменьшить масштаб" onClick={() => setCamera(value => ({ ...value, zoom: Math.max(0.35, value.zoom / 1.2) }))}>−</button>
          <span>{Math.round(camera.zoom * 100)}%</span>
          <button type="button" aria-label="Увеличить масштаб" onClick={() => setCamera(value => ({ ...value, zoom: Math.min(5, value.zoom * 1.2) }))}>+</button>
          <button type="button" onClick={() => setCamera({ x: null, y: null, zoom: 1 })}>Вписать</button>
        </div>
      </div>

      <div className="plan-canvas-wrap" data-tour="plan">
      {wallDrawingMetrics && (
        <div className="wall-measure-readout" role="status" aria-live="polite">
          Новая стена · длина {wallDrawingMetrics.length.toFixed(2)} м ·
          {' '}ΔX {formatSignedMetres(wallDrawingMetrics.dx)} · ΔY {formatSignedMetres(wallDrawingMetrics.dy)} ·
          {' '}угол {wallDrawingMetrics.angle.toFixed(0)}° · толщина 0.12 м
        </div>
      )}
      {!wallDrawingMetrics && wallMovementPreview && (
        <div className="wall-measure-readout" role="status" aria-live="polite">
          {wallMovementPreview.committed ? 'Стена перемещена' : 'Перемещение стены'} ·
          {' '}ΔX {formatSignedMetres(wallMovementPreview.dx)} · ΔY {formatSignedMetres(wallMovementPreview.dy)} ·
          {' '}смещение {Math.hypot(wallMovementPreview.dx, wallMovementPreview.dy).toFixed(2)} м ·
          {' '}длина {wallMovementPreview.length.toFixed(2)} м
        </div>
      )}
      <svg
        ref={svgRef}
        className={`plan-canvas ${tool === 'wall' ? 'drawing-wall' : ''}${tool === 'place' ? ' placing-object' : ''}`}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerUp}
        onPointerCancel={event => {
          pointersRef.current.delete(event.pointerId);
          if (pointersRef.current.size < 2) pinchRef.current = null;
          gestureRef.current = null;
          setInteracting(false);
          setWallMovementPreview(null);
          setDrawingPreview(null);
          setRoomPreview(null);
          setContourPreview(null);
          setArcPreview(null);
          setPolyPreview(null);
          setMeasurePreview(null);
          setDrawingPointer(null);
        }}
        onBlur={() => { spaceRef.current = false; }}
        onPointerLeave={() => setPlacePointer(null)}
        onDoubleClick={event => {
          if (tool === 'room') {
            finishRoom();
            event.preventDefault();
            return;
          }
          if (tool === 'contour') {
            finishContour();
            event.preventDefault();
            return;
          }
          if (tool === 'poly') {
            finishPoly();
            event.preventDefault();
            return;
          }
          if (tool !== 'select') return;
          const target = event.target as Element;
          if (target.closest('[data-resize-corner]')) return;
          const group = target.closest<SVGElement>('[data-kind="item"]');
          const item = group ? floor.items.find(candidate => candidate.id === group.dataset.id) : undefined;
          if (item) {
            onEditObject(item);
            return;
          }
          const svg = svgRef.current;
          if (!svg) return;
          const point = getWorldPoint(svg, event.clientX, event.clientY);
          const wallGroup = target.closest<SVGElement>('[data-kind="wall"]');
          if (wallGroup) {
            const wall = floor.walls.find(candidate => candidate.id === wallGroup.dataset.id);
            if (!wall) return;
            const length = wallFrame(wall).length;
            const t = projectPointToWall(point, wall).offset;
            const width = Math.min(0.8, length);
            const opening = {
              id: `door-${crypto.randomUUID()}`,
              wallId: wall.id,
              type: 'door' as const,
              offset: Math.max(width / 2, Math.min(length - width / 2, t)),
              width,
              height: 2.05,
              sill: 0,
              side: 1,
              hinge: 'a' as const,
              label: 'Дверь',
            };
            onChange(current => ({ ...current, openings: [...current.openings, opening] }));
            onSelect({ kind: 'opening', id: opening.id });
            onNotify?.('Дверь добавлена · сторона и петли — в панели объекта');
            return;
          }
          const room = rooms.find(candidate =>
            point.x >= candidate.bbox.x && point.x <= candidate.bbox.x + candidate.bbox.w
            && point.y >= candidate.bbox.y && point.y <= candidate.bbox.y + candidate.bbox.h);
          if (room) onSelect({ kind: 'room', id: room.key });
        }}
        onContextMenu={event => event.preventDefault()}
        onKeyDown={event => {
          if (event.code === 'Space') { spaceRef.current = true; event.preventDefault(); }
          if (tool === 'arc' && event.key === 'Escape') {
            setArcPreview(null);
            setDrawingPointer(null);
            event.preventDefault();
            return;
          }
          if (tool === 'place' && (event.key === 'Escape' || event.key === 'Esc')) {
            onCancelPlacement();
            return;
          }
          if (tool === 'room' && (event.key === 'Enter' || event.key === 'Escape')) {
            if (event.key === 'Enter') finishRoom();
            else {
              setRoomPreview(null);
              setDrawingPointer(null);
            }
            event.preventDefault();
            return;
          }
          if (tool === 'contour' && (event.key === 'Enter' || event.key === 'Escape')) {
            if (event.key === 'Enter') finishContour();
            else {
              setContourPreview(null);
              setDrawingPointer(null);
            }
            event.preventDefault();
            return;
          }
          if (tool === 'poly' && (event.key === 'Enter' || event.key === 'Escape')) {
            if (event.key === 'Enter') finishPoly();
            else {
              setPolyPreview(null);
              setDrawingPointer(null);
            }
            event.preventDefault();
            return;
          }
          if (event.key === 'Escape' && tool === 'select' && selected) {
            onSelect(null);
            return;
          }
          if (tool === 'place' && event.code === 'KeyQ') {
            if (placement) setPlacementRotationState(current => ({
              entryId: placement.id,
              degrees: (current.entryId === placement.id ? current.degrees : 0) - 15,
            }));
            event.preventDefault();
          }
          if (tool === 'place' && event.code === 'KeyE') {
            if (placement) setPlacementRotationState(current => ({
              entryId: placement.id,
              degrees: (current.entryId === placement.id ? current.degrees : 0) + 15,
            }));
            event.preventDefault();
          }
          if (event.key === 'Delete' || event.key === 'Backspace') deleteSelected();
          if (event.code === 'KeyQ' && selectedItem) {
            onChange(current => ({ ...current, items: current.items.map(item => item.id === selectedItem.id ? { ...item, rot: item.rot - 15 } : item) }));
          }
          if (event.code === 'KeyE' && selectedItem) {
            onChange(current => ({ ...current, items: current.items.map(item => item.id === selectedItem.id ? { ...item, rot: item.rot + 15 } : item) }));
          }
        }}
        onKeyUp={event => { if (event.code === 'Space') spaceRef.current = false; }}
        tabIndex={0}
        aria-label="Редактор плана этажа"
      >
        <defs>
          <pattern id="grid-small" width="0.1" height="0.1" patternUnits="userSpaceOnUse">
            <path d="M .1 0 H 0 V .1" fill="none" stroke={colors.grid} strokeWidth="0.006" />
          </pattern>
          <pattern id="grid-large" width="1" height="1" patternUnits="userSpaceOnUse">
            <path d="M 1 0 H 0 V 1" fill="none" stroke={colors.gridMajor} strokeWidth="0.012" />
          </pattern>
          <radialGradient id="plan-heat-gradient">
            <stop offset="0" stopColor="#ff3d8a" stopOpacity="0.5" />
            <stop offset="1" stopColor="#ff3d8a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect data-kind="plan-grid" x={view.x - view.w} y={view.y - view.h} width={view.w * 3} height={view.h * 3} fill="#0b121e" />
        <rect data-kind="plan-grid" x={view.x - view.w} y={view.y - view.h} width={view.w * 3} height={view.h * 3} fill="url(#grid-small)" />
        <rect data-kind="plan-grid" x={view.x - view.w} y={view.y - view.h} width={view.w * 3} height={view.h * 3} fill="url(#grid-large)" />

        {rooms.map(room => (
          <g
            key={room.id}
            data-kind="room"
            data-id={room.id}
            role="button"
            aria-label={`${room.name}, ${room.area.toFixed(1)} м²`}
          >
            <rect x={room.bbox.x} y={room.bbox.y} width={room.bbox.w} height={room.bbox.h} fill={colors.room} />
            <text x={room.centroid.x} y={room.centroid.y - 0.04} className="plan-room-name" textAnchor="middle">{room.name}</text>
            <text x={room.centroid.x} y={room.centroid.y + 0.12} className="plan-room-area" textAnchor="middle">{room.bbox.w.toFixed(2)} × {room.bbox.h.toFixed(2)} м</text>
            <text x={room.centroid.x} y={room.centroid.y + 0.24} className="plan-room-area" textAnchor="middle">{room.area.toFixed(1)} м²</text>
          </g>
        ))}

        {showHeatmap && (() => {
          const heatmap = calculateRoomHeatmap(floor);
          return Object.entries(heatmap).map(([roomId, data]) => {
            const room = rooms.find(r => r.id === roomId);
            if (!room) return null;
            return (
              <rect
                key={`heat-${roomId}`}
                x={room.bbox.x}
                y={room.bbox.y}
                width={room.bbox.w}
                height={room.bbox.h}
                fill="url(#plan-heat-gradient)"
                opacity={data.opacity}
                pointerEvents="none"
              />
            );
          });
        })()}

        {(legendVisibility.walls ? wallRenderings : []).map(({ wall, polygon }) => (
          <g key={`wall-fill-${wall.id}`} data-kind="wall" data-id={wall.id} style={{ cursor: 'grab' }}>
            <polygon
              points={polygonPoints(polygon)}
              fill={wallColor(wall)}
              stroke="none"
            />
          </g>
        ))}
        {(legendVisibility.walls ? wallRenderings : []).map(({ wall, outlinePath }) => {
          const isSelected = selected?.kind === 'wall' && selected.id === wall.id;
          return (
            <g key={`wall-outline-${wall.id}`} data-kind="wall" data-id={wall.id} style={{ cursor: 'grab' }}>
              <path
                d={outlinePath}
                fill="none"
                stroke={wall.loadBearing ? '#e5c27e' : wall.demolishable ? '#7b91ad' : 'none'}
                strokeWidth="0.018"
                strokeDasharray={wall.demolishable ? '.1 .06' : undefined}
                className={isSelected ? 'selected-wall' : ''}
              />
            </g>
          );
        })}
        {selectedWall && !selectedWall.arcMid && tool === 'select' && (() => {
          const frame = wallFrame(selectedWall);
          const mid = wallPointAt(selectedWall, frame.length / 2);
          return (
            <g data-kind="wall" data-id={selectedWall.id}>
              <text className="plan-dimension" x={mid.x} y={mid.y - 0.14} textAnchor="middle" pointerEvents="none">
                {frame.length.toFixed(2)} м · тяните конец, чтобы изменить длину
              </text>
              {(['a', 'b'] as const).map(end => {
                const point = end === 'a' ? selectedWall.a : selectedWall.b;
                return (
                  <circle
                    key={end}
                    data-wall-end={end}
                    cx={point.x}
                    cy={point.y}
                    r="0.07"
                    fill="#101825"
                    stroke={colors.itemSelected}
                    strokeWidth="0.03"
                    style={{ cursor: 'crosshair' }}
                  />
                );
              })}
            </g>
          );
        })()}
        {drawingPreview && (() => {
          const dx = drawingPreview.end.x - drawingPreview.start.x;
          const dy = drawingPreview.end.y - drawingPreview.start.y;
          const length = Math.hypot(dx, dy);
          const angle = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
          return (
            <g pointerEvents="none">
              <line x1={drawingPreview.start.x} y1={drawingPreview.start.y} x2={drawingPreview.end.x} y2={drawingPreview.end.y} stroke={colors.itemSelected} strokeWidth="0.12" strokeOpacity=".52" />
              <line x1={drawingPreview.start.x} y1={drawingPreview.start.y} x2={drawingPreview.end.x} y2={drawingPreview.end.y} stroke={colors.itemSelected} strokeWidth="0.018" strokeDasharray=".1 .06" />
              <circle cx={drawingPreview.start.x} cy={drawingPreview.start.y} r="0.045" fill={colors.itemSelected} />
              <circle cx={drawingPreview.end.x} cy={drawingPreview.end.y} r="0.045" fill={colors.itemSelected} />
              <text className="plan-dimension" x={(drawingPreview.start.x + drawingPreview.end.x) / 2} y={(drawingPreview.start.y + drawingPreview.end.y) / 2 - 0.12} textAnchor="middle">
                {length.toFixed(2)} м · {angle.toFixed(0)}°
              </text>
            </g>
          );
        })()}
        {wallMovementPreview && (
          <g pointerEvents="none">
            <line
              x1={wallMovementPreview.start.x}
              y1={wallMovementPreview.start.y}
              x2={wallMovementPreview.end.x}
              y2={wallMovementPreview.end.y}
              stroke={colors.itemSelected}
              strokeWidth="0.025"
              strokeDasharray=".12 .08"
            />
            <circle cx={wallMovementPreview.start.x} cy={wallMovementPreview.start.y} r="0.055" fill={colors.itemSelected} />
            <circle cx={wallMovementPreview.end.x} cy={wallMovementPreview.end.y} r="0.055" fill={colors.itemSelected} />
          </g>
        )}

        {tool === 'arc' && arcPreview?.length ? (() => {
          const points = drawingPointer ? [...arcPreview, drawingPointer] : arcPreview;
          const chord = points.length === 3 ? Math.hypot(points[2].x - points[0].x, points[2].y - points[0].y) : 0;
          const bend = points.length === 3
            ? (points[1].x - points[0].x) * (points[2].y - points[0].y) - (points[1].y - points[0].y) * (points[2].x - points[0].x)
            : 0;
          const validArc = points.length === 3 && chord >= 0.1 && Math.abs(bend) >= 0.01;
          return (
            <g pointerEvents="none">
              {validArc
                ? <path d={wallPathData({ id: 'preview-arc', a: points[0], arcMid: points[1], b: points[2], thickness: 0.12, kind: 'part', height: 2.7 })} fill="none" stroke={colors.itemSelected} strokeWidth="0.03" strokeDasharray=".1 .06" />
                : <polyline points={polygonPoints(points)} fill="none" stroke={colors.itemSelected} strokeWidth="0.03" strokeDasharray=".1 .06" />}
              {arcPreview.map((point, index) => (
                <g key={index}>
                  <circle cx={point.x} cy={point.y} r="0.055" fill={colors.itemSelected} />
                  <text className="plan-dimension" x={point.x + 0.09} y={point.y - 0.08}>{index === 0 ? 'Начало' : 'Изгиб'}</text>
                </g>
              ))}
              {drawingPointer && <circle cx={drawingPointer.x} cy={drawingPointer.y} r="0.045" fill={colors.itemSelected} />}
            </g>
          );
        })() : null}

        {(legendVisibility.walls ? floor.openings : []).map(opening => {
          const wall = floor.walls.find(candidate => candidate.id === opening.wallId);
          if (!wall) return null;
          const frame = wallFrameAt(wall, opening.offset);
          const center = openingCenter(wall, opening);
          const [start, end] = openingEndpoints(wall, opening);
          const isSelected = selected?.kind === 'opening' && selected.id === opening.id;
          const swing = openingSwing(wall, opening);
          return (
            <g key={opening.id} data-kind="opening" data-id={opening.id} style={{ cursor: 'grab' }}>
              <title>Перетащите проём вдоль стены</title>
              <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={colors.opening} strokeWidth={wall.thickness + 0.035} />
              {opening.type === 'window' && (
                <>
                  <line x1={start.x + frame.nx * 0.045} y1={start.y + frame.ny * 0.045} x2={end.x + frame.nx * 0.045} y2={end.y + frame.ny * 0.045} stroke={colors.glass} strokeWidth="0.022" />
                  <line x1={start.x - frame.nx * 0.045} y1={start.y - frame.ny * 0.045} x2={end.x - frame.nx * 0.045} y2={end.y - frame.ny * 0.045} stroke={colors.glass} strokeWidth="0.022" />
                </>
              )}
              {opening.type === 'glass' && (
                <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={colors.glass} strokeWidth="0.05" strokeOpacity=".65" />
              )}
              {opening.type === 'slide' && (
                <>
                  <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="#b07c46" strokeWidth="0.06" />
                  <line x1={center.x - frame.ux * opening.width * 0.25 + frame.nx * 0.07} y1={center.y - frame.uy * opening.width * 0.25 + frame.ny * 0.07} x2={center.x + frame.ux * opening.width * 0.25 + frame.nx * 0.07} y2={center.y + frame.uy * opening.width * 0.25 + frame.ny * 0.07} stroke="#b07c46" strokeWidth="0.03" />
                </>
              )}
              {opening.type === 'proem' && (
                <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={colors.vent} strokeWidth="0.03" strokeDasharray=".07 .05" />
              )}
              {opening.type === 'door' && (
                <>
                  <line x1={swing.hinge.x} y1={swing.hinge.y} x2={swing.leaf.x} y2={swing.leaf.y} stroke={isSelected ? colors.itemSelected : '#92a3c6'} strokeWidth="0.03" />
                  <path
                    d={`M ${swing.jamb.x} ${swing.jamb.y} A ${opening.width} ${opening.width} 0 0 ${swing.sweep} ${swing.leaf.x} ${swing.leaf.y}`}
                    fill="none"
                    stroke="#5e7096"
                    strokeWidth="0.016"
                    strokeDasharray=".05 .04"
                  />
                </>
              )}
              {isSelected && (
                <polygon
                  points={polygonPoints([
                    { x: start.x + frame.nx * (wall.thickness / 2 + 0.012), y: start.y + frame.ny * (wall.thickness / 2 + 0.012) },
                    { x: end.x + frame.nx * (wall.thickness / 2 + 0.012), y: end.y + frame.ny * (wall.thickness / 2 + 0.012) },
                    { x: end.x - frame.nx * (wall.thickness / 2 + 0.012), y: end.y - frame.ny * (wall.thickness / 2 + 0.012) },
                    { x: start.x - frame.nx * (wall.thickness / 2 + 0.012), y: start.y - frame.ny * (wall.thickness / 2 + 0.012) },
                  ])}
                  fill="none"
                  stroke={colors.itemSelected}
                  strokeWidth="0.035"
                />
              )}
              <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="transparent" strokeWidth="0.14" />
            </g>
          );
        })}

        {/* Рендеринг трасс: магистрали — пучки как в v43, параллельные разводятся */}
        {routePaths.filter(route => legendVisibility[route.legendLayer]).map((route, index) => {
          if (route.points.length < 2) return null;
          const offset = route.kind === 'trunk' ? trunkOffsets.get(route.key) : undefined;
          const displayPoints = offset
            ? route.points.map(point => ({ ...point, x: point.x + offset.x, y: point.y + offset.y }))
            : route.points;
          const pathData = routePathData(displayPoints, routeFillet);
          const trunk = route.kind === 'trunk' ? floor.trunks.find(candidate => candidate.id === route.id) : null;
          const trunkSelected = trunk != null && selectedTrunk?.id === trunk.id;
          const memberCount = trunk?.members.length ?? 0;
          const bandWidth = 0.1 + Math.min(0.16, memberCount * 0.022);
          const midIndex = Math.floor((displayPoints.length - 1) / 2);
          const mid = {
            x: (displayPoints[midIndex].x + displayPoints[midIndex + 1].x) / 2,
            y: (displayPoints[midIndex].y + displayPoints[midIndex + 1].y) / 2,
          };
          return (
            <g key={route.key} data-system={route.system}>
              {trunk ? (
                <>
                  <path
                    data-route-key={route.key}
                    d={pathData}
                    fill="none"
                    stroke={route.color}
                    strokeWidth={bandWidth}
                    strokeOpacity={trunkSelected ? 0.42 : 0.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d={pathData}
                    fill="none"
                    stroke={route.color}
                    strokeWidth="0.016"
                    strokeOpacity={trunkSelected ? 0.95 : 0.5}
                    strokeDasharray="0.18 0.12"
                    pointerEvents="none"
                  />
                  <text
                    x={mid.x}
                    y={mid.y - bandWidth / 2 - 0.05}
                    textAnchor="middle"
                    fill={route.color}
                    fontSize="0.085"
                    fontFamily="monospace"
                    fontWeight="700"
                    paintOrder="stroke"
                    stroke="#0b121e"
                    strokeWidth="0.035"
                    pointerEvents="none"
                  >{memberCount} каб.</text>
                </>
              ) : (
                <path
                  data-route-key={route.key}
                  d={pathData}
                  fill="none"
                  stroke={route.color}
                  strokeWidth={tool === 'route' || tool === 'trunk' ? '0.075' : '0.035'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {flowEnabled && flowSpeed > 0 && route.kind !== 'drain' && route.kind !== 'trunk' && (
                <path
                  className="plan-flow"
                  d={pathData}
                  fill="none"
                  stroke={route.color}
                  strokeWidth="0.02"
                  strokeOpacity="0.95"
                  strokeLinecap="round"
                  strokeDasharray="0.09 0.34"
                  pointerEvents="none"
                  style={{
                    animationDuration: `${1 / flowSpeed}s`,
                    animationDelay: `${(-index * 0.05) / (0.43 * flowSpeed)}s`,
                  }}
                />
              )}
              {route.tap && (
                <circle
                  cx={route.tap.x}
                  cy={route.tap.y}
                  r="0.055"
                  fill="#0b121e"
                  stroke={route.color}
                  strokeWidth="0.025"
                  pointerEvents="none"
                />
              )}
              {tool === 'route' && route.points.slice(1, -1).map((point, index) => (
                <circle
                  key={`${route.key}-point-${index + 1}`}
                  data-route-key={route.key}
                  data-route-index={index + 1}
                  cx={point.x}
                  cy={point.y}
                  r="0.075"
                  fill="#101825"
                  stroke={route.color}
                  strokeWidth="0.03"
                />
              ))}
            </g>
          );
        })}

        {(legendVisibility.items ? floor.items : []).map((item: Item) => {
          const isSelected = selected?.kind === 'item' && selected.id === item.id;
          const cabinet = item.kind === 'module' ? normalizeCabinetModule(item.module) : null;
          const fill = cabinet
            ? cabinet.top && cabinet.tm !== 'none' ? cabinetCounterColors[cabinet.tm] ?? cabinet.bc : cabinet.bc
            : item.color ?? itemColor(item.kind);
          const chamfer = cabinet ? Math.max(0, Math.min(0.6, cabinet.sk)) : 0;
          const cabinetPoints = chamfer > 0
            ? `0,0 ${item.w},0 ${item.w},${item.h * (1 - chamfer)} ${item.w * (1 - chamfer)},${item.h} 0,${item.h}`
            : '';
          return (
            <g key={item.id} transform={`translate(${item.x} ${item.y})`} data-kind="item" data-id={item.id}>
              <title>{item.label}</title>
              <g transform={`rotate(${item.rot} ${item.w / 2} ${item.h / 2})`}>
                {cabinet && chamfer > 0
                    ? <polygon points={cabinetPoints} fill={fill} fillOpacity=".82" stroke={isSelected ? colors.itemSelected : '#d7c09d'} strokeWidth={isSelected ? '0.035' : '0.014'} />
                    : itemSymbol(item, fill, isSelected ? colors.itemSelected : shade(fill, 0.62))}
                {isSelected && item.w > 0.7 && item.h > 0.35 && <text x={item.w / 2} y={item.h / 2} transform={`rotate(${-item.rot} ${item.w / 2} ${item.h / 2})`} className="plan-item-label" textAnchor="middle" dominantBaseline="middle">{item.label}</text>}
                {legendVisibility.conflicts && clashIds.has(item.id) && (
                  <rect x="-0.02" y="-0.02" width={item.w + 0.04} height={item.h + 0.04} fill="#ff3d8a" fillOpacity=".16" stroke="#ff3d8a" strokeWidth="0.03" pointerEvents="none" />
                )}
                {isSelected && tool === 'select' && !item.locked && ([0, 1, 2, 3, 4, 5, 6, 7] as const).map(corner => {
                  const hx = corner === 1 || corner === 2 || corner === 5 ? item.w
                    : corner === 4 || corner === 6 ? item.w / 2 : 0;
                  const hy = corner === 2 || corner === 3 || corner === 6 ? item.h
                    : corner === 5 || corner === 7 ? item.h / 2 : 0;
                  const isEdge = corner >= 4;
                  return (
                    <rect
                      key={corner}
                      data-resize-corner={corner}
                      x={hx - 0.05}
                      y={hy - 0.05}
                      width="0.1"
                      height="0.1"
                      rx={isEdge ? 0.05 : 0}
                      fill="#101825"
                      stroke={colors.itemSelected}
                      strokeWidth="0.025"
                    />
                  );
                })}
                {isSelected && tool === 'select' && !item.locked && item.poly && item.poly.map((vertex, index) => (
                  <circle
                    key={`poly-${index}`}
                    data-poly-vertex={index}
                    cx={vertex.x}
                    cy={vertex.y}
                    r="0.06"
                    fill="#101825"
                    stroke={colors.itemSelected}
                    strokeWidth="0.025"
                    style={{ cursor: 'crosshair' }}
                  />
                ))}
              </g>
            </g>
          );
        })}

        {(legendVisibility.lighting ? floor.nodes.filter(node => node.controls?.length) : []).map(switchNode => (
          <g key={`ctrl-${switchNode.id}`} data-system="lighting" pointerEvents="none">
            {(switchNode.controls ?? []).map(lightId => {
              const light = floor.nodes.find(candidate => candidate.id === lightId);
              if (!light) return null;
              return (
                <line
                  key={lightId}
                  x1={switchNode.x}
                  y1={switchNode.y}
                  x2={light.x}
                  y2={light.y}
                  stroke="#ff5d7a"
                  strokeWidth="0.02"
                  strokeDasharray=".12 .08"
                />
              );
            })}
          </g>
        ))}
        {floor.nodes.filter(node => legendVisibility[electricalLegendLayer(node.kind)]).map(node => {
          const isSelected = selected?.kind === 'node' && selected.id === node.id;
          const color = markerColor(node);
          const feed = node.feedId ? floor.nodes.find(candidate => candidate.id === node.feedId) : undefined;
          return (
            <g
              key={node.id}
              data-kind="node"
              data-id={node.id}
              data-system={electricalLegendLayer(node.kind)}
            >
              {nodeSymbol(node, color)}
              {node.count > 1 && (
                <>
                  <circle cx={node.x + 0.105} cy={node.y - 0.105} r="0.062" fill={color} />
                  <text x={node.x + 0.105} y={node.y - 0.077} fontSize="0.082" textAnchor="middle" fill="#0b121e" fontFamily="monospace" fontWeight="700" pointerEvents="none">{node.count}</text>
                </>
              )}
              {feed?.kind === 'panel' && node.kind !== 'jbox' && <circle cx={node.x - 0.105} cy={node.y - 0.105} r="0.045" fill={colors.route} />}
              {isSelected && <circle cx={node.x} cy={node.y} r="0.185" fill="none" stroke={colors.itemSelected} strokeWidth="0.03" strokeDasharray=".08 .06" pointerEvents="none" />}
              <circle cx={node.x} cy={node.y} r="0.14" fill="transparent" />
            </g>
          );
        })}
        {(legendVisibility.conflicts ? floor.nodes : [])
          .filter(node => node.kind !== 'panel' && (!node.feedId || !floor.nodes.some(candidate => candidate.id === node.feedId)))
          .map(node => (
            <g key={`orphan-${node.id}`} pointerEvents="none">
              <circle cx={node.x} cy={node.y} r="0.2" fill="none" stroke="#ff3d8a" strokeWidth="0.035" strokeDasharray=".07 .05" />
              <text x={node.x} y={node.y - 0.26} fontSize="0.085" textAnchor="middle" fill="#ff3d8a" fontWeight="800" paintOrder="stroke" stroke="#0b121e" strokeWidth="0.035">нет питания</text>
            </g>
          ))}

        {floor.waterNodes.filter((node: WaterNode) => legendVisibility[node.type === 'drain' ? 'drain' : 'water']).map((node: WaterNode) => {
          const isSelected = selected?.kind === 'water' && selected.id === node.id;
          return (
            <g key={node.id} data-kind="water" data-id={node.id} data-system={node.type === 'drain' ? 'drain' : 'water'}>
              {waterSymbol(node)}
              {isSelected && <circle cx={node.x} cy={node.y} r="0.18" fill="none" stroke={colors.itemSelected} strokeWidth="0.03" strokeDasharray=".08 .06" pointerEvents="none" />}
              <circle cx={node.x} cy={node.y} r="0.14" fill="transparent" />
            </g>
          );
        })}
        {(legendVisibility.ventilation ? floor.ventNodes : []).map((node: VentNode) => {
          const isSelected = selected?.kind === 'vent' && selected.id === node.id;
          return (
            <g key={node.id} data-kind="vent" data-id={node.id} data-system="vent">
              {ventSymbol(node)}
              {isSelected && <circle cx={node.x} cy={node.y} r="0.19" fill="none" stroke={colors.itemSelected} strokeWidth="0.03" strokeDasharray=".08 .06" pointerEvents="none" />}
              <circle cx={node.x} cy={node.y} r="0.14" fill="transparent" />
            </g>
          );
        })}
        {(legendVisibility.ventilation ? floor.shafts : []).map((shaft: Shaft) => {
          const isSelected = selected?.kind === 'shaft' && selected.id === shaft.id;
          return (
            <g key={shaft.id} data-kind="shaft" data-id={shaft.id} data-system="vent">
              <rect x={shaft.x - 0.11} y={shaft.y - 0.11} width="0.22" height="0.22" rx="0.02" fill={colors.shaft} fillOpacity=".25" stroke={isSelected ? colors.itemSelected : colors.shaft} strokeWidth="0.03" />
              {[0, 1, 2].map(index => (
                <line key={index} x1={shaft.x - 0.07} y1={shaft.y - 0.05 + index * 0.05} x2={shaft.x + 0.07} y2={shaft.y - 0.05 + index * 0.05} stroke={colors.shaft} strokeWidth="0.018" />
              ))}
            </g>
          );
        })}

        {annotationsOn && legendVisibility.items && floor.items.filter(item => item.w * item.h > 0.25 && !item.hostId).map(item => {
          const cx = item.x + item.w / 2;
          const cy = item.y + item.h / 2;
          const lx = cx + 0.45;
          const ly = cy - 0.45;
          return (
            <g key={`ann-${item.id}`} data-kind="item-annotation" pointerEvents="none">
              <path d={`M ${cx} ${cy} L ${lx} ${ly} h 0.25`} fill="none" stroke="#8290a5" strokeWidth="0.012" />
              <circle cx={cx} cy={cy} r="0.02" fill="#8290a5" />
              <text x={lx + 0.28} y={ly + 0.03} fontSize="0.085" fill="#9aa8bb">{item.label}</text>
              <text x={lx + 0.28} y={ly + 0.13} fontSize="0.07" fill="#5e7096">{Math.round(item.w * 100)}×{Math.round(item.h * 100)}</text>
            </g>
          );
        })}
        {gapDimsOn && legendVisibility.items && (() => {
          const solid = floor.items.filter(item => item.kind !== 'rug' && item.z1 > 0.05);
          const marks: Array<{ x1: number; y1: number; x2: number; y2: number; label: string }> = [];
          for (let i = 0; i < solid.length; i++) {
            for (let j = i + 1; j < solid.length; j++) {
              const a = solid[i];
              const b = solid[j];
              const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), 0);
              const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h), 0);
              const gap = Math.hypot(dx, dy);
              if (gap <= 0.02 || gap >= 1.5) continue;
              if (dx >= dy) {
                const left = a.x < b.x ? a : b;
                const right = a.x < b.x ? b : a;
                const y = Math.max(left.y, right.y) + Math.min(left.h, right.h) / 2;
                marks.push({ x1: left.x + left.w, y1: y, x2: right.x, y2: y, label: `${Math.round(gap * 100)}` });
              } else {
                const top = a.y < b.y ? a : b;
                const bottom = a.y < b.y ? b : a;
                const x = Math.max(top.x, bottom.x) + Math.min(top.w, bottom.w) / 2;
                marks.push({ x1: x, y1: top.y + top.h, x2: x, y2: bottom.y, label: `${Math.round(gap * 100)}` });
              }
            }
          }
          return (
            <g pointerEvents="none">
              {marks.map((mark, index) => (
                <g key={index}>
                  <line x1={mark.x1} y1={mark.y1} x2={mark.x2} y2={mark.y2} stroke="#57e6bf" strokeWidth="0.015" />
                  <line x1={mark.x1} y1={mark.y1 - 0.04} x2={mark.x1} y2={mark.y1 + 0.04} stroke="#57e6bf" strokeWidth="0.015" />
                  <line x1={mark.x2} y1={mark.y2 - 0.04} x2={mark.x2} y2={mark.y2 + 0.04} stroke="#57e6bf" strokeWidth="0.015" />
                  <text x={(mark.x1 + mark.x2) / 2} y={(mark.y1 + mark.y2) / 2 - 0.04} fontSize="0.075" textAnchor="middle" fill="#57e6bf">{mark.label}</text>
                </g>
              ))}
            </g>
          );
        })()}
        {placementGhost && placementGhost.kind === 'item' && (
          <g transform={`translate(${placementGhost.x} ${placementGhost.y})`} opacity="0.78" pointerEvents="none">
            <g transform={`rotate(${placementGhost.rot} ${placementGhost.w / 2} ${placementGhost.h / 2})`}>
              {placementGhost.poly
                ? <polygon points={polygonPoints(placementGhost.poly)} fill={itemColor(placementGhost.itemKind)} fillOpacity=".5" />
                : <rect width={placementGhost.w} height={placementGhost.h} rx="0.035" fill={itemColor(placementGhost.itemKind)} fillOpacity=".5" />}
              <rect x="-0.02" y="-0.02" width={placementGhost.w + 0.04} height={placementGhost.h + 0.04} fill="none" stroke={placementGhost.ok && !placementGhost.clash ? colors.vent : '#ff3d8a'} strokeWidth="0.035" strokeDasharray=".1 .07" />
            </g>
          </g>
        )}
        {placementGhost && placementGhost.kind === 'point' && (
          <circle cx={placementGhost.x} cy={placementGhost.y} r="0.09" fill="none" stroke={colors.itemSelected} strokeWidth="0.03" strokeDasharray=".08 .06" pointerEvents="none" />
        )}
        {placementGhost && placementGhost.kind === 'opening' && (() => {
          const wall = floor.walls.find(candidate => candidate.id === placementGhost.wallId);
          if (!wall) {
            return <circle cx={placePointer?.x ?? 0} cy={placePointer?.y ?? 0} r="0.09" fill="none" stroke="#ff3d8a" strokeWidth="0.03" strokeDasharray=".08 .06" pointerEvents="none" />;
          }
          const ghost: Opening = { id: 'ghost', wallId: wall.id, type: placementGhost.openingType, offset: placementGhost.offset, width: placementGhost.width, height: 2.05, sill: 0 };
          const [start, end] = openingEndpoints(wall, ghost);
          return (
            <g pointerEvents="none" opacity="0.85">
              <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={colors.itemSelected} strokeWidth={wall.thickness + 0.03} strokeOpacity="0.45" />
              <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={colors.itemSelected} strokeWidth="0.03" strokeDasharray=".1 .07" />
              <text className="plan-dimension" x={(start.x + end.x) / 2} y={(start.y + end.y) / 2 - 0.16} textAnchor="middle">{Math.round(placementGhost.width * 100)} см</text>
            </g>
          );
        })()}

        {roomPreview && roomPreview.length > 0 && (
          <g pointerEvents="none">
            <polyline
              points={polygonPoints(drawingPointer ? [...roomPreview, drawingPointer] : roomPreview)}
              fill="none"
              stroke={colors.itemSelected}
              strokeWidth="0.04"
              strokeDasharray=".08 .06"
            />
            {drawingPointer && roomPreview.length >= 2 && <line x1={drawingPointer.x} y1={drawingPointer.y} x2={roomPreview[0].x} y2={roomPreview[0].y} stroke={colors.itemSelected} strokeWidth="0.018" strokeDasharray=".06 .06" opacity=".55" />}
            {roomPreview.map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r="0.06" fill={colors.itemSelected} />
            ))}
            {(() => {
              const points = drawingPointer ? [...roomPreview, drawingPointer] : roomPreview;
              if (points.length < 3) return null;
              const minX = Math.min(...points.map(point => point.x));
              const maxX = Math.max(...points.map(point => point.x));
              const minY = Math.min(...points.map(point => point.y));
              const maxY = Math.max(...points.map(point => point.y));
              const centerX = (minX + maxX) / 2;
              const centerY = (minY + maxY) / 2;
              return (
                <>
                  <text className="plan-room-name" x={centerX} y={centerY}>{(maxX - minX).toFixed(2)} × {(maxY - minY).toFixed(2)} м</text>
                  <text className="plan-room-area" x={centerX} y={centerY + 0.15} textAnchor="middle">≈ {polygonArea(points).toFixed(2)} м²</text>
                </>
              );
            })()}
          </g>
        )}

        {contourPreview && contourPreview.length > 0 && (
          <g pointerEvents="none">
            <polyline
              points={polygonPoints(drawingPointer ? [...contourPreview, drawingPointer] : contourPreview)}
              fill="none"
              stroke="#ffca64"
              strokeWidth="0.04"
              strokeDasharray=".08 .06"
            />
            {contourPreview.map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r="0.06" fill="#ffca64" />
            ))}
            {contourPreview.length > 0 && drawingPointer && (() => {
              const start = contourPreview[contourPreview.length - 1];
              const length = Math.hypot(drawingPointer.x - start.x, drawingPointer.y - start.y);
              return <text className="plan-dimension" x={(start.x + drawingPointer.x) / 2} y={(start.y + drawingPointer.y) / 2 - 0.1} textAnchor="middle">{length.toFixed(2)} м</text>;
            })()}
          </g>
        )}

        {polyPreview && polyPreview.length > 0 && (
          <g pointerEvents="none">
            <polygon
              points={polygonPoints(polyPreview)}
              fill="#9b6bff"
              fillOpacity=".18"
              stroke="#9b6bff"
              strokeWidth="0.04"
              strokeDasharray=".08 .06"
            />
            {polyPreview.map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r="0.06" fill="#9b6bff" />
            ))}
            {drawingPointer && polyPreview.length > 0 && <line x1={polyPreview[polyPreview.length - 1].x} y1={polyPreview[polyPreview.length - 1].y} x2={drawingPointer.x} y2={drawingPointer.y} stroke="#9b6bff" strokeWidth="0.025" strokeDasharray=".08 .06" />}
          </g>
        )}

        {measurePreview && (
          <g>
            <line
              x1={measurePreview.start.x}
              y1={measurePreview.start.y}
              x2={measurePreview.end.x}
              y2={measurePreview.end.y}
              stroke="#ffc53d"
              strokeWidth="0.05"
              strokeDasharray=".1 .08"
            />
            <text
              x={(measurePreview.start.x + measurePreview.end.x) / 2}
              y={(measurePreview.start.y + measurePreview.end.y) / 2 - 0.1}
              fill="#ffc53d"
              fontSize="0.15"
              textAnchor="middle"
            >
              {Math.hypot(measurePreview.end.x - measurePreview.start.x, measurePreview.end.y - measurePreview.start.y).toFixed(2)} м
            </text>
          </g>
        )}
      </svg>
        {menuPosition && selected && (
          <ObjectPopup
            floor={floor}
            circuits={circuits}
            selected={selected}
            style={menuPosition}
            onChange={onChange}
            onDelete={deleteSelected}
            onDuplicate={duplicateSelectedItem}
            onRotate={rotateSelectedItem}
            onSaveLibrary={onSaveToLibrary}
            onEditObject={onEditObject}
            onCutList={onCutList}
          />
        )}
        {floor.walls.length === 0 && !emptyHintDismissed && (
          <div className="plan-empty-hint">
            <strong>План пуст — с чего начать?</strong>
            <ol>
              <li><b>Мастер проекта</b>: шаблон, габариты, названия помещений и инженерия по шагам.</li>
              <li>Или начертите контур сами: <b>Стена</b> показывает длину, смещения и угол при рисовании; готовую стену можно перетащить в режиме выбора, сохраняя её форму. <b>Комната</b> строится по вершинам с привязкой и живыми размерами, замыкается кликом по первой точке.</li>
              <li>Затем <b>Мебель и техника</b>: мебель, двери и инженерные точки с призраком размещения; проводку соберёт «Авторазводка».</li>
            </ol>
            <div className="plan-empty-actions">
              <button type="button" onClick={onOpenWizard}>Мастер проекта</button>
              <button type="button" onClick={() => onSetTool?.('wall')}>Начать со стен</button>
              <button type="button" onClick={() => onSetTool?.('room')}>Комната</button>
              <button type="button" className="ghost" onClick={() => setEmptyHintDismissed(true)}>Скрыть</button>
            </div>
          </div>
        )}
        {floor.walls.length > 0 && floor.items.length === 0 && floor.nodes.length === 0 && !emptyHintDismissed && (
          <div className="plan-empty-hint compact">
            <span>Контур готов — добавьте мебель, двери и точки из каталога; инженерию соберут «Авторазводка» и «Автокомплект ВК/ОВ».</span>
            <button type="button" onClick={onOpenCatalog}>Открыть каталог мебели</button>
            <button type="button" className="ghost" aria-label="Скрыть подсказку" onClick={() => setEmptyHintDismissed(true)}>×</button>
          </div>
        )}
        <div className={`plan-legend${showLegend ? '' : ' collapsed'}`} data-tour="legend">
          <button
            type="button"
            onClick={onToggleLegend}
            title={showLegend ? 'Свернуть легенду систем' : 'Показать легенду систем'}
            aria-expanded={showLegend}
          >
            Легенда {showLegend ? '▾' : '▸'}
          </button>
          {showLegend && (
            <ul>
              {legendRows.map(row => {
                const visible = legendVisibility[row.layer];
                return (
                  <li key={row.layer}>
                    <button
                      type="button"
                      className={`plan-legend-toggle${visible ? '' : ' is-hidden'}`}
                      aria-pressed={visible}
                      title={`${visible ? 'Скрыть' : 'Показать'}: ${row.label}`}
                      onClick={() => onToggleLegendLayer?.(row.layer)}
                    >
                      <i style={{ background: visible ? row.color : '#737b88' }} />
                      {row.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="plan-footer" data-tour="sheets">
        <span>{tool === 'place' && placement
          ? `Размещение: ${placement.label} · Q/E — поворот · Shift — серия · Esc — отмена`
          : tool === 'wall'
            ? 'Тяните стену · длина и угол видны на плане · Shift — произвольный угол · привязка к стенам'
            : tool === 'room'
                ? `Указывайте углы комнаты · размеры и площадь обновляются на плане · клик по первой точке завершает${roomPreview ? ` · ${roomPreview.length} точек` : ''}`
              : tool === 'arc'
                  ? `Дуга: начало → точка изгиба → конец · курсор показывает предварительную форму${arcPreview ? ` · ${arcPreview.length}/3` : ''}`
              : tool === 'contour'
                  ? `Указывайте вершины цепи · клик по первой точке замыкает · завершить можно кнопкой${contourPreview ? ` · ${contourPreview.length} точек` : ''}`
                : tool === 'poly'
                    ? `Указывайте вершины контура · клик по первой точке завершает${polyPreview ? ` · ${polyPreview.length} точек` : ''}`
                : tool === 'measure'
                  ? 'Кликните начальную точку, затем конечную для измерения расстояния'
                  : tool === 'delete'
                    ? 'Кликните объект на плане для удаления'
                    : tool === 'trunk'
                      ? 'Кликните по магистрали, чтобы изменить уровень и состав'
                      : tool === 'route'
                        ? 'Тяните участок или колено · клик рядом с трассой добавляет колено'
                        : `Стрелки — сдвиг на ${gridStep > 0 ? `${Math.round(gridStep * 100)} см` : '1 см'} · Shift+стрелки — ×10 · Пробел+тяга — панорама · колесо — масштаб`}</span>
        {tool === 'room' && roomPreview && (
          <>
            <button type="button" className="plan-drawing-finish" disabled={roomPreview.length < 3} onClick={finishRoom}>Завершить комнату</button>
            <button type="button" className="plan-drawing-cancel" onClick={() => { setRoomPreview(null); setDrawingPointer(null); }}>Отменить точки</button>
          </>
        )}
        {tool === 'contour' && contourPreview && (
          <>
            <button type="button" className="plan-drawing-finish" disabled={contourPreview.length < 2} onClick={() => finishContour()}>Завершить цепь</button>
            <button type="button" className="plan-drawing-cancel" onClick={() => { setContourPreview(null); setDrawingPointer(null); }}>Отменить точки</button>
          </>
        )}
        {tool === 'arc' && arcPreview && (
          <button type="button" className="plan-drawing-cancel" onClick={() => { setArcPreview(null); setDrawingPointer(null); }}>Отменить дугу</button>
        )}
        {tool === 'poly' && polyPreview && (
          <>
            <button type="button" className="plan-drawing-finish" disabled={polyPreview.length < 3} onClick={finishPoly}>Завершить контур</button>
            <button type="button" className="plan-drawing-cancel" onClick={() => { setPolyPreview(null); setDrawingPointer(null); }}>Отменить точки</button>
          </>
        )}
        {placementMessage && <span role="status">{placementMessage}</span>}
        {selected && <button type="button" onClick={deleteSelected}>Удалить выбранное</button>}
        {selectedItem && (
          <button type="button" disabled={librarySaved} onClick={() => onSaveToLibrary(selectedItem)}>
            {librarySaved ? 'В библиотеке проекта' : 'Сохранить в мою библиотеку'}
          </button>
        )}
        {selectedItem && <span>{selectedItem.label} · {selectedItem.w.toFixed(2)} × {selectedItem.h.toFixed(2)} м · Q/E — поворот · стрелки — сдвиг на {gridStep > 0 ? `${Math.round(gridStep * 100)} см` : '1 см'}</span>}
        {selectedNode && <span>{selectedNode.label} · h={selectedNode.h.toFixed(2)} м</span>}
        {selectedWaterNode && <span>{selectedWaterNode.note || selectedWaterNode.type} · h={selectedWaterNode.h.toFixed(2)} м</span>}
        {selectedVentNode && <span>{selectedVentNode.note || selectedVentNode.type} · h={selectedVentNode.h.toFixed(2)} м</span>}
        {selectedShaft && <span>{selectedShaft.label} · Ø{selectedShaft.area.toFixed(3)} м²</span>}
        {selectedWall && <span>{wallFrame(selectedWall).length.toFixed(2)} м · {selectedWall.material ?? selectedWall.kind} · {selectedWall.thickness.toFixed(2)} м</span>}
        {selectedTrunk && (
          <div className="selected-trunk-tools">
            <label>
              Уровень магистрали
              <select aria-label="Уровень магистрали" value={selectedTrunk.level} onChange={event => setTrunkLevel(event.target.value)}>
                {typeof selectedTrunk.level === 'number' && <option value={selectedTrunk.level}>Отметка {selectedTrunk.level} м</option>}
                <option value="ceil">За потолком</option>
                <option value="wall">По стене</option>
                <option value="floor">В стяжке</option>
              </select>
            </label>
            <div className="selected-trunk-members">
              <strong>Состав · {selectedTrunk.members.length}</strong>
              {selectedTrunk.members.length
                ? selectedTrunk.members.map(memberId => (
                  <div key={memberId}>
                    <span>{trunkMemberName(memberId)}</span>
                    <button type="button" onClick={() => detachMemberFromTrunk(memberId)}>Отсоединить</button>
                  </div>
                ))
                : <span>Участники не заданы</span>}
            </div>
            <div className="selected-trunk-add-member">
              <label>
                Добавить участника
                <select
                  aria-label="Добавить участника магистрали"
                  value={trunkMemberSelection}
                  onChange={event => setTrunkMemberSelectionState({ trunkId: selectedTrunk.id, memberId: event.target.value })}
                  disabled={!availableTrunkMembers.length}
                >
                  <option value="">{availableTrunkMembers.length ? 'Выберите узел' : 'Нет свободных узлов'}</option>
                  {availableTrunkMembers.map(member => <option key={member.id} value={member.id}>{member.label}</option>)}
                </select>
              </label>
              <button type="button" onClick={addTrunkMember} disabled={!trunkMemberSelection}>Добавить</button>
            </div>
          </div>
        )}
        <button type="button" data-tut="sheet" title="План электрики с высотами установки розеток и выключателей, без мебели" onClick={() => onPrintSheet('elec')}>Электрика · PDF</button>
        <button type="button" title="Лист освещения: группы выключатель→светильники пунктиром, h=900" onClick={() => onPrintSheet('lighting')}>Освещение · PDF</button>
        <button type="button" title="Лист розеток: высоты установки, рамки и посты" onClick={() => onPrintSheet('sockets')}>Розетки · PDF</button>
        <button type="button" title="План водоснабжения и канализации с высотами" onClick={() => onPrintSheet('water')}>Вода и канализация · PDF</button>
        <button type="button" title="План вентиляции с высотами и воздухообменом" onClick={() => onPrintSheet('vent')}>Вентиляция · PDF</button>
      </div>
    </div>
  );
}