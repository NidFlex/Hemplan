import { useEffect, useMemo, useRef, useState } from 'react';
import { buildCabinetParts, normalizeCabinetModule } from '../domain/cabinet';
import { shade } from '../domain/color';
import { buildItemParts } from '../domain/item-models';
import { buildRooms, itemPolygon, wallFrame } from '../domain/geometry';
import { calculateRoomHeatmap } from '../domain/heatmap';
import { projectPoint3D, type Camera3D } from '../domain/isometric';
import { findTrunkTap } from '../domain/trunks';
import type { Circuit, Floor, Item, Pt } from '../domain/types';
import { linkColor } from '../domain/network';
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

type Hit = { x: number; y: number; radius: number; depth: number; selection: Exclude<Selection, null> };
type Face = { points: Array<Pt & { depth: number }>; depth: number; fill: string; stroke?: string };
type Gesture = { x: number; y: number; camera: Camera3D; moved: boolean; pan: boolean };
type CameraState = Camera3D & { floorId: string };
type Bounds = { x: number; y: number; width: number; height: number };
type Point3 = Pt & { z: number };

type Scene3DSettings = {
  scale: number;
  rotation: number;
  tilt: number;
  wallHeight: number;
  cutaway: number;
  heightSpread: number;
  glow: number;
  flowSpeed: number;
  trunkThickness: number;
  quality: string;
  cutNearWalls: boolean;
  grid: boolean;
  shadows: boolean;
  wireframe: boolean;
  dimensions: boolean;
  furniture: boolean;
  flow: boolean;
  electrical: boolean;
  water: boolean;
  drain: boolean;
  ventilation: boolean;
};

function readScene3D(settings: Record<string, unknown>): Scene3DSettings {
  return {
    scale: Number(settings['scene3d.scale'] ?? 100),
    rotation: Number(settings['scene3d.rotation'] ?? 35),
    tilt: Number(settings['scene3d.tilt'] ?? 58),
    wallHeight: Number(settings['scene3d.wallHeight'] ?? 2.7),
    cutaway: Number(settings['scene3d.cutaway'] ?? 16),
    heightSpread: Number(settings['scene3d.heightSpread'] ?? 0),
    glow: Number(settings['scene3d.glow'] ?? 55),
    flowSpeed: Number(settings['scene3d.flowSpeed'] ?? 1.0),
    trunkThickness: Number(settings['scene3d.trunkThickness'] ?? 2),
    quality: String(settings['scene3d.quality'] ?? 'balanced'),
    cutNearWalls: Boolean(settings['scene3d.cutNearWalls'] ?? false),
    grid: Boolean(settings['scene3d.grid'] ?? true),
    shadows: Boolean(settings['scene3d.shadows'] ?? true),
    wireframe: Boolean(settings['scene3d.wireframe'] ?? false),
    dimensions: Boolean(settings['scene3d.dimensions'] ?? true),
    furniture: Boolean(settings['scene3d.furniture'] ?? true),
    flow: Boolean(settings['scene3d.flow'] ?? true),
    electrical: Boolean(settings['scene3d.electrical'] ?? true),
    water: Boolean(settings['scene3d.water'] ?? true),
    drain: Boolean(settings['scene3d.drain'] ?? true),
    ventilation: Boolean(settings['scene3d.ventilation'] ?? true),
  };
}

// Параметры анимации потоков по системам как в v43: штрих, скорость и толщина относительно трассы
const flowPresets = {
  elec: { dash: [5, 17], speed: 46, width: 0.6 },
  water: { dash: [5, 17], speed: 46, width: 0.7 },
  hotWater: { dash: [5, 17], speed: 40, width: 0.7 },
  vent: { dash: [9, 20], speed: 62, width: 1.1 },
};

const colors = {
  floor: '#172233',
  grid: '#34445a',
  exterior: '#98a9bd',
  interior: '#66778e',
  glass: '#43b9d1',
  furniture: '#b78354',
  appliance: '#8997aa',
  water: '#56c9d8',
  hotWater: '#e18a64',
  drain: '#8fa0b8',
  ventilation: '#a4d17c',
  shaft: '#a777ff',
  electrical: '#d7854c',
  selected: '#57e6bf',
};

function floorBounds(walls: Floor['walls']): Bounds {
  const points = walls.flatMap(wall => [wall.a, wall.b]);
  if (!points.length) return { x: 0, y: 0, width: 8, height: 6 };
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x: x - 0.3,
    y: y - 0.3,
    width: Math.max(...xs) - x + 0.6,
    height: Math.max(...ys) - y + 0.6,
  };
}

function rotateCorners(item: Pick<Item, 'x' | 'y' | 'w' | 'h' | 'rot'>): Pt[] {
  const centerX = item.x + item.w / 2;
  const centerY = item.y + item.h / 2;
  const angle = item.rot * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [
    { x: item.x, y: item.y },
    { x: item.x + item.w, y: item.y },
    { x: item.x + item.w, y: item.y + item.h },
    { x: item.x, y: item.y + item.h },
  ].map(point => {
    const dx = point.x - centerX;
    const dy = point.y - centerY;
    return { x: centerX + dx * cos - dy * sin, y: centerY + dx * sin + dy * cos };
  });
}

function rotateCabinetPart(item: Item, part: { x: number; y: number; w: number; d: number }): Pt[] {
  const centerX = item.x + item.w / 2;
  const centerY = item.y + item.h / 2;
  const angle = item.rot * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [
    { x: item.x + part.x, y: item.y + part.y },
    { x: item.x + part.x + part.w, y: item.y + part.y },
    { x: item.x + part.x + part.w, y: item.y + part.y + part.d },
    { x: item.x + part.x, y: item.y + part.y + part.d },
  ].map(point => {
    const dx = point.x - centerX;
    const dy = point.y - centerY;
    return { x: centerX + dx * cos - dy * sin, y: centerY + dx * sin + dy * cos };
  });
}

function segmentPolygon(wall: Floor['walls'][number], start: number, end: number): Pt[] {
  const frame = wallFrame(wall);
  const half = wall.thickness / 2;
  const startPoint = { x: wall.a.x + frame.ux * start, y: wall.a.y + frame.uy * start };
  const endPoint = { x: wall.a.x + frame.ux * end, y: wall.a.y + frame.uy * end };
  return [
    { x: startPoint.x + frame.nx * half, y: startPoint.y + frame.ny * half },
    { x: endPoint.x + frame.nx * half, y: endPoint.y + frame.ny * half },
    { x: endPoint.x - frame.nx * half, y: endPoint.y - frame.ny * half },
    { x: startPoint.x - frame.nx * half, y: startPoint.y - frame.ny * half },
  ];
}

function itemColor(kind: string) {
  if (['fridge', 'washer', 'dw', 'oven', 'boiler', 'mw'].includes(kind)) return colors.appliance;
  if (['sink', 'basin', 'wc', 'tub', 'shower'].includes(kind)) return '#56aebe';
  if (kind === 'solid') return '#9b6bff';
  return colors.furniture;
}

function isSelected(selected: Selection, kind: NonNullable<Selection>['kind'], id: string) {
  return selected?.kind === kind && selected.id === id;
}

export default function Plan3D({
  floor,
  circuits,
  selected,
  routeHeight,
  settings,
  showHeatmap = false,
  onUpdateSetting,
  onSelect,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitsRef = useRef<Hit[]>([]);
  const gestureRef = useRef<Gesture | null>(null);
  const walls = floor.walls;
  const openings = floor.openings;
  const roomNames = floor.roomNames;
  const bounds = useMemo(() => floorBounds(walls), [walls]);
  const defaultCenter = useMemo(
    () => ({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }),
    [bounds],
  );
  const rooms = useMemo(
    () => buildRooms({ walls, openings, roomNames }).rooms,
    [walls, openings, roomNames],
  );

  const scene3d = useMemo(() => readScene3D(settings), [settings]);
  const heatmap = useMemo(
    () => (showHeatmap ? calculateRoomHeatmap(floor) : {}),
    [showHeatmap, floor],
  );

  const [cameraState, setCamera] = useState<CameraState>({
    rotation: scene3d.rotation,
    tilt: scene3d.tilt,
    zoom: scene3d.scale / 100,
    center: defaultCenter,
    floorId: floor.id,
  });

  // Синхронизация камеры при смене этажа
  useEffect(() => {
    setCamera(current => {
      if (current.floorId !== floor.id) {
        return {
          rotation: scene3d.rotation,
          tilt: scene3d.tilt,
          zoom: scene3d.scale / 100,
          center: defaultCenter,
          floorId: floor.id,
        };
      }
      return current;
    });
  }, [floor.id, defaultCenter]);

  // Синхронизация камеры при изменении settings извне (кнопка "Сброс")
  useEffect(() => {
    setCamera(current => ({
      ...current,
      rotation: scene3d.rotation,
      tilt: scene3d.tilt,
      zoom: scene3d.scale / 100,
    }));
  }, [scene3d.rotation, scene3d.tilt, scene3d.scale]);

  const camera = useMemo(
    () => cameraState.floorId === floor.id
      ? cameraState
      : { ...cameraState, center: defaultCenter, floorId: floor.id },
    [cameraState, defaultCenter, floor.id],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    let flowTime = 0;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);

      // Качество рендера через devicePixelRatio
      let ratio = window.devicePixelRatio || 1;
      if (scene3d.quality === 'fast') ratio = 1;
      else if (scene3d.quality === 'balanced') ratio = Math.min(2, ratio);

      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.fillStyle = '#0b121e';
      context.fillRect(0, 0, width, height);

      const span = Math.max(bounds.width, bounds.height, 5);
      const scale = Math.min(width / (span + 2.5), height / (span * 0.95 + 2.5)) * 0.92 * camera.zoom;
      const viewport = { width, height, scale };
      const faces: Face[] = [];
      const hits: Hit[] = [];
      const glassPanels: Array<{ lower: Array<Pt & { depth: number }>; upper: Array<Pt & { depth: number }> }> = [];
      const project = (point: Point3) => projectPoint3D(point, camera, viewport);
      const addHit = (point: Point3, radius: number, selection: Exclude<Selection, null>) => {
        const projected = project(point);
        hits.push({ x: projected.x, y: projected.y, radius, depth: projected.depth, selection });
      };
      const addFace = (points: Pt[], bottom: number, top: number, fill: string, bias = 0) => {
        if (top - bottom <= 0.005) return;
        const lower = points.map(point => project({ ...point, z: bottom }));
        const upper = points.map(point => project({ ...point, z: top }));
        const depth = [...lower, ...upper].reduce((sum, point) => sum + point.depth, 0) / (lower.length + upper.length) + bias;
        for (let index = 0; index < points.length; index++) {
          const next = (index + 1) % points.length;
          faces.push({
            points: [lower[index], lower[next], upper[next], upper[index]],
            depth: (lower[index].depth + lower[next].depth + upper[next].depth + upper[index].depth) / 4 + bias,
            fill: shade(fill, 0.72),
            stroke: '#080d16',
          });
        }
        faces.push({ points: upper, depth, fill: shade(fill, 1.12), stroke: shade(fill, 0.62) });
      };
      const addLine = (
        points: Point3[],
        color: string,
        lineWidth: number,
        dash: number[] = [],
        flow?: { dash: number[]; speed: number; width: number },
      ) => {
        if (points.length < 2) return;
        const projected = points.map(project);
        const trace = () => {
          context.beginPath();
          projected.forEach((point, index) => {
            if (index === 0) context.moveTo(point.x, point.y);
            else context.lineTo(point.x, point.y);
          });
        };

        // Свечение трасс
        const glowIntensity = scene3d.glow / 100;
        if (glowIntensity > 0 && !scene3d.wireframe) {
          context.save();
          context.shadowColor = color;
          context.shadowBlur = glowIntensity * 12;
          trace();
          context.strokeStyle = color;
          context.lineWidth = lineWidth * (1 + glowIntensity * 0.5);
          context.lineCap = 'round';
          context.lineJoin = 'round';
          context.setLineDash(dash);
          context.stroke();
          context.restore();
        }

        trace();
        context.strokeStyle = color;
        context.lineWidth = lineWidth;
        context.lineCap = 'round';
        context.lineJoin = 'round';
        context.setLineDash(dash);
        context.stroke();
        context.setLineDash([]);

        if (flow && scene3d.flow && scene3d.flowSpeed > 0) {
          context.save();
          context.strokeStyle = color;
          context.lineWidth = Math.max(1, lineWidth * flow.width);
          context.globalAlpha = 0.95;
          context.setLineDash(flow.dash);
          context.lineDashOffset = -flowTime * flow.speed * scene3d.flowSpeed;
          trace();
          context.stroke();
          context.restore();
        }
      };

      for (const room of rooms) {
        const polygon = [
          { x: room.bbox.x, y: room.bbox.y },
          { x: room.bbox.x + room.bbox.w, y: room.bbox.y },
          { x: room.bbox.x + room.bbox.w, y: room.bbox.y + room.bbox.h },
          { x: room.bbox.x, y: room.bbox.y + room.bbox.h },
        ];
        const projected = polygon.map(point => project({ ...point, z: -0.02 }));
        const floorDepth = projected.reduce((sum, point) => sum + point.depth, 0) / projected.length - 0.2;
        faces.push({
          points: projected,
          depth: floorDepth,
          fill: colors.floor,
          stroke: '#2b394c',
        });
        const heat = heatmap[room.id];
        if (heat && !scene3d.wireframe) {
          faces.push({
            points: projected,
            depth: floorDepth + 0.01,
            fill: `rgba(255, 61, 138, ${(heat.opacity * 0.5).toFixed(3)})`,
          });
        }
        addHit({ ...room.centroid, z: 0 }, 24, { kind: 'room', id: room.id });
      }

      if (scene3d.shadows && scene3d.furniture) {
        for (const item of floor.items) {
          if (item.kind === 'rug' || item.z0 > 0.4) continue;
          const shadowPolygon = rotateCorners({ ...item, x: item.x + 0.1, y: item.y + 0.1 });
          const points = shadowPolygon.map(point => project({ ...point, z: 0.004 }));
          faces.push({
            points,
            depth: points.reduce((sum, point) => sum + point.depth, 0) / points.length - 0.02,
            fill: 'rgba(0, 0, 0, 0.34)',
          });
        }
      }

      for (const wall of floor.walls) {
        const frame = wallFrame(wall);
        const wallOpenings = floor.openings
          .filter(opening => opening.wallId === wall.id)
          .map(opening => ({
            opening,
            start: Math.max(0, opening.offset - opening.width / 2),
            end: Math.min(frame.length, opening.offset + opening.width / 2),
          }))
          .filter(entry => entry.end > entry.start);
        const boundaries = [...new Set([0, frame.length, ...wallOpenings.flatMap(entry => [entry.start, entry.end])])].sort((a, b) => a - b);
        const facing = frame.nx * -Math.sin(camera.rotation * Math.PI / 180) +
          frame.ny * -Math.cos(camera.rotation * Math.PI / 180);

        // Используем scene3d.wallHeight и scene3d.cutaway
        const wallTop = scene3d.cutaway > 0 && wall.kind === 'ext' && facing > 0.12
          ? Math.min(scene3d.wallHeight, scene3d.wallHeight - scene3d.cutaway / 100)
          : scene3d.wallHeight;
        const wallColor = wall.kind === 'ext' ? colors.exterior : colors.interior;

        for (let index = 0; index < boundaries.length - 1; index++) {
          const start = boundaries[index];
          const end = boundaries[index + 1];
          if (end - start < 0.005) continue;
          const midpoint = (start + end) / 2;
          const activeOpening = wallOpenings.find(entry => midpoint > entry.start && midpoint < entry.end)?.opening;
          const polygon = segmentPolygon(wall, start, end);
          if (!activeOpening) {
            addFace(polygon, 0, wallTop, wallColor);
            continue;
          }
          const openingTop = Math.min(wallTop, activeOpening.sill + activeOpening.height);
          const sill = activeOpening.type === 'window' ? Math.min(wallTop, activeOpening.sill) : 0;
          addFace(polygon, 0, sill, wallColor);
          addFace(polygon, openingTop, wallTop, wallColor);
        }
        if (isSelected(selected, 'wall', wall.id)) {
          const point = project({ x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2, z: wallTop });
          hits.push({ x: point.x, y: point.y, radius: 25, depth: point.depth + 0.5, selection: { kind: 'wall', id: wall.id } });
        } else {
          addHit({ x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2, z: wallTop * 0.65 }, 10, { kind: 'wall', id: wall.id });
        }
      }

      if (scene3d.grid) {
        context.save();
        context.beginPath();
        for (const room of rooms) {
          const points = [
            { x: room.bbox.x, y: room.bbox.y },
            { x: room.bbox.x + room.bbox.w, y: room.bbox.y },
            { x: room.bbox.x + room.bbox.w, y: room.bbox.y + room.bbox.h },
            { x: room.bbox.x, y: room.bbox.y + room.bbox.h },
          ].map(point => project({ ...point, z: 0.01 }));
          points.forEach((point, index) => {
            if (index === 0) context.moveTo(point.x, point.y);
            else context.lineTo(point.x, point.y);
          });
          context.closePath();
        }
        if (rooms.length) {
          context.clip();
          context.strokeStyle = colors.grid;
          context.lineWidth = 0.6;
          context.globalAlpha = 0.55;
          for (let x = Math.ceil(bounds.x); x <= bounds.x + bounds.width; x++) {
            const start = project({ x, y: bounds.y, z: 0.01 });
            const end = project({ x, y: bounds.y + bounds.height, z: 0.01 });
            context.beginPath();
            context.moveTo(start.x, start.y);
            context.lineTo(end.x, end.y);
            context.stroke();
          }
          for (let y = Math.ceil(bounds.y); y <= bounds.y + bounds.height; y++) {
            const start = project({ x: bounds.x, y, z: 0.01 });
            const end = project({ x: bounds.x + bounds.width, y, z: 0.01 });
            context.beginPath();
            context.moveTo(start.x, start.y);
            context.lineTo(end.x, end.y);
            context.stroke();
          }
        }
        context.restore();
      }

      for (const panel of glassPanels) {
        context.beginPath();
        context.moveTo(panel.lower[0].x, panel.lower[0].y);
        context.lineTo(panel.lower[1].x, panel.lower[1].y);
        context.lineTo(panel.upper[1].x, panel.upper[1].y);
        context.lineTo(panel.upper[0].x, panel.upper[0].y);
        context.closePath();
        context.fillStyle = 'rgba(67, 185, 209, 0.28)';
        context.fill();
        context.strokeStyle = colors.glass;
        context.lineWidth = 1.2;
        context.stroke();
      }

      for (const opening of floor.openings) {
        const wall = floor.walls.find(candidate => candidate.id === opening.wallId);
        if (!wall || (opening.type !== 'window' && opening.type !== 'glass')) continue;
        const frame = wallFrame(wall);
        const half = opening.width / 2;
        const center = {
          x: wall.a.x + frame.ux * opening.offset,
          y: wall.a.y + frame.uy * opening.offset,
        };
        const pane = [
          { x: center.x - frame.ux * half, y: center.y - frame.uy * half },
          { x: center.x + frame.ux * half, y: center.y + frame.uy * half },
        ];
        glassPanels.push({
          lower: pane.map(point => project({ ...point, z: opening.sill })),
          upper: pane.map(point => project({ ...point, z: opening.sill + opening.height })),
        });
        addHit({ ...center, z: opening.sill + opening.height / 2 }, 9, { kind: 'opening', id: opening.id });
      }

      if (scene3d.furniture) {
        for (const item of floor.items) {
          if (item.kind === 'module') {
            const cabinetModule = normalizeCabinetModule(item.module);
            if (cabinetModule) {
              for (const part of buildCabinetParts(cabinetModule)) {
                addFace(rotateCabinetPart(item, part), part.z0, part.z1, part.color);
              }
              const center = project({ x: item.x + item.w / 2, y: item.y + item.h / 2, z: item.z1 + 0.03 });
              hits.push({
                x: center.x,
                y: center.y,
                radius: Math.max(12, Math.min(26, Math.min(item.w, item.h) * scale * 0.55)),
                depth: center.depth + 0.15,
                selection: { kind: 'item', id: item.id },
              });
              continue;
            }
          }
          const baseColor = item.color ?? itemColor(item.kind);
          const top = Math.max(item.z0 + 0.03, item.z1);
          if (item.kind === 'solid' && item.poly && item.poly.length >= 3) {
            addFace(itemPolygon(item), item.z0, top, baseColor);
          } else {
            for (const part of buildItemParts(item, baseColor)) {
              addFace(rotateCabinetPart(item, part), part.z0, part.z1, part.color, part.bias);
            }
          }
          const center = project({ x: item.x + item.w / 2, y: item.y + item.h / 2, z: top });
          hits.push({
            x: center.x,
            y: center.y,
            radius: Math.max(12, Math.min(26, Math.min(item.w, item.h) * scale * 0.55)),
            depth: center.depth + 0.15,
            selection: { kind: 'item', id: item.id },
          });
        }
      }

      if (scene3d.ventilation) {
        for (const shaft of floor.shafts) {
          const size = Math.max(0.18, Math.sqrt(shaft.area));
          const point = { x: shaft.x, y: shaft.y };
          addFace([
            { x: point.x - size / 2, y: point.y - size / 2 },
            { x: point.x + size / 2, y: point.y - size / 2 },
            { x: point.x + size / 2, y: point.y + size / 2 },
            { x: point.x - size / 2, y: point.y + size / 2 },
          ], 0, routeHeight, colors.shaft);
          addHit({ ...point, z: routeHeight / 2 }, 12, { kind: 'shaft', id: shaft.id });
        }
      }

      faces.sort((left, right) => left.depth - right.depth);
      for (const face of faces) {
        context.beginPath();
        face.points.forEach((point, index) => {
          if (index === 0) context.moveTo(point.x, point.y);
          else context.lineTo(point.x, point.y);
        });
        context.closePath();
        if (!scene3d.wireframe) {
          context.fillStyle = face.fill;
          context.fill();
        }
        if (face.stroke) {
          context.strokeStyle = face.stroke;
          context.lineWidth = 0.8;
          context.stroke();
        }
      }

      const defaultRoute = (start: Pt, end: Pt, startZ: number, endZ: number): Point3[] => {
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

      const trunkHeight = (trunkId: string) => {
        const trunk = floor.trunks.find(candidate => candidate.id === trunkId);
        if (!trunk) return routeHeight - 0.08;
        return typeof trunk.level === 'number' ? trunk.level
          : trunk.level === 'ceil' ? routeHeight - 0.08
            : trunk.level === 'wall' ? routeHeight * 0.68 : 0.12;
      };

      // Толщина трасс из настроек
      const baseLineWidth = 1.8 * (scene3d.trunkThickness / 2);

      if (scene3d.electrical) {
        for (const link of floor.links) {
          const start = floor.nodes.find(node => node.id === link.fromId);
          const end = floor.nodes.find(node => node.id === link.toId);
          if (!start || !end) continue;
          const color = linkColor(circuits.find(candidate => candidate.id === link.circuitId)?.kind, link.role);
          const toTap = findTrunkTap(end, end.id, 'elec', floor.trunks);
          const fromTap = toTap ? null : findTrunkTap(start, start.id, 'elec', floor.trunks);
          if (toTap) {
            addLine([
              { x: end.x, y: end.y, z: end.h },
              { ...toTap.point, z: trunkHeight(toTap.trunkId) },
            ], color, baseLineWidth, [], flowPresets.elec);
            continue;
          }
          if (fromTap) {
            addLine([
              { x: start.x, y: start.y, z: start.h },
              { ...fromTap.point, z: trunkHeight(fromTap.trunkId) },
            ], color, baseLineWidth, [], flowPresets.elec);
            continue;
          }
          const points: Point3[] = [
            { x: start.x, y: start.y, z: start.h },
            ...link.waypoints.map(point => ({ ...point, z: Math.max(start.h, end.h, Math.min(routeHeight - 0.05, 2.1)) })),
            { x: end.x, y: end.y, z: end.h },
          ];
          addLine(points, color, baseLineWidth, [], flowPresets.elec);
        }
      }

      for (const node of floor.waterNodes) {
        const endpoint = { x: node.x, y: node.y };
        const origin = floor.collector;
        const trunkTap = findTrunkTap(node, node.id, 'water', floor.trunks);
        const route = trunkTap
          ? [{ ...endpoint, z: node.h }, { ...trunkTap.point, z: trunkHeight(trunkTap.trunkId) }]
          : node.waypoints?.length
            ? [{ ...origin, z: floor.collector.h }, ...node.waypoints.map(point => ({ ...point, z: node.h })), { ...endpoint, z: node.h }]
            : defaultRoute(origin, endpoint, floor.collector.h, node.h);
        if (scene3d.water && node.cold) addLine(route, colors.water, baseLineWidth, [], flowPresets.water);
        if (scene3d.water && node.hot) addLine(route, colors.hotWater, baseLineWidth, [4, 3], flowPresets.hotWater);
        if (node.drainDia > 0) {
          const drain = node.drainWaypoints?.length
            ? node.drainWaypoints.map(point => ({ x: point.x, y: point.y, z: point.z ?? 0.05 }))
            : [{ ...endpoint, z: node.h }, { ...floor.riser, z: 0.05 }];
          if (scene3d.drain) addLine(drain, colors.drain, baseLineWidth * 0.85, [3, 3]);
        }
        if (scene3d.water) {
          const point = project({ ...endpoint, z: node.h });
          context.beginPath();
          context.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
          context.fillStyle = colors.water;
          context.fill();
          hits.push({ x: point.x, y: point.y, radius: 14, depth: point.depth + 0.5, selection: { kind: 'water', id: node.id } });
        }
      }

      if (scene3d.ventilation) {
        for (const node of floor.ventNodes) {
          const shaft = node.shaftId ? floor.shafts.find(candidate => candidate.id === node.shaftId) : undefined;
          const endpoint = { x: node.x, y: node.y };
          const trunkTap = findTrunkTap(node, node.id, 'vent', floor.trunks);
          const route = trunkTap
            ? [{ ...endpoint, z: node.h }, { ...trunkTap.point, z: trunkHeight(trunkTap.trunkId) }]
            : node.waypoints?.length
              ? [{ ...endpoint, z: node.h }, ...node.waypoints.map(point => ({ ...point, z: point.z ?? node.h }))]
              : shaft
                ? [{ ...endpoint, z: node.h }, { x: shaft.x, y: shaft.y, z: node.h }, { x: shaft.x, y: shaft.y, z: 0.05 }]
                : [];
          addLine(route, colors.ventilation, baseLineWidth * 1.2, [], flowPresets.vent);
          const point = project({ ...endpoint, z: node.h });
          context.beginPath();
          context.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
          context.fillStyle = colors.ventilation;
          context.fill();
          hits.push({ x: point.x, y: point.y, radius: 14, depth: point.depth + 0.5, selection: { kind: 'vent', id: node.id } });
        }
      }

      if (scene3d.electrical) {
        for (const node of floor.nodes) {
          const point = project({ x: node.x, y: node.y, z: node.h });
          const color = node.kind === 'panel' ? '#ffac57' : node.kind === 'jbox' ? '#a777ff' : '#5d8fff';
          context.beginPath();
          if (node.kind === 'panel' || node.kind === 'jbox') {
            context.rect(point.x - 4.5, point.y - 4.5, 9, 9);
          } else {
            context.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
          }
          context.fillStyle = '#101825';
          context.fill();
          context.strokeStyle = color;
          context.lineWidth = 1.5;
          context.stroke();
          hits.push({ x: point.x, y: point.y, radius: 13, depth: point.depth + 0.8, selection: { kind: 'node', id: node.id } });
        }
      }

      for (const trunk of floor.trunks) {
        if (trunk.waypoints.length < 2) continue;
        if (trunk.system === 'elec' && !scene3d.electrical) continue;
        if (trunk.system === 'water' && !scene3d.water) continue;
        if (trunk.system === 'drain' && !scene3d.drain) continue;
        if (trunk.system === 'vent' && !scene3d.ventilation) continue;
        const z = trunkHeight(trunk.id);
        const color = trunk.system === 'water'
          ? colors.water
          : trunk.system === 'vent' ? colors.ventilation : colors.electrical;
        const flow = trunk.system === 'water' ? flowPresets.water
          : trunk.system === 'vent' ? flowPresets.vent : flowPresets.elec;
        addLine(trunk.waypoints.map(point => ({ ...point, z })), color, baseLineWidth * 1.4, [], flow);
      }

      if (selected) {
        const item = scene3d.furniture && selected.kind === 'item'
          ? floor.items.find(candidate => candidate.id === selected.id)
          : undefined;
        if (item) {
          const center = project({ x: item.x + item.w / 2, y: item.y + item.h / 2, z: item.z1 + 0.03 });
          context.beginPath();
          context.arc(center.x, center.y, 10, 0, Math.PI * 2);
          context.strokeStyle = colors.selected;
          context.lineWidth = 2;
          context.stroke();
        }
      }

      if (scene3d.dimensions) {
        for (const room of rooms) {
          const point = project({ ...room.centroid, z: 0.04 });
          context.textAlign = 'center';
          context.font = '600 11px system-ui, sans-serif';
          context.lineWidth = 3;
          context.strokeStyle = '#0b121e';
          context.strokeText(room.name, point.x, point.y);
          context.fillStyle = '#d3deeb';
          context.fillText(room.name, point.x, point.y);
          context.font = '10px monospace';
          context.strokeText(`${room.area.toFixed(1)} м²`, point.x, point.y + 14);
          context.fillStyle = '#8797ad';
          context.fillText(`${room.area.toFixed(1)} м²`, point.x, point.y + 14);
        }
      }

      hitsRef.current = hits;
      const compassX = width - 34;
      const compassY = 32;
      const angle = camera.rotation * Math.PI / 180;
      context.strokeStyle = '#708198';
      context.beginPath();
      context.arc(compassX, compassY, 17, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = colors.electrical;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(compassX, compassY);
      context.lineTo(compassX + Math.sin(angle) * 13, compassY + Math.cos(angle) * 13);
      context.stroke();
      context.fillStyle = '#aab6c8';
      context.font = '10px monospace';
      context.textAlign = 'center';
      context.fillText('N', compassX, compassY - 22);
    };

    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    const hasVisibleFlowRoutes = (scene3d.electrical && floor.links.length > 0) ||
      (scene3d.water && floor.waterNodes.some(node => node.cold || node.hot)) ||
      (scene3d.ventilation && floor.ventNodes.length > 0) ||
      floor.trunks.some(trunk =>
        (trunk.system === 'elec' && scene3d.electrical) ||
        (trunk.system === 'water' && scene3d.water) ||
        (trunk.system === 'vent' && scene3d.ventilation));
    let animationFrame = 0;
    if (scene3d.flow && scene3d.flowSpeed > 0 && hasVisibleFlowRoutes) {
      const animate = (time: number) => {
        flowTime = time / 1000;
        draw();
        animationFrame = requestAnimationFrame(animate);
      };
      animationFrame = requestAnimationFrame(animate);
    } else {
      draw();
    }
    return () => {
      observer.disconnect();
      if (animationFrame) cancelAnimationFrame(animationFrame);
    };
  }, [bounds, camera, circuits, floor, heatmap, rooms, routeHeight, selected, scene3d]);

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    gestureRef.current = {
      x: event.clientX,
      y: event.clientY,
      camera,
      moved: false,
      pan: event.shiftKey || event.button === 1,
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const gesture = gestureRef.current;
    if (!gesture) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) gesture.moved = true;
    if (!gesture.moved) return;
    if (gesture.pan) {
      const canvas = canvasRef.current;
      const span = Math.max(bounds.width, bounds.height, 5);
      const scale = Math.min((canvas?.clientWidth ?? 1) / (span + 2.5), (canvas?.clientHeight ?? 1) / (span * 0.95 + 2.5)) * 0.92 * gesture.camera.zoom;
      const angle = gesture.camera.rotation * Math.PI / 180;
      const worldX = (dx * Math.cos(angle) - dy * Math.sin(angle)) / Math.max(scale, 1);
      const worldY = (dx * Math.sin(angle) + dy * Math.cos(angle)) / Math.max(scale, 1);
      setCamera({
        ...gesture.camera,
        center: { x: gesture.camera.center.x - worldX, y: gesture.camera.center.y + worldY },
        floorId: floor.id,
      });
      return;
    }
    const newRotation = gesture.camera.rotation + dx * 0.45;
    const newTilt = Math.max(25, Math.min(78, gesture.camera.tilt - dy * 0.3));
    setCamera({
      ...gesture.camera,
      rotation: newRotation,
      tilt: newTilt,
      floorId: floor.id,
    });
    // Синхронизируем обратно в settings
    onUpdateSetting('scene3d.rotation', Math.round(newRotation));
    onUpdateSetting('scene3d.tilt', Math.round(newTilt));
  }

  function handlePointerUp(event: React.PointerEvent<HTMLCanvasElement>) {
    const gesture = gestureRef.current;
    if (!gesture) return;
    if (!gesture.moved) {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const hit = [...hitsRef.current]
        .filter(candidate => Math.hypot(candidate.x - x, candidate.y - y) <= candidate.radius)
        .sort((left, right) => right.depth - left.depth)[0];
      onSelect(hit?.selection ?? null);
    }
    gestureRef.current = null;
  }

  function handleWheel(event: React.WheelEvent<HTMLCanvasElement>) {
    event.preventDefault();
    const newZoom = Math.min(4, Math.max(0.35, camera.zoom * Math.exp(-event.deltaY * 0.001)));
    setCamera({
      ...camera,
      zoom: newZoom,
      floorId: floor.id,
    });
    onUpdateSetting('scene3d.scale', Math.round(newZoom * 100));
  }

  return (
    <div className="plan-3d-editor">
      <div className="plan-3d-toolbar">
        <span>
          Масштаб {scene3d.scale}% · Поворот {scene3d.rotation}° · Наклон {scene3d.tilt}° · Высота стен {scene3d.wallHeight.toFixed(2)} м
        </span>
        <span>Перетаскивание — орбита · Shift + перетаскивание — панорама · колесо — масштаб</span>
      </div>
      <canvas
        ref={canvasRef}
        className="plan-3d-canvas"
        aria-label={`Изометрическая 3D-модель: ${floor.name}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => { gestureRef.current = null; }}
        onWheel={handleWheel}
        onContextMenu={event => event.preventDefault()}
      />
      <div className="plan-footer">
        {selected ? <span>Выбран объект · детализация и перемещение доступны в плане 2D</span> : <span>Перетаскивайте для вращения модели · кликните объект для выбора</span>}
      </div>
    </div>
  );
}