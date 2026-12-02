import { migrateProject } from './migrations';
import type { Project } from './types';

export type ProjectTemplateId = 'blank' | 'studio' | 'one-bedroom' | 'two-bedroom' | 'three-bedroom';

export type ProjectTemplate = {
  id: ProjectTemplateId;
  name: string;
  description: string;
};

export const projectTemplates: ProjectTemplate[] = [
  { id: 'blank', name: 'Пустой контур', description: 'Контур 9 × 6,5 м для самостоятельной планировки' },
  { id: 'studio', name: 'Студия 30', description: 'Одна комната и санузел' },
  { id: 'one-bedroom', name: 'Однушка 38', description: 'Кухня, комната и санузел' },
  { id: 'two-bedroom', name: 'Двушка 45', description: 'Планировка с проёмами и лоджией' },
  { id: 'three-bedroom', name: 'Трёшка 68', description: 'Три комнаты и два санузла' },
];

type LegacyWall = {
  id: string;
  a: { x: number; y: number };
  b: { x: number; y: number };
  t: number;
  kind: 'ext' | 'int' | 'part';
  h: number;
};

function createProjectDocument(name: string, width: number, height: number) {
  const walls: LegacyWall[] = [];
  const addWall = (ax: number, ay: number, bx: number, by: number, thickness: number, kind: LegacyWall['kind']) => {
    const wall = { id: `wall-${walls.length + 1}`, a: { x: ax, y: ay }, b: { x: bx, y: by }, t: thickness, kind, h: 2.7 };
    walls.push(wall);
    return wall;
  };
  addWall(0, 0, width, 0, 0.18, 'ext');
  addWall(width, 0, width, height, 0.18, 'ext');
  addWall(width, height, 0, height, 0.18, 'ext');
  addWall(0, height, 0, 0, 0.18, 'ext');

  return {
    name,
    walls,
    opens: [] as Array<Record<string, unknown>>,
    items: [],
    nodes: [],
    links: [],
    circs: [],
    wn: [],
    vn: [],
    shafts: [],
    names: {} as Record<string, string>,
    riser: { x: 0.55, y: height / 2 },
    col: { x: 0.95, y: height * 0.45, h: 0.6 },
  };
}

function createProject(document: ReturnType<typeof createProjectDocument>): Project {
  const now = new Date().toISOString();
  const migrated = migrateProject({ doc: document, set: {}, lib: [] });
  return {
    ...migrated,
    id: `project-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    createdAt: now,
    updatedAt: now,
  };
}

function createTemplateDocument(templateId: ProjectTemplateId) {
  if (templateId === 'blank') return createProjectDocument('Новый проект', 9, 6.5);

  if (templateId === 'studio') {
    const document = createProjectDocument('Студия 30', 6, 5);
    document.walls.push(
      { id: 'wall-5', a: { x: 0, y: 3.2 }, b: { x: 2.2, y: 3.2 }, t: 0.12, kind: 'part', h: 2.7 },
      { id: 'wall-6', a: { x: 2.2, y: 3.2 }, b: { x: 2.2, y: 5 }, t: 0.12, kind: 'part', h: 2.7 },
    );
    document.opens.push({ id: 'door-1', wall: 'wall-5', type: 'door', off: 1.1, w: 0.8, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Санузел', gap: 20 });
    document.names['1.1_4.1'] = 'Санузел';
    document.names['3_2.5'] = 'Студия';
    return document;
  }

  if (templateId === 'one-bedroom') {
    const document = createProjectDocument('Однушка 38', 7.5, 5.5);
    document.walls.push(
      { id: 'wall-5', a: { x: 0, y: 3.4 }, b: { x: 2.4, y: 3.4 }, t: 0.12, kind: 'part', h: 2.7 },
      { id: 'wall-6', a: { x: 2.4, y: 3.4 }, b: { x: 2.4, y: 5.5 }, t: 0.12, kind: 'part', h: 2.7 },
      { id: 'wall-7', a: { x: 2.4, y: 0 }, b: { x: 2.4, y: 2 }, t: 0.12, kind: 'part', h: 2.7 },
      { id: 'wall-8', a: { x: 2.4, y: 2 }, b: { x: 2.4, y: 3.4 }, t: 0.12, kind: 'part', h: 2.7 },
    );
    document.opens.push(
      { id: 'door-1', wall: 'wall-5', type: 'door', off: 1.2, w: 0.8, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Санузел', gap: 20 },
      { id: 'door-2', wall: 'wall-7', type: 'door', off: 1, w: 0.9, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Комната', gap: 20 },
      { id: 'door-3', wall: 'wall-8', type: 'door', off: 0.7, w: 0.8, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Кухня-комната', gap: 20 },
    );
    document.names['1.2_4.4'] = 'Санузел';
    document.names['5_2.7'] = 'Комната';
    document.names['1.2_1'] = 'Кухня';
    return document;
  }

  if (templateId === 'two-bedroom') {
    const document = createProjectDocument('Двушка 45', 9, 7.5);
    document.walls.splice(0, document.walls.length,
      { id: 'wall-1', a: { x: 0.15, y: 1.52 }, b: { x: 5.4, y: 1.52 }, t: 0.3, kind: 'ext', h: 2.7 },
      { id: 'wall-2', a: { x: 5.4, y: 1.52 }, b: { x: 5.4, y: 0.15 }, t: 0.3, kind: 'ext', h: 2.7 },
      { id: 'wall-3', a: { x: 5.4, y: 0.15 }, b: { x: 8.77, y: 0.15 }, t: 0.3, kind: 'ext', h: 2.7 },
      { id: 'wall-4', a: { x: 8.77, y: 0.15 }, b: { x: 8.77, y: 7.3 }, t: 0.3, kind: 'ext', h: 2.7 },
      { id: 'wall-5', a: { x: 8.77, y: 7.3 }, b: { x: 0.15, y: 7.3 }, t: 0.3, kind: 'ext', h: 2.7 },
      { id: 'wall-6', a: { x: 0.15, y: 7.3 }, b: { x: 0.15, y: 1.52 }, t: 0.3, kind: 'ext', h: 2.7 },
      { id: 'wall-7', a: { x: 0.15, y: 3.945 }, b: { x: 2.855, y: 3.945 }, t: 0.15, kind: 'int', h: 2.7 },
      { id: 'wall-8', a: { x: 1.975, y: 1.52 }, b: { x: 1.975, y: 3.945 }, t: 0.15, kind: 'int', h: 2.7 },
      { id: 'wall-9', a: { x: 2.855, y: 1.52 }, b: { x: 2.855, y: 7.3 }, t: 0.15, kind: 'int', h: 2.7 },
      { id: 'wall-10', a: { x: 2.855, y: 3 }, b: { x: 5.475, y: 3 }, t: 0.15, kind: 'int', h: 2.7 },
      { id: 'wall-11', a: { x: 5.475, y: 0.15 }, b: { x: 5.475, y: 7.3 }, t: 0.15, kind: 'int', h: 2.7 },
      { id: 'wall-12', a: { x: 5.475, y: 5.975 }, b: { x: 8.77, y: 5.975 }, t: 0.15, kind: 'int', h: 2.7 },
      { id: 'wall-13', a: { x: 5.55, y: 1.7 }, b: { x: 8.62, y: 1.7 }, t: 0.1, kind: 'part', h: 2.7 },
    );
    document.opens.push(
      { id: 'door-1', wall: 'wall-1', type: 'door', off: 3.6, w: 0.9, h: 2.1, sill: 0, side: -1, hinge: 'a', label: 'Входная' },
      { id: 'door-2', wall: 'wall-8', type: 'slide', off: 1.38, w: 0.7, h: 2, sill: 0, side: 1, hinge: 'a', label: 'Санузел купе', gap: 20 },
      { id: 'door-3', wall: 'wall-7', type: 'slide', off: 2.28, w: 0.7, h: 2, sill: 0, side: 1, hinge: 'a', label: 'Кухня купе', gap: 20 },
      { id: 'door-4', wall: 'wall-10', type: 'door', off: 0.575, w: 0.8, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Малая комната', gap: 20 },
      { id: 'door-5', wall: 'wall-13', type: 'slide', off: 0.43, w: 0.76, h: 2.1, sill: 0, side: 1, hinge: 'a', label: 'Гардеробная', gap: 15 },
      { id: 'door-6', wall: 'wall-12', type: 'glass', off: 0.785, w: 0.72, h: 2.15, sill: 0, side: -1, hinge: 'a', label: 'Лоджия створка' },
      { id: 'window-1', wall: 'wall-12', type: 'window', off: 2.065, w: 1.52, h: 1.45, sill: 0.85, side: -1, hinge: 'a', label: 'Окно большой' },
      { id: 'window-2', wall: 'wall-5', type: 'window', off: 7.27, w: 1.6, h: 1.4, sill: 0.9, side: 1, hinge: 'a', label: 'Окно кухни' },
      { id: 'window-3', wall: 'wall-5', type: 'window', off: 4.62, w: 1.7, h: 1.45, sill: 0.85, side: 1, hinge: 'a', label: 'Окно малой' },
      { id: 'opening-1', wall: 'wall-9', type: 'proem', off: 1.44, w: 0.8, h: 2.1, sill: 0, side: 1, hinge: 'a', label: 'Проход кухня-малая' },
      { id: 'opening-2', wall: 'wall-11', type: 'proem', off: 1.8, w: 0.8, h: 2.1, sill: 0, side: -1, hinge: 'a', label: 'Проход малая-большая' },
    );
    return document;
  }

  const document = createProjectDocument('Трёшка 68', 11, 7);
  document.walls.push(
    { id: 'wall-5', a: { x: 0, y: 4.4 }, b: { x: 2.6, y: 4.4 }, t: 0.12, kind: 'part', h: 2.7 },
    { id: 'wall-6', a: { x: 2.6, y: 4.4 }, b: { x: 2.6, y: 7 }, t: 0.12, kind: 'part', h: 2.7 },
    { id: 'wall-7', a: { x: 5.6, y: 0 }, b: { x: 5.6, y: 4.4 }, t: 0.12, kind: 'part', h: 2.7 },
    { id: 'wall-8', a: { x: 5.6, y: 4.4 }, b: { x: 11, y: 4.4 }, t: 0.12, kind: 'part', h: 2.7 },
  );
  document.opens.push(
    { id: 'door-1', wall: 'wall-5', type: 'door', off: 1.3, w: 0.8, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Санузел', gap: 20 },
    { id: 'door-2', wall: 'wall-7', type: 'door', off: 2.2, w: 0.9, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Спальня', gap: 20 },
    { id: 'door-3', wall: 'wall-8', type: 'door', off: 2.7, w: 0.9, h: 2.05, sill: 0, side: 1, hinge: 'a', label: 'Детская', gap: 20 },
  );
  document.names['1.3_5.6'] = 'Санузел';
  document.names['8_2.2'] = 'Гостиная';
  document.names['8_5.7'] = 'Детская';
  document.names['4_2.2'] = 'Кухня';
  document.names['4_5.7'] = 'Спальня';
  return document;
}

export function createProjectFromTemplate(templateId: ProjectTemplateId): Project {
  return createProject(createTemplateDocument(templateId));
}
