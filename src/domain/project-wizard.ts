import { autoVentilationNodes } from './engineering';
import { buildRooms } from './geometry';
import { autoLinkFloor } from './network';
import { createProjectFromTemplate, type ProjectTemplateId } from './project-templates';
import { buildTrunks } from './trunks';
import type { Floor, Project, Pt, Room } from './types';

export type WizardOptions = {
  templateId: ProjectTemplateId;
  width: number;
  depth: number;
  roomNames: Record<string, string>;
  electrical: boolean;
  ventilation: boolean;
  stove: 'el' | 'gas';
  name: string;
};

export const defaultWizardOptions: WizardOptions = {
  templateId: 'blank',
  width: 9,
  depth: 6.5,
  roomNames: {},
  electrical: true,
  ventilation: true,
  stove: 'el',
  name: 'Новый проект',
};

function rectangleWalls(width: number, depth: number): Floor['walls'] {
  const corners: Pt[] = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: depth }, { x: 0, y: depth }];
  return corners.map((point, index) => ({
    id: `wall-${index + 1}`,
    a: point,
    b: corners[(index + 1) % corners.length],
    thickness: 0.18,
    kind: 'ext' as const,
    height: 2.7,
  }));
}

export function wizardBaseFloor(options: Pick<WizardOptions, 'templateId' | 'width' | 'depth'>): Floor {
  const base = createProjectFromTemplate(options.templateId).floors[0];
  if (options.templateId !== 'blank') return base;
  const width = Math.max(3, Math.min(20, options.width));
  const depth = Math.max(3, Math.min(20, options.depth));
  return {
    ...base,
    walls: rectangleWalls(width, depth),
    openings: [],
    roomNames: {},
    riser: { x: 0.55, y: depth / 2 },
    collector: { x: 0.95, y: depth * 0.45, h: 0.6 },
  };
}

export function wizardRooms(options: Pick<WizardOptions, 'templateId' | 'width' | 'depth'>): Room[] {
  return buildRooms(wizardBaseFloor(options)).rooms;
}

export function suggestRoomName(room: Room, index: number, rooms: Room[]): string {
  if (room.area < 4.5) return 'Санузел';
  const largest = rooms.reduce((best, candidate) => candidate.area > best.area ? candidate : best, rooms[0]);
  if (room.id === largest.id) return 'Гостиная';
  return `Комната ${index + 1}`;
}

function defaultCircuits(): Project['circuits'] {
  return [
    { id: 'c-light', tag: 'QF1', name: 'Освещение', kind: 'light', amp: 10, rcd: false, leakMA: 30, direct: false, cable: '3x1.5', phase: 1 },
    { id: 'c-sockets', tag: 'QF2', name: 'Розеточные группы', kind: 'out', amp: 16, rcd: true, leakMA: 30, direct: false, cable: '3x2.5', phase: 2 },
    { id: 'c-power', tag: 'QF3', name: 'Кухонная техника', kind: 'power', amp: 32, rcd: false, leakMA: 30, direct: true, cable: '3x6', phase: 3 },
    { id: 'c-network', tag: 'QF4', name: 'Слаботочная сеть', kind: 'net', amp: 0, rcd: false, leakMA: 30, direct: false, cable: 'utp', phase: 1 },
  ];
}

function seedElectrical(floor: Floor): Floor {
  const rooms = buildRooms(floor).rooms;
  const nodes: Floor['nodes'] = [
    { id: 'wz-panel', kind: 'panel', x: 0.35, y: 0.35, h: 1.6, count: 1, circuitId: null, feedId: null, note: '', label: 'Щит', floorId: floor.id },
  ];
  const items: Floor['items'] = [...floor.items];
  rooms.forEach((room, index) => {
    const { x, y, w, h } = room.bbox;
    nodes.push(
      { id: `wz-jbox-${index}`, kind: 'jbox', x: x + 0.35, y: y + 0.35, h: 2.45, count: 1, circuitId: 'c-sockets', feedId: null, note: '', label: `Коробка · ${room.name}`, floorId: floor.id },
      { id: `wz-light-${index}`, kind: 'light', x: room.centroid.x, y: room.centroid.y, h: 2.65, count: 1, circuitId: 'c-light', feedId: null, note: '', label: `Свет · ${room.name}`, floorId: floor.id },
      { id: `wz-outlet-${index}`, kind: 'outlet', x: Math.min(x + w - 0.3, room.centroid.x + 0.6), y: Math.min(y + h - 0.3, room.centroid.y + 0.4), h: 0.3, count: 2, circuitId: 'c-sockets', feedId: null, note: '', label: `Розетки · ${room.name}`, floorId: floor.id },
    );
    if (/кухн/i.test(room.name)) {
      items.push({
        id: `wz-cooktop-${index}`, kind: 'cooktop', x: x + 0.25, y: y + 0.25, w: 0.6, h: 0.55,
        rot: 0, z0: 0.85, z1: 0.9, label: 'Варочная панель', watt: 7000,
      });
      nodes.push({ id: `wz-power-${index}`, kind: 'outlet380', x: x + 0.55, y: y + 0.9, h: 0.3, count: 1, circuitId: 'c-power', feedId: null, note: '', label: 'Варочная панель', floorId: floor.id });
    }
  });
  return { ...floor, nodes, items };
}

export function buildWizardProject(options: WizardOptions): Project {
  const base = createProjectFromTemplate(options.templateId);
  const circuits = defaultCircuits();
  const floors = base.floors.map((sourceFloor, index) => {
    let floor = index === 0 ? wizardBaseFloor(options) : sourceFloor;
    const rooms = buildRooms(floor).rooms;
    const roomNames: Record<string, string> = {};
    rooms.forEach((room, roomIndex) => {
      roomNames[room.key] = options.roomNames[room.key] ?? suggestRoomName(room, roomIndex, rooms);
    });
    floor = { ...floor, roomNames };
    if (options.electrical) floor = seedElectrical(floor);
    floor = autoLinkFloor(floor, circuits);
    if (options.ventilation) floor = autoVentilationNodes(floor, { ...base.settings, stove: options.stove }).floor;
    return buildTrunks(floor);
  });
  const now = new Date().toISOString();
  return {
    ...base,
    id: `wizard-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    name: options.name.trim() || 'Новый проект',
    createdAt: now,
    updatedAt: now,
    circuits,
    settings: { ...base.settings, stove: options.stove },
    floors,
  };
}