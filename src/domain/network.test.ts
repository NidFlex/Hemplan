import { describe, expect, it } from 'vitest';
import { autoLinkFloor } from './network';
import type { Circuit, Floor, Node } from './types';

const makeNode = (id: string, kind: string, x: number, y: number, overrides: Partial<Node> = {}): Node => ({
  id, kind, x, y, h: 0.3, count: 1, circuitId: null, feedId: null,
  note: '', label: id, floorId: 'floor-1', ...overrides,
});

function makeFloor(nodes: Node[], links: Floor['links'] = []): Floor {
  return {
    id: 'floor-1', name: 'Этаж', level: 0, elevation: 0,
    walls: [], openings: [], items: [], nodes, links, waterNodes: [], ventNodes: [], shafts: [], trunks: [],
    riser: { x: 0, y: 0 }, collector: { x: 0, y: 0, h: 0.6 }, roomNames: {},
  };
}

const circuits: Circuit[] = [
  { id: 'light', tag: 'Г1', name: 'Свет', kind: 'light', amp: 10, rcd: false, leakMA: 30, direct: false, cable: '3x1.5', phase: 1 },
  { id: 'power', tag: 'Г2', name: 'Силовая', kind: 'power', amp: 32, rcd: false, leakMA: 30, direct: false, cable: '5x6', phase: 3 },
];

describe('electrical auto-linking', () => {
  it('connects ordinary points through the nearest compatible junction and sends 380 V directly to the panel', () => {
    const input = makeFloor([
      makeNode('panel', 'panel', 0, 0),
      makeNode('near', 'jbox', 2, 1, { circuitId: 'light' }),
      makeNode('far', 'jbox', 8, 1, { circuitId: 'power' }),
      makeNode('lamp', 'light', 2.5, 1, { circuitId: 'light' }),
      makeNode('three-phase', 'outlet380', 8, 2, { circuitId: 'power' }),
    ]);

    const linked = autoLinkFloor(input, circuits);

    expect(linked.nodes.find(node => node.id === 'lamp')?.feedId).toBe('near');
    expect(linked.nodes.find(node => node.id === 'three-phase')?.feedId).toBe('panel');
    expect(linked.links.find(link => link.toId === 'three-phase')).toMatchObject({
      fromId: 'panel', cable: '5x6', role: 'tap',
    });
  });

  it('preserves manual waypoints and routes direct power groups from the panel', () => {
    const points = [{ x: 1, y: 1 }, { x: 1, y: 2 }];
    const input = makeFloor([
      makeNode('panel', 'panel', 0, 0),
      makeNode('box', 'jbox', 1, 0, { circuitId: 'power' }),
      makeNode('oven', 'outlet', 3, 0, { circuitId: 'power' }),
    ], [{
      id: 'old-link', fromId: 'panel', toId: 'oven', circuitId: 'power', cable: '3x2.5',
      waypoints: points, length: 3, role: 'tap',
    }]);

    const linked = autoLinkFloor(input, circuits);
    const ovenLink = linked.links.find(link => link.toId === 'oven');

    expect(linked.nodes.find(node => node.id === 'oven')?.feedId).toBe('panel');
    expect(ovenLink?.waypoints).toEqual(points);
    expect(ovenLink?.cable).toBe('5x6');
  });

  it('keeps a user-selected junction box as the outlet feed', () => {
    const input = makeFloor([
      makeNode('panel', 'panel', 0, 0),
      makeNode('near-box', 'jbox', 1, 0),
      makeNode('chosen-box', 'jbox', 5, 0),
      makeNode('outlet', 'outlet', 2, 0, { feedId: 'chosen-box' }),
    ]);

    const linked = autoLinkFloor(input, circuits);

    expect(linked.nodes.find(node => node.id === 'outlet')?.feedId).toBe('chosen-box');
    expect(linked.links.find(link => link.toId === 'outlet')?.fromId).toBe('chosen-box');
  });

  it('leaves a floor unchanged when it has no panel', () => {
    const input = makeFloor([makeNode('lamp', 'light', 1, 1)]);

    expect(autoLinkFloor(input, circuits)).toBe(input);
  });
});
