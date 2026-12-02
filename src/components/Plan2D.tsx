import { useEffect, useMemo, useRef, useState } from 'react';
import { normalizeCabinetModule } from '../domain/cabinet';
import { buildRooms, openingCenter, openingSwing, polyBounds, rectPolygon, wallFrame, wallPolygon } from '../domain/geometry';
import { shade } from '../domain/color';
import { itemSymbol } from './ItemGlyph';
import ObjectPopup from './ObjectPopup';
import { calculateRoomHeatmap } from '../domain/heatmap';
import { findClashes, resolveItemMove, type PlacementOptions } from '../domain/placement';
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
import type { Circuit, Floor, Item, Node, Pt, RoutePoint, Shaft, VentNode, Wall, WaterNode } from '../domain/types';

type Tool = 'select' | 'wall' | 'room' | 'contour' | 'poly' | 'measure' | 'delete' | 'route' | 'trunk' | 'place';
type RouteKind = 'link' | 'water' | 'drain' | 'vent' | 'trunk';
type RoutePath = { key: string; kind: RouteKind; id: string; system: PrintSystem; color: string; points: RoutePoint[]; tap?: Pt };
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
  | { kind: 'move-item'; id: string; start: Pt; origin: Pt }
  | { kind: 'resize-item'; id: string; corner: number; start: Pt; origin: { x: number; y: number; w: number; h: number; rot: number } }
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

