import { describe, expect, it } from 'vitest';
import { areTrunksParallel, buildTrunks, detachTrunkMember, findTrunkTap } from './trunks';
import { validateProject } from './schema';
import type { Floor, Node } from './types';

function node(id: string, kind: string, x: number, y: number, feedId: string | null): Node {
  return {
    id, kind, x, y, h: 1, count: 1, circuitId: null, feedId,
    note: '', label: id, floorId: 'floor-1',
  };
}

function baseFloor(nodes: Node[]): Floor {
  return {
    id: 'floor-1', name: 'Этаж', level: 0, elevation: 0,
    walls: [], openings: [], items: [], nodes, links: [], waterNodes: [], ventNodes: [], shafts: [],
    trunks: [], riser: { x: 8, y: 8 }, collector: { x: 0, y: 0, h: 0.6 }, roomNames: {},
  };
}

describe('automatic trunk network building', () => {
  it('projects a trunk member onto its assigned trunk within the connection tolerance', () => {
    const floor = baseFloor([]);
    floor.trunks = [{
      id: 'main', system: 'elec', level: 'ceil', waypoints: [{ x: 0, y: 0 }, { x: 4, y: 0 }],
      members: ['outlet-1', 'outlet-2'], manual: false, label: 'Main',
    }];

    expect(findTrunkTap({ x: 1.2, y: 0.3 }, 'outlet-1', 'elec', floor.trunks)).toEqual({
      trunkId: 'main',
      point: { x: 1.2, y: 0 },
    });
    expect(findTrunkTap({ x: 1, y: 1 }, 'outlet-1', 'elec', floor.trunks)).toBeNull();
    expect(findTrunkTap({ x: 1, y: 0.3 }, 'outlet-1', 'water', floor.trunks)).toBeNull();
  });

  it('detaches a member across bundles and clears parent links for removed bundles', () => {
    const floor = baseFloor([]);
    floor.trunks = [
      {
        id: 'main', system: 'elec', level: 'ceil', waypoints: [{ x: 0, y: 0 }, { x: 1, y: 0 }],
        members: ['out-a', 'out-b'], manual: false, label: 'Main',
      },
      {
        id: 'child', system: 'elec', level: 'ceil', waypoints: [{ x: 1, y: 0 }, { x: 2, y: 0 }],
        members: ['out-c', 'out-d'], manual: false, label: 'Child', parentId: 'main',
      },
      {
        id: 'manual', system: 'elec', level: 'wall', waypoints: [{ x: 0, y: 1 }, { x: 1, y: 1 }],
        members: ['out-a'], manual: true, label: 'Manual',
      },
    ];

    const result = detachTrunkMember(floor, 'out-a');

    expect(result.trunks.find(trunk => trunk.id === 'main')).toBeUndefined();
    expect(result.trunks.find(trunk => trunk.id === 'child')?.parentId).toBeUndefined();
    expect(result.trunks.find(trunk => trunk.id === 'manual')?.members).toEqual([]);
    expect(floor.trunks[0].members).toEqual(['out-a', 'out-b']);
  });

  it('creates shared system branches and records parent/member relationships', () => {
    const floor = baseFloor([
      node('panel', 'panel', 0, 0, null),
      node('box', 'jbox', 2, 0, 'panel'),
      node('out-a', 'outlet', 4, 1, 'box'),
      node('out-b', 'outlet', 4, 2, 'box'),
    ]);

    const result = buildTrunks(floor);
    const main = result.trunks.find(trunk => trunk.members.includes('box'));

    expect(main?.waypoints[0]).toEqual({ x: 0, y: 0 });
    expect(main?.waypoints[main.waypoints.length - 1]).toEqual({ x: 2, y: 0 });
    expect(result.trunks.length).toBeGreaterThan(1);
    expect(result.trunks.some(trunk => trunk.parentId)).toBe(true);
    expect(result.trunks.some(trunk => trunk.members.includes('out-a'))).toBe(true);
    expect(result.trunks.some(trunk => trunk.members.includes('out-b'))).toBe(true);
    const project = {
      id: 'project', name: 'Проект', schemaVersion: 1,
      createdAt: '2025-01-01T00:00:00.000Z', updatedAt: '2025-01-01T00:00:00.000Z',
      settings: {}, floors: [result], library: [], variants: {}, circuits: [],
    };
    expect(validateProject(JSON.parse(JSON.stringify(project)))).toEqual(project);
  });

  it('keeps manual trunks and does not share branches across systems', () => {
    const floor = baseFloor([node('panel', 'panel', 0, 0, null), node('out', 'outlet', 2, 0, 'panel')]);
    floor.trunks = [{
      id: 'manual-water', system: 'water', level: 'wall',
      waypoints: [{ x: 0, y: 1 }, { x: 1, y: 1 }], members: ['water'], manual: true, label: 'Вручную',
    }];
    floor.waterNodes.push({
      id: 'water-1', type: 'wpoint', x: 2, y: 1, h: 0.5, cold: true, hot: false,
      flow: 0.1, drainDia: 0,
    });

    const result = buildTrunks(floor);

    expect(result.trunks.some(trunk => trunk.id === 'manual-water' && trunk.level === 'wall')).toBe(true);
    expect(result.trunks.filter(trunk => trunk.system === 'water')).toHaveLength(2);
    expect(result.trunks.filter(trunk => trunk.system === 'elec').every(trunk => !trunk.parentId)).toBe(true);
  });

  it('lets automatically routed plumbing pass through walls', () => {
    const floor = baseFloor([]);
    floor.walls = [{
      id: 'divider', a: { x: 2, y: -1 }, b: { x: 2, y: 1 },
      thickness: 0.12, kind: 'int', height: 2.7,
    }];
    floor.waterNodes.push({
      id: 'water-crossing', type: 'wpoint', x: 4, y: 0, h: 0.5,
      cold: true, hot: false, flow: 0.1, drainDia: 0,
    });

    const pipe = buildTrunks(floor).trunks.find(trunk =>
      trunk.system === 'water' && trunk.members.includes('water-crossing'));

    expect(pipe?.waypoints).toEqual([{ x: 0, y: 0 }, { x: 4, y: 0 }]);
  });
});

describe('parallel trunk detection for bundle rendering', () => {
  const trunk = (points: Array<{ x: number; y: number }>) => ({ points });

  it('detects nearby horizontal trunks with overlapping runs', () => {
    expect(areTrunksParallel(
      trunk([{ x: 0, y: 0 }, { x: 4, y: 0 }]),
      trunk([{ x: 1, y: 0.2 }, { x: 5, y: 0.2 }]),
    )).toBe(true);
  });

  it('detects nearby vertical trunks with overlapping runs', () => {
    expect(areTrunksParallel(
      trunk([{ x: 0, y: 0 }, { x: 0, y: 3 }]),
      trunk([{ x: 0.3, y: 1 }, { x: 0.3, y: 4 }]),
    )).toBe(true);
  });

  it('rejects perpendicular, distant, and non-overlapping trunks', () => {
    expect(areTrunksParallel(
      trunk([{ x: 0, y: 0 }, { x: 4, y: 0 }]),
      trunk([{ x: 2, y: -2 }, { x: 2, y: 2 }]),
    )).toBe(false);
    expect(areTrunksParallel(
      trunk([{ x: 0, y: 0 }, { x: 4, y: 0 }]),
      trunk([{ x: 0, y: 1 }, { x: 4, y: 1 }]),
    )).toBe(false);
    expect(areTrunksParallel(
      trunk([{ x: 0, y: 0 }, { x: 2, y: 0 }]),
      trunk([{ x: 3, y: 0.1 }, { x: 5, y: 0.1 }]),
    )).toBe(false);
  });

  it('matches parallel segments inside bent orthogonal trunks', () => {
    expect(areTrunksParallel(
      trunk([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 2 }]),
      trunk([{ x: 1, y: 0.25 }, { x: 4, y: 0.25 }, { x: 4, y: 3 }]),
    )).toBe(true);
  });
});
