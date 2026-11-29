import { validateProject } from './schema';
import type { Circuit, Floor, Project } from './types';

export type ProjectVariantSlot = 'A' | 'B';

type ProjectVariantSnapshot = {
  version: 1;
  savedAt: string;
  floors: Floor[];
  circuits: Circuit[];
  settings: Record<string, unknown>;
};

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function nextFloorId(project: Project) {
  const ids = new Set(project.floors.map(floor => floor.id));
  let index = 1;
  while (ids.has(`floor-${index}`)) index++;
  return `floor-${index}`;
}

function emptyFloor(id: string, name: string, level: number, elevation: number): Floor {
  const prefix = `${id}-wall`;
  const walls: Floor['walls'] = [
    { id: `${prefix}-north`, a: { x: 0, y: 0 }, b: { x: 9, y: 0 }, thickness: 0.3, kind: 'ext', height: 2.7 },
    { id: `${prefix}-east`, a: { x: 9, y: 0 }, b: { x: 9, y: 6.5 }, thickness: 0.3, kind: 'ext', height: 2.7 },
    { id: `${prefix}-south`, a: { x: 9, y: 6.5 }, b: { x: 0, y: 6.5 }, thickness: 0.3, kind: 'ext', height: 2.7 },
    { id: `${prefix}-west`, a: { x: 0, y: 6.5 }, b: { x: 0, y: 0 }, thickness: 0.3, kind: 'ext', height: 2.7 },
  ];
  return {
    id,
    name,
    level,
    elevation,
    walls,
    openings: [],
    items: [],
    nodes: [],
    links: [],
    waterNodes: [],
    ventNodes: [],
    shafts: [],
    trunks: [],
    riser: { x: 0.5, y: 3.25 },
    collector: { x: 0.9, y: 2.925, h: 0.6 },
    roomNames: {},
  };
}

export function addProjectFloor(
  project: Project,
  sourceFloor: Floor,
  copyLayout: boolean,
): { project: Project; floorId: string } {
  const id = nextFloorId(project);
  const level = Math.max(-1, ...project.floors.map(floor => floor.level)) + 1;
  const elevation = Math.max(0, ...project.floors.map(floor => floor.elevation)) + 3;
  const name = `Этаж ${level + 1}`;
  let floor = emptyFloor(id, name, level, elevation);

  if (copyLayout) {
    const source = cloneJson(sourceFloor);
    const wallIds = new Map(source.walls.map((wall, index) => [wall.id, `${id}-wall-${index + 1}`]));
    floor = {
      ...source,
      id,
      name,
      level,
      elevation,
      walls: source.walls.map((wall, index) => ({ ...wall, id: wallIds.get(wall.id) ?? `${id}-wall-${index + 1}` })),
      openings: source.openings.map(opening => ({
        ...opening,
        id: `${id}-${opening.id}`,
        wallId: wallIds.get(opening.wallId) ?? opening.wallId,
      })),
      items: [],
      nodes: source.nodes.filter(node => node.kind === 'panel').map((node, index) => ({
        ...node,
        id: `${id}-panel-${index + 1}`,
        floorId: id,
      })),
      links: [],
      waterNodes: [],
      ventNodes: [],
      shafts: source.shafts.map((shaft, index) => ({ ...shaft, id: `${id}-shaft-${index + 1}` })),
      trunks: [],
      roomNames: { ...source.roomNames },
    };
  }

  return {
    project: {
      ...project,
      updatedAt: new Date().toISOString(),
      floors: [...project.floors, floor],
    },
    floorId: id,
  };
}

export function renameProjectFloor(project: Project, floorId: string, name: string): Project {
  const nextName = name.trim();
  if (!nextName) throw new RangeError('Название этажа не может быть пустым');
  if (nextName.length > 80) throw new RangeError('Название этажа не должно превышать 80 символов');
  if (!project.floors.some(floor => floor.id === floorId)) throw new Error('Этаж для переименования не найден');
  return {
    ...project,
    updatedAt: new Date().toISOString(),
    floors: project.floors.map(floor => floor.id === floorId ? { ...floor, name: nextName } : floor),
  };
}

export function removeProjectFloor(project: Project, floorId: string): { project: Project; activeFloorId: string } {
  if (project.floors.length <= 1) throw new RangeError('Нельзя удалить последний этаж проекта');
  const index = project.floors.findIndex(floor => floor.id === floorId);
  if (index < 0) throw new Error('Этаж для удаления не найден');
  const floors = project.floors.filter(floor => floor.id !== floorId);
  const activeFloorId = floors[Math.min(index, floors.length - 1)].id;
  return {
    project: { ...project, updatedAt: new Date().toISOString(), floors },
    activeFloorId,
  };
}

export function saveProjectVariant(
  project: Project,
  slot: ProjectVariantSlot,
  savedAt = new Date().toISOString(),
): Project {
  const snapshot: ProjectVariantSnapshot = {
    version: 1,
    savedAt,
    floors: cloneJson(project.floors),
    circuits: cloneJson(project.circuits),
    settings: cloneJson(project.settings),
  };
  return {
    ...project,
    updatedAt: savedAt,
    variants: { ...project.variants, [slot]: snapshot },
  };
}

export function getProjectVariantSavedAt(project: Project, slot: ProjectVariantSlot): string | null {
  const snapshot = project.variants[slot];
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
  const savedAt = (snapshot as Record<string, unknown>).savedAt;
  return typeof savedAt === 'string' ? savedAt : null;
}

export function restoreProjectVariant(project: Project, slot: ProjectVariantSlot): Project {
  const snapshot = project.variants[slot];
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new Error(`Вариант ${slot} не сохранён`);
  }
  const candidate = snapshot as Partial<ProjectVariantSnapshot>;
  if (candidate.version !== 1 || !Array.isArray(candidate.floors) ||
      !Array.isArray(candidate.circuits) || !candidate.settings || typeof candidate.settings !== 'object') {
    throw new Error(`Вариант ${slot} имеет неподдерживаемый формат`);
  }
  const restored = validateProject({
    ...project,
    floors: cloneJson(candidate.floors),
    circuits: cloneJson(candidate.circuits),
    settings: cloneJson(candidate.settings),
    updatedAt: new Date().toISOString(),
  });
  return restored;
}