function polygonPoints(points: Pt[]) {
  return points.map(point => `${point.x},${point.y}`).join(' ');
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
  const [roomPreview, setRoomPreview] = useState<Pt[] | null>(null);
  const [contourPreview, setContourPreview] = useState<Pt[] | null>(null);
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
        x: result.x, y: result.y, rot: result.rot, ok: result.ok,
        w: placement.width, h: placement.depth, itemKind: placement.itemKind,
        poly: placement.poly,
      };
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
          color: colors.water,
          points: trunkTap
            ? [{ ...trunkTap.point, z: node.h }, { x: node.x, y: node.y, z: node.h }]
            : routeWithEndpoints(
              node.waypoints,
              { ...floor.collector, z: floor.collector.h },
              { x: node.x, y: node.y, z: node.h },
              router,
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
          color: '#8793a4',
          points: routeWithEndpoints(
            node.drainWaypoints,
            { x: node.x, y: node.y, z: node.h },
            { ...floor.riser, z: 0.05 },
            router,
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
        color: colors.vent,
        points: trunkTap
          ? [{ x: node.x, y: node.y, z: node.h }, { ...trunkTap.point, z: routeHeight }]
          : routeWithEndpoints(
            node.waypoints,
            { x: node.x, y: node.y, z: node.h },
            { x: shaft.x, y: shaft.y, z: routeHeight },
            router,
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
        color: trunk.system === 'water' ? colors.water : trunk.system === 'vent' ? colors.vent : colors.route,
        points: trunk.waypoints.map(point => ({ ...point, z: 0 })),
      });
    }
    return result;
  }, [floor, routeHeight, router, tool, circuits]);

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

  const selectedWall = selected?.kind === 'wall' ? floor.walls.find(wall => wall.id === selected.id) : null;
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
      const start = { x: snap(point.x, gridStep > 0 ? gridStep : 0.1), y: snap(point.y, gridStep > 0 ? gridStep : 0.1) };
      gestureRef.current = { kind: 'draw-wall', start, end: start, free: event.shiftKey };
      setDrawingPreview({ start, end: start });
      onSelect(null);
      return;
    }

    if (tool === 'room') {
      const snapped = { x: snap(point.x, gridStep > 0 ? gridStep : 0.1), y: snap(point.y, gridStep > 0 ? gridStep : 0.1) };
      if (!roomPreview) {
        setRoomPreview([snapped]);
      } else {
        setRoomPreview([...roomPreview, snapped]);
      }
      return;
    }

    if (tool === 'contour') {
      const snapped = { x: snap(point.x, gridStep > 0 ? gridStep : 0.1), y: snap(point.y, gridStep > 0 ? gridStep : 0.1) };
      if (!contourPreview) {
        setContourPreview([snapped]);
      } else {
        setContourPreview([...contourPreview, snapped]);
      }
      return;
    }

    if (tool === 'poly') {
      const snapped = { x: snap(point.x, gridStep > 0 ? gridStep : 0.1), y: snap(point.y, gridStep > 0 ? gridStep : 0.1) };
      setPolyPreview(current => current ? [...current, snapped] : [snapped]);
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
        gestureRef.current = { kind: 'move-item', id, start: point, origin: { x: item.x, y: item.y } };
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
      if (tool === 'place' && placement) {
        const svg = svgRef.current;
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
    if (gesture.kind === 'draw-wall') {
      const dx = point.x - gesture.start.x;
      const dy = point.y - gesture.start.y;
      const end = gesture.free
        ? { x: snap(point.x, gridStep > 0 ? gridStep : 0.1), y: snap(point.y, gridStep > 0 ? gridStep : 0.1) }
        : Math.abs(dx) >= Math.abs(dy)
          ? { x: snap(point.x, gridStep > 0 ? gridStep : 0.1), y: gesture.start.y }
          : { x: gesture.start.x, y: snap(point.y, gridStep > 0 ? gridStep : 0.1) };
      gestureRef.current = { ...gesture, end };
      setDrawingPreview({ start: gesture.start, end });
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
    if (gesture.kind === 'resize-item') {
      const origin = gesture.origin;
      const angle = -origin.rot * Math.PI / 180;
      const dx = point.x - gesture.start.x;
      const dy = point.y - gesture.start.y;
      const lx = dx * Math.cos(angle) - dy * Math.sin(angle);
      const ly = dx * Math.sin(angle) + dy * Math.cos(angle);
      const rawW = gesture.corner === 0 || gesture.corner === 3 ? origin.w - lx : origin.w + lx;
      const rawH = gesture.corner === 0 || gesture.corner === 1 ? origin.h - ly : origin.h + ly;
      const w = Math.max(0.1, rawW);
      const h = Math.max(0.1, rawH);
      const sx = gesture.corner === 0 || gesture.corner === 3 ? origin.w - w : 0;
      const sy = gesture.corner === 0 || gesture.corner === 1 ? origin.h - h : 0;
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
    if (gesture.kind === 'draw-room' || gesture.kind === 'draw-contour') return;
    const x = snap(gesture.origin.x + point.x - gesture.start.x, gridStep);
    const y = snap(gesture.origin.y + point.y - gesture.start.y, gridStep);
    if (gesture.kind === 'move-item') {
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
    if (gesture.kind === 'move-item') {
      const point = getWorldPoint(event.currentTarget, event.clientX, event.clientY);
      const x = snap(gesture.origin.x + point.x - gesture.start.x, gridStep);
      const y = snap(gesture.origin.y + point.y - gesture.start.y, gridStep);
      const item = floor.items.find(candidate => candidate.id === gesture.id);
      if (!item) return;
      const result = resolveItemMove(floor, item, { x, y }, placementOptions);
      if (!result.ok && !result.unlocked) {
        setPlacementMessage('Перемещение заблокировано: столкновение со стеной или предметом');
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
    const end = Math.abs(dx) >= Math.abs(dy)
      ? { x: snap(point.x, gridStep > 0 ? gridStep : 0.1), y: gesture.start.y }
      : { x: gesture.start.x, y: snap(point.y, gridStep > 0 ? gridStep : 0.1) };
    if (Math.hypot(end.x - gesture.start.x, end.y - gesture.start.y) < 0.1) return;
    const wall: Wall = {
      id: `wall-${crypto.randomUUID()}`,
      a: gesture.start,
      b: end,
      thickness: 0.12,
      kind: 'part',
      height: 2.7,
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
      setRoomPreview(null);
      return;
    }
    const walls: Wall[] = [];
    for (let i = 0; i < roomPreview.length; i++) {
      const start = roomPreview[i];
      const end = roomPreview[(i + 1) % roomPreview.length];
      walls.push({
        id: `wall-${crypto.randomUUID()}`,
        a: start,
        b: end,
        thickness: 0.12,
        kind: 'part',
        height: 2.7,
      });
    }
    onChange(current => ({ ...current, walls: [...current.walls, ...walls] }));
    setRoomPreview(null);
  }

  function finishContour() {
    if (!contourPreview || contourPreview.length < 2) {
      setContourPreview(null);
      return;
    }
    const walls: Wall[] = [];
    for (let i = 0; i < contourPreview.length - 1; i++) {
      walls.push({
        id: `wall-${crypto.randomUUID()}`,
        a: contourPreview[i],
        b: contourPreview[i + 1],
        thickness: 0.12,
        kind: 'part',
        height: 2.7,
      });
    }
    onChange(current => ({ ...current, walls: [...current.walls, ...walls] }));
    setContourPreview(null);
  }

  function finishPoly() {
    if (!polyPreview || polyPreview.length < 3) {
      setPolyPreview(null);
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

  let menuCenter: { x: number; y: number; title: string } | null = null;
  if (selected && tool === 'select' && !interacting) {
    if (selectedItem) menuCenter = { x: selectedItem.x + selectedItem.w / 2, y: selectedItem.y + selectedItem.h / 2, title: selectedItem.label };
    else if (selectedNode) menuCenter = { x: selectedNode.x, y: selectedNode.y, title: selectedNode.label };
    else if (selectedWaterNode) menuCenter = { x: selectedWaterNode.x, y: selectedWaterNode.y, title: selectedWaterNode.note || 'Точка воды' };
    else if (selectedVentNode) menuCenter = { x: selectedVentNode.x, y: selectedVentNode.y, title: selectedVentNode.note || 'Узел вентиляции' };
    else if (selectedShaft) menuCenter = { x: selectedShaft.x, y: selectedShaft.y, title: selectedShaft.label };
    else if (selectedTrunk && selectedTrunk.waypoints.length) {
      const middle = selectedTrunk.waypoints[Math.floor(selectedTrunk.waypoints.length / 2)];
      menuCenter = { x: middle.x, y: middle.y, title: selectedTrunk.label };
    }
  }
  const svgRect = svgRef.current?.getBoundingClientRect();
  const menuPosition = menuCenter && svgRect ? {
    left: Math.max(8, Math.min(((menuCenter.x - view.x) / view.w) * svgRect.width + 16, svgRect.width - 250)),
    top: Math.max(8, Math.min(((menuCenter.y - view.y) / view.h) * svgRect.height - 10, svgRect.height - 330)),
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
          setDrawingPreview(null);
          setRoomPreview(null);
          setContourPreview(null);
          setPolyPreview(null);
          setMeasurePreview(null);
        }}
        onBlur={() => { spaceRef.current = false; }}
        onPointerLeave={() => setPlacePointer(null)}
        onDoubleClick={event => {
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
            const dx = wall.b.x - wall.a.x;
            const dy = wall.b.y - wall.a.y;
            const length = Math.hypot(dx, dy) || 1;
            const t = (point.x - wall.a.x) * dx / length + (point.y - wall.a.y) * dy / length;
            const opening = {
              id: `door-${crypto.randomUUID()}`,
              wallId: wall.id,
              type: 'door' as const,
              offset: Math.max(0.45, Math.min(length - 0.45, t)),
              width: 0.8,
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
          if (tool === 'place' && (event.key === 'Escape' || event.key === 'Esc')) {
            onCancelPlacement();
            return;
          }
          if (tool === 'room' && (event.key === 'Enter' || event.key === 'Escape')) {
            finishRoom();
            event.preventDefault();
            return;
          }
          if (tool === 'contour' && (event.key === 'Enter' || event.key === 'Escape')) {
            finishContour();
            event.preventDefault();
            return;
          }
          if (tool === 'poly' && (event.key === 'Enter' || event.key === 'Escape')) {
            if (event.key === 'Enter') finishPoly();
            else setPolyPreview(null);
            event.preventDefault();
            return;
          }
          if (event.key === 'Escape' && tool === 'select' && selected) {
            onSelect(null);
            return;
          }
          if (tool === 'place' && (event.key === 'q' || event.key === 'Q')) {
            if (placement) setPlacementRotationState(current => ({
              entryId: placement.id,
              degrees: (current.entryId === placement.id ? current.degrees : 0) - 15,
            }));
            event.preventDefault();
          }
          if (tool === 'place' && (event.key === 'e' || event.key === 'E')) {
            if (placement) setPlacementRotationState(current => ({
              entryId: placement.id,
              degrees: (current.entryId === placement.id ? current.degrees : 0) + 15,
            }));
            event.preventDefault();
          }
          if (event.key === 'Delete' || event.key === 'Backspace') deleteSelected();
          if ((event.key === 'q' || event.key === 'Q') && selectedItem) {
            onChange(current => ({ ...current, items: current.items.map(item => item.id === selectedItem.id ? { ...item, rot: item.rot - 15 } : item) }));
          }
          if ((event.key === 'e' || event.key === 'E') && selectedItem) {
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
        <rect x={view.x - view.w} y={view.y - view.h} width={view.w * 3} height={view.h * 3} fill="#0b121e" />
        <rect x={view.x - view.w} y={view.y - view.h} width={view.w * 3} height={view.h * 3} fill="url(#grid-small)" />
        <rect x={view.x - view.w} y={view.y - view.h} width={view.w * 3} height={view.h * 3} fill="url(#grid-large)" />

        {rooms.map(room => (
          <g key={room.id} data-kind="room" data-id={room.id}>
            <rect x={room.bbox.x} y={room.bbox.y} width={room.bbox.w} height={room.bbox.h} fill={colors.room} />
            <text x={room.centroid.x} y={room.centroid.y - 0.04} className="plan-room-name" textAnchor="middle">{room.name}</text>
            <text x={room.centroid.x} y={room.centroid.y + 0.15} className="plan-room-area" textAnchor="middle">{room.area.toFixed(1)} м²</text>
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

        {floor.walls.map(wall => {
          const isSelected = selected?.kind === 'wall' && selected.id === wall.id;
          const frame = wallFrame(wall);
          const mid = { x: (wall.a.x + wall.b.x) / 2 + frame.nx * (wall.thickness / 2 + 0.12), y: (wall.a.y + wall.b.y) / 2 + frame.ny * (wall.thickness / 2 + 0.12) };
          return (
            <g key={wall.id} data-kind="wall" data-id={wall.id}>
              <polygon points={polygonPoints(wallPolygon(wall))} fill={wall.kind === 'ext' ? colors.exterior : colors.wall} className={isSelected ? 'selected-wall' : ''} />
              <text x={mid.x} y={mid.y} className="plan-dimension" textAnchor="middle">{frame.length.toFixed(2)}</text>
            </g>
          );
        })}

        {floor.openings.map(opening => {
          const wall = floor.walls.find(candidate => candidate.id === opening.wallId);
          if (!wall) return null;
          const frame = wallFrame(wall);
          const center = openingCenter(wall, opening);
          const start = { x: center.x - frame.ux * opening.width / 2, y: center.y - frame.uy * opening.width / 2 };
          const end = { x: center.x + frame.ux * opening.width / 2, y: center.y + frame.uy * opening.width / 2 };
          const isSelected = selected?.kind === 'opening' && selected.id === opening.id;
          const swing = openingSwing(wall, opening);
          return (
            <g key={opening.id} data-kind="opening" data-id={opening.id}>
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
        {routePaths.map((route, index) => {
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

        {floor.items.map((item: Item) => {
          const isSelected = selected?.kind === 'item' && selected.id === item.id;
          const cabinet = item.kind === 'module' ? normalizeCabinetModule(item.module) : null;
          const fill = cabinet
            ? cabinet.top && cabinet.tm !== 'none' ? cabinetCounterColors[cabinet.tm] ?? cabinet.bc : cabinet.bc
            : item.color ?? itemColor(item.kind);
          const chamfer = cabinet ? Math.max(0, Math.min(0.6, cabinet.sk)) : 0;
          const cabinetPoints = chamfer > 0
            ? `0,0 ${item.w},0 ${item.w},${item.h * (1 - chamfer)} ${item.w * (1 - chamfer)},${item.h} 0,${item.h}`
            : '';
          const solidPoly = item.poly && item.poly.length >= 3 ? item.poly : null;
          return (
            <g key={item.id} transform={`translate(${item.x} ${item.y})`} data-kind="item" data-id={item.id}>
              <g transform={`rotate(${item.rot} ${item.w / 2} ${item.h / 2})`}>
                {solidPoly
                  ? <polygon points={polygonPoints(solidPoly)} fill={fill} fillOpacity=".94" stroke={isSelected ? colors.itemSelected : shade(fill, 0.6)} strokeWidth={isSelected ? '0.035' : '0.02'} />
                  : cabinet && chamfer > 0
                    ? <polygon points={cabinetPoints} fill={fill} fillOpacity=".82" stroke={isSelected ? colors.itemSelected : '#d7c09d'} strokeWidth={isSelected ? '0.035' : '0.014'} />
                    : itemSymbol(item, fill, isSelected ? colors.itemSelected : shade(fill, 0.62))}
                {item.w > 0.7 && item.h > 0.35 && <text x={item.w / 2} y={item.h / 2} className="plan-item-label" textAnchor="middle" dominantBaseline="middle">{item.label}</text>}
                {clashIds.has(item.id) && (
                  <rect x="-0.02" y="-0.02" width={item.w + 0.04} height={item.h + 0.04} fill="#ff3d8a" fillOpacity=".16" stroke="#ff3d8a" strokeWidth="0.03" pointerEvents="none" />
                )}
                {isSelected && tool === 'select' && !item.locked && ([0, 1, 2, 3] as const).map(corner => (
                  <rect
                    key={corner}
                    data-resize-corner={corner}
                    x={(corner === 1 || corner === 2 ? item.w : 0) - 0.05}
                    y={(corner === 2 || corner === 3 ? item.h : 0) - 0.05}
                    width="0.1"
                    height="0.1"
                    fill="#101825"
                    stroke={colors.itemSelected}
                    strokeWidth="0.025"
                  />
                ))}
              </g>
            </g>
          );
        })}

        {floor.nodes.filter(node => node.controls?.length).map(switchNode => (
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
        {floor.nodes.map(node => {
          const isSelected = selected?.kind === 'node' && selected.id === node.id;
          const color = markerColor(node);
          const feed = node.feedId ? floor.nodes.find(candidate => candidate.id === node.feedId) : undefined;
          return (
            <g
              key={node.id}
              data-kind="node"
              data-id={node.id}
              data-system={['light', 'spot', 'led', 'sensor', 'switch', 'pass'].includes(node.kind) ? 'lighting'
                : ['outlet', 'outlet_hi', 'outlet380', 'usb', 'smart', 'rj45', 'tv', 'hdmi'].includes(node.kind) ? 'sockets' : 'elec'}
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
        {floor.nodes
          .filter(node => node.kind !== 'panel' && (!node.feedId || !floor.nodes.some(candidate => candidate.id === node.feedId)))
          .map(node => (
            <g key={`orphan-${node.id}`} pointerEvents="none">
              <circle cx={node.x} cy={node.y} r="0.2" fill="none" stroke="#ff3d8a" strokeWidth="0.035" strokeDasharray=".07 .05" />
              <text x={node.x} y={node.y - 0.26} fontSize="0.085" textAnchor="middle" fill="#ff3d8a" fontWeight="800" paintOrder="stroke" stroke="#0b121e" strokeWidth="0.035">нет питания</text>
            </g>
          ))}

        {floor.waterNodes.map((node: WaterNode) => {
          const isSelected = selected?.kind === 'water' && selected.id === node.id;
          return (
            <g key={node.id} data-kind="water" data-id={node.id} data-system="water">
              {waterSymbol(node)}
              {isSelected && <circle cx={node.x} cy={node.y} r="0.18" fill="none" stroke={colors.itemSelected} strokeWidth="0.03" strokeDasharray=".08 .06" pointerEvents="none" />}
              <circle cx={node.x} cy={node.y} r="0.14" fill="transparent" />
            </g>
          );
        })}
        {floor.ventNodes.map((node: VentNode) => {
          const isSelected = selected?.kind === 'vent' && selected.id === node.id;
          return (
            <g key={node.id} data-kind="vent" data-id={node.id} data-system="vent">
              {ventSymbol(node)}
              {isSelected && <circle cx={node.x} cy={node.y} r="0.19" fill="none" stroke={colors.itemSelected} strokeWidth="0.03" strokeDasharray=".08 .06" pointerEvents="none" />}
              <circle cx={node.x} cy={node.y} r="0.14" fill="transparent" />
            </g>
          );
        })}
        {floor.shafts.map((shaft: Shaft) => {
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

        {annotationsOn && floor.items.filter(item => item.w * item.h > 0.25 && !item.hostId).map(item => {
          const cx = item.x + item.w / 2;
          const cy = item.y + item.h / 2;
          const lx = cx + 0.45;
          const ly = cy - 0.45;
          return (
            <g key={`ann-${item.id}`} pointerEvents="none">
              <path d={`M ${cx} ${cy} L ${lx} ${ly} h 0.25`} fill="none" stroke="#8290a5" strokeWidth="0.012" />
              <circle cx={cx} cy={cy} r="0.02" fill="#8290a5" />
              <text x={lx + 0.28} y={ly + 0.03} fontSize="0.085" fill="#9aa8bb">{item.label}</text>
              <text x={lx + 0.28} y={ly + 0.13} fontSize="0.07" fill="#5e7096">{Math.round(item.w * 100)}×{Math.round(item.h * 100)}</text>
            </g>
          );
        })}
        {gapDimsOn && (() => {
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
              <rect x="-0.02" y="-0.02" width={placementGhost.w + 0.04} height={placementGhost.h + 0.04} fill="none" stroke={placementGhost.ok ? colors.vent : '#ff3d8a'} strokeWidth="0.035" strokeDasharray=".1 .07" />
            </g>
          </g>
        )}
        {placementGhost && placementGhost.kind === 'point' && (
          <circle cx={placementGhost.x} cy={placementGhost.y} r="0.09" fill="none" stroke={colors.itemSelected} strokeWidth="0.03" strokeDasharray=".08 .06" pointerEvents="none" />
        )}

        {drawingPreview && (
          <line x1={drawingPreview.start.x} y1={drawingPreview.start.y} x2={drawingPreview.end.x} y2={drawingPreview.end.y} stroke={colors.itemSelected} strokeWidth="0.06" strokeDasharray=".12 .08" />
        )}

        {roomPreview && roomPreview.length > 0 && (
          <g>
            <polyline
              points={roomPreview.map(p => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={colors.itemSelected}
              strokeWidth="0.04"
              strokeDasharray=".08 .06"
            />
            {roomPreview.map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r="0.06" fill={colors.itemSelected} />
            ))}
          </g>
        )}

        {contourPreview && contourPreview.length > 0 && (
          <g>
            <polyline
              points={contourPreview.map(p => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="#ffca64"
              strokeWidth="0.04"
              strokeDasharray=".08 .06"
            />
            {contourPreview.map((point, index) => (
              <circle key={index} cx={point.x} cy={point.y} r="0.06" fill="#ffca64" />
            ))}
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
              <li>Или начертите контур сами: <b>Стена</b> (Shift — произвольный угол) или <b>Комната</b> — прямоугольник кликами, Enter завершает.</li>
              <li>Затем <b>Каталог</b>: мебель и инженерные точки с призраком размещения; проводку соберёт «Авторазводка».</li>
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
            <span>Контур готов — добавьте мебель и точки из каталога; инженерию соберут «Авторазводка» и «Автокомплект ВК/ОВ».</span>
            <button type="button" onClick={onOpenCatalog}>Открыть каталог</button>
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
              {systemLegend.map(entry => (
                <li key={entry.label}><i style={{ background: entry.color }} />{entry.label}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="plan-footer" data-tour="sheets">
        <span>{tool === 'place' && placement
          ? `Размещение: ${placement.label} · Q/E — поворот · Shift — серия · Esc — отмена`
          : tool === 'wall'
            ? 'Зажмите и протяните стену · Shift — произвольный угол'
            : tool === 'room'
              ? `Кликайте точки контура комнаты · Enter — завершить · Esc — отмена${roomPreview ? ` · ${roomPreview.length} точек` : ''}`
              : tool === 'contour'
                ? `Кликайте точки контура · Enter — завершить · Esc — отмена${contourPreview ? ` · ${contourPreview.length} точек` : ''}`
                : tool === 'poly'
                  ? `Кликайте точки своего контура · Enter — замкнуть призму · Esc — отмена${polyPreview ? ` · ${polyPreview.length} точек` : ''}`
                : tool === 'measure'
                  ? 'Кликните начальную точку, затем конечную для измерения расстояния'
                  : tool === 'delete'
                    ? 'Кликните объект на плане для удаления'
                    : tool === 'trunk'
                      ? 'Кликните по магистрали, чтобы изменить уровень и состав'
                      : tool === 'route'
                        ? 'Тяните участок или колено · клик рядом с трассой добавляет колено'
                        : 'Пробел + перетаскивание — панорама · колесо — масштаб'}</span>
        {placementMessage && <span role="status">{placementMessage}</span>}
        {selected && <button type="button" onClick={deleteSelected}>Удалить выбранное</button>}
        {selectedItem && (
          <button type="button" disabled={librarySaved} onClick={() => onSaveToLibrary(selectedItem)}>
            {librarySaved ? 'В библиотеке проекта' : 'Сохранить в мою библиотеку'}
          </button>
        )}
        {selectedItem && <span>{selectedItem.label} · {selectedItem.w.toFixed(2)} × {selectedItem.h.toFixed(2)} м · Q/E — поворот</span>}
        {selectedNode && <span>{selectedNode.label} · h={selectedNode.h.toFixed(2)} м</span>}
        {selectedWaterNode && <span>{selectedWaterNode.note || selectedWaterNode.type} · h={selectedWaterNode.h.toFixed(2)} м</span>}
        {selectedVentNode && <span>{selectedVentNode.note || selectedVentNode.type} · h={selectedVentNode.h.toFixed(2)} м</span>}
        {selectedShaft && <span>{selectedShaft.label} · Ø{selectedShaft.area.toFixed(3)} м²</span>}
        {selectedWall && <span>{wallFrame(selectedWall).length.toFixed(2)} м · {selectedWall.kind}</span>}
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