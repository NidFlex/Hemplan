import type { Floor, Opening, Pt, Room, Wall } from './types';

const EPSILON = 1e-9;

type WallArc = { center: Pt; radius: number; startAngle: number; sweep: number; length: number };

function normalizeAngle(angle: number) {
  const fullTurn = Math.PI * 2;
  return ((angle % fullTurn) + fullTurn) % fullTurn;
}

function wallArc(wall: Wall): WallArc | null {
  if (!wall.arcMid) return null;
  const { a, b, arcMid: mid } = wall;
  const determinant = 2 * (
    a.x * (b.y - mid.y) +
    b.x * (mid.y - a.y) +
    mid.x * (a.y - b.y)
  );
  if (Math.abs(determinant) <= EPSILON) return null;
  const aSquared = a.x * a.x + a.y * a.y;
  const bSquared = b.x * b.x + b.y * b.y;
  const midSquared = mid.x * mid.x + mid.y * mid.y;
  const center = {
    x: (aSquared * (b.y - mid.y) + bSquared * (mid.y - a.y) + midSquared * (a.y - b.y)) / determinant,
    y: (aSquared * (mid.x - b.x) + bSquared * (a.x - mid.x) + midSquared * (b.x - a.x)) / determinant,
  };
  const startAngle = Math.atan2(a.y - center.y, a.x - center.x);
  const endAngle = Math.atan2(b.y - center.y, b.x - center.x);
  const midAngle = Math.atan2(mid.y - center.y, mid.x - center.x);
  const positiveSweep = normalizeAngle(endAngle - startAngle);
  const positiveMid = normalizeAngle(midAngle - startAngle);
  const sweep = positiveMid <= positiveSweep ? positiveSweep : positiveSweep - Math.PI * 2;
  const radius = Math.hypot(a.x - center.x, a.y - center.y);
  if (!Number.isFinite(radius) || radius <= EPSILON || Math.abs(sweep) <= EPSILON) return null;
  return { center, radius, startAngle, sweep, length: radius * Math.abs(sweep) };
}

export function wallFrameAt(wall: Wall, distance: number) {
  const arc = wallArc(wall);
  if (!arc) {
    const dx = wall.b.x - wall.a.x;
    const dy = wall.b.y - wall.a.y;
    const length = Math.hypot(dx, dy);
    if (length <= EPSILON) throw new RangeError(`Wall "${wall.id}" has zero length`);
    const ux = dx / length;
    const uy = dy / length;
    return {
      length,
      ux,
      uy,
      nx: -uy,
      ny: ux,
      point: { x: wall.a.x + ux * distance, y: wall.a.y + uy * distance },
    };
  }
  const clampedDistance = Math.max(0, Math.min(arc.length, distance));
  const angle = arc.startAngle + Math.sign(arc.sweep) * clampedDistance / arc.radius;
  const direction = Math.sign(arc.sweep);
  const ux = -Math.sin(angle) * direction;
  const uy = Math.cos(angle) * direction;
  return {
    length: arc.length,
    ux,
    uy,
    nx: -uy,
    ny: ux,
    point: {
      x: arc.center.x + Math.cos(angle) * arc.radius,
      y: arc.center.y + Math.sin(angle) * arc.radius,
    },
  };
}

export function wallFrame(wall: Wall) {
  return wallFrameAt(wall, 0);
}

export function translateWall(wall: Wall, offset: Pt): Wall {
  const translate = (point: Pt): Pt => ({ x: point.x + offset.x, y: point.y + offset.y });
  return {
    ...wall,
    a: translate(wall.a),
    b: translate(wall.b),
    arcMid: wall.arcMid ? translate(wall.arcMid) : undefined,
  };
}

export function wallPointAt(wall: Wall, distance: number): Pt {
  return wallFrameAt(wall, distance).point;
}

export function wallPolyline(wall: Wall, maxStep = 0.1): Array<{ point: Pt; distance: number }> {
  const frame = wallFrame(wall);
  if (!wallArc(wall)) return [{ point: wall.a, distance: 0 }, { point: wall.b, distance: frame.length }];
  const segments = Math.max(2, Math.min(512, Math.ceil(frame.length / Math.max(0.02, maxStep))));
  return Array.from({ length: segments + 1 }, (_, index) => {
    const distance = frame.length * index / segments;
    return { point: wallPointAt(wall, distance), distance };
  });
}

export function wallPolygon(wall: Wall): Pt[] {
  const half = wall.thickness / 2;
  const samples = wallPolyline(wall);
  const positive = samples.map(sample => {
    const frame = wallFrameAt(wall, sample.distance);
    return { x: sample.point.x + frame.nx * half, y: sample.point.y + frame.ny * half };
  });
  const negative = samples.slice().reverse().map(sample => {
    const frame = wallFrameAt(wall, sample.distance);
    return { x: sample.point.x - frame.nx * half, y: sample.point.y - frame.ny * half };
  });
  return [...positive, ...negative];
}

function wallRenderOutline(wall: Wall, walls: Wall[]): { positive: Pt[]; negative: Pt[]; distances: number[] } {
  const half = wall.thickness / 2;
  const endpointMiter = (atStart: boolean) => {
    const point = atStart ? wall.a : wall.b;
    const connections = walls.flatMap(candidate => {
      if (candidate.id === wall.id) return [];
      return [
        { candidate, atStart: true, point: candidate.a },
        { candidate, atStart: false, point: candidate.b },
      ].filter(connection => Math.hypot(connection.point.x - point.x, connection.point.y - point.y) <= 1e-3);
    });
    if (connections.length !== 1) return null;

    const connection = connections[0];
    const frame = wallFrameAt(wall, atStart ? 0 : wallFrame(wall).length);
    const otherFrame = wallFrameAt(connection.candidate, connection.atStart ? 0 : wallFrame(connection.candidate).length);
    const determinant = cross(
      { x: frame.ux, y: frame.uy },
      { x: otherFrame.ux, y: otherFrame.uy },
    );
    if (Math.abs(determinant) <= 1e-8) return null;

    const joint = {
      x: (point.x + connection.point.x) / 2,
      y: (point.y + connection.point.y) / 2,
    };
    const currentOrientation = atStart ? -1 : 1;
    const otherOrientation = connection.atStart ? 1 : -1;
    const miter = (side: number) => {
      const currentSide = {
        x: joint.x + frame.nx * side * half,
        y: joint.y + frame.ny * side * half,
      };
      const otherSideIndex = side * currentOrientation * otherOrientation;
      const otherHalf = connection.candidate.thickness / 2;
      const otherSide = {
        x: joint.x + otherFrame.nx * otherSideIndex * otherHalf,
        y: joint.y + otherFrame.ny * otherSideIndex * otherHalf,
      };
      const alongCurrent = cross(
        { x: otherSide.x - currentSide.x, y: otherSide.y - currentSide.y },
        { x: otherFrame.ux, y: otherFrame.uy },
      ) / determinant;
      const result = {
        x: currentSide.x + frame.ux * alongCurrent,
        y: currentSide.y + frame.uy * alongCurrent,
      };
      const limit = 8 * Math.max(half, otherHalf);
      return Math.hypot(result.x - joint.x, result.y - joint.y) <= limit ? result : null;
    };
    const positive = miter(1);
    const negative = miter(-1);
    return positive && negative ? { positive, negative } : null;
  };
  const endpointExtension = (point: Pt, frame: ReturnType<typeof wallFrameAt>) => {
    let extension = 0;
    for (const candidate of walls) {
      if (candidate.id === wall.id) continue;
      const projection = projectPointToWall(point, candidate);
      if (projection.distance > 1e-3) continue;
      const candidateLength = wallFrame(candidate).length;
      if (projection.offset <= 1e-3 || projection.offset >= candidateLength - 1e-3) continue;
      const candidateFrame = wallFrameAt(candidate, projection.offset);
      const overlap = Math.abs(frame.ux * candidateFrame.nx + frame.uy * candidateFrame.ny);
      extension = Math.max(extension, candidate.thickness / 2 * overlap);
    }
    return extension;
  };
  const startMiter = endpointMiter(true);
  const endMiter = endpointMiter(false);
  const wallLength = wallFrame(wall).length;
  const startExtension = startMiter ? 0 : endpointExtension(wall.a, wallFrameAt(wall, 0));
  const endFrame = wallFrameAt(wall, wallLength);
  const endExtension = endMiter ? 0 : endpointExtension(wall.b, endFrame);
  const samples = wallPolyline(wall).map((sample, index, allSamples) => {
    const frame = wallFrameAt(wall, sample.distance);
    const extension = index === 0 ? -startExtension : index === allSamples.length - 1 ? endExtension : 0;
    return {
      ...sample,
      point: {
        x: sample.point.x + frame.ux * extension,
        y: sample.point.y + frame.uy * extension,
      },
    };
  });
  const positive = samples.map((sample, index) => {
    if (index === 0 && startMiter) return startMiter.positive;
    if (index === samples.length - 1 && endMiter) return endMiter.positive;
    const frame = wallFrameAt(wall, sample.distance);
    return { x: sample.point.x + frame.nx * half, y: sample.point.y + frame.ny * half };
  });
  const negative = samples.map((sample, index) => {
    if (index === 0 && startMiter) return startMiter.negative;
    if (index === samples.length - 1 && endMiter) return endMiter.negative;
    const frame = wallFrameAt(wall, sample.distance);
    return { x: sample.point.x - frame.nx * half, y: sample.point.y - frame.ny * half };
  });
  return { positive, negative, distances: samples.map(sample => sample.distance) };
}

function wallRenderPolygon(wall: Wall, walls: Wall[]): Pt[] {
  const { positive, negative } = wallRenderOutline(wall, walls);
  return [...positive, ...negative.slice().reverse()];
}

// Сегменты стены с теми же стыками (митры/удлинения), что и в 2D-контуре:
// концы не «голая» ось, а продлённая до соседних стен геометрия. Контур
// считается один раз на стену, сегменты интерполируются по нему.
export function wallRenderSegments(
  wall: Wall,
  walls: Wall[],
  cuts: number[] = [],
  maxStep = 0.6,
): Array<{ from: number; to: number; polygon: Pt[] }> {
  const { positive, negative, distances } = wallRenderOutline(wall, walls);
  const at = (polyline: Pt[], distance: number): Pt => {
    if (distance <= distances[0]) return polyline[0];
    if (distance >= distances[distances.length - 1]) return polyline[polyline.length - 1];
    for (let index = 0; index < distances.length - 1; index++) {
      if (distance >= distances[index] && distance <= distances[index + 1]) {
        const span = Math.max(1e-9, distances[index + 1] - distances[index]);
        const t = (distance - distances[index]) / span;
        return {
          x: polyline[index].x + (polyline[index + 1].x - polyline[index].x) * t,
          y: polyline[index].y + (polyline[index + 1].y - polyline[index].y) * t,
        };
      }
    }
    return polyline[polyline.length - 1];
  };
  const length = wallFrame(wall).length;
  const boundaries = [...new Set([0, length, ...cuts])].sort((a, b) => a - b);
  const segments: Array<{ from: number; to: number; polygon: Pt[] }> = [];
  for (let index = 0; index < boundaries.length - 1; index++) {
    const start = boundaries[index];
    const end = boundaries[index + 1];
    if (end - start < 0.005) continue;
    const steps = Math.max(1, Math.ceil((end - start) / maxStep));
    for (let step = 0; step < steps; step++) {
      const from = start + (end - start) * step / steps;
      const to = start + (end - start) * (step + 1) / steps;
      segments.push({
        from,
        to,
        polygon: [at(positive, from), at(positive, to), at(negative, to), at(negative, from)],
      });
    }
  }
  return segments;
}

export type WallRenderGeometry = { polygon: Pt[]; outlinePath: string };

function cross(first: Pt, second: Pt) {
  return first.x * second.y - first.y * second.x;
}

function segmentIntersections(a: Pt, b: Pt, c: Pt, d: Pt): number[] {
  const first = { x: b.x - a.x, y: b.y - a.y };
  const second = { x: d.x - c.x, y: d.y - c.y };
  const delta = { x: c.x - a.x, y: c.y - a.y };
  const determinant = cross(first, second);
  const lengthSquared = first.x * first.x + first.y * first.y;
  if (lengthSquared <= EPSILON) return [];
  if (Math.abs(determinant) > EPSILON) {
    const alongFirst = cross(delta, second) / determinant;
    const alongSecond = cross(delta, first) / determinant;
    return alongFirst >= -EPSILON && alongFirst <= 1 + EPSILON
      && alongSecond >= -EPSILON && alongSecond <= 1 + EPSILON
      ? [Math.max(0, Math.min(1, alongFirst))]
      : [];
  }
  if (Math.abs(cross(delta, first)) > EPSILON) return [];
  const project = (point: Pt) => ((point.x - a.x) * first.x + (point.y - a.y) * first.y) / lengthSquared;
  return [project(c), project(d)]
    .filter(value => value >= -EPSILON && value <= 1 + EPSILON)
    .map(value => Math.max(0, Math.min(1, value)));
}

function pointInPolygon(point: Pt, polygon: Pt[]): boolean {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index, index++) {
    const a = polygon[index];
    const b = polygon[previous];
    if ((a.y > point.y) !== (b.y > point.y) &&
        point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function visibleOutlinePath(polygon: Pt[], otherPolygons: Pt[][]): string {
  const allPolygons = [polygon, ...otherPolygons];
  const outlines: string[] = [];
  for (let index = 0; index < polygon.length; index++) {
    const start = polygon[index];
    const end = polygon[(index + 1) % polygon.length];
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    if (length <= EPSILON) continue;
    const cuts = [0, 1];
    for (const other of otherPolygons) {
      for (let otherIndex = 0; otherIndex < other.length; otherIndex++) {
        cuts.push(...segmentIntersections(
          start,
          end,
          other[otherIndex],
          other[(otherIndex + 1) % other.length],
        ));
      }
    }
    cuts.sort((first, second) => first - second);
    const uniqueCuts = cuts.filter((value, cutIndex) => cutIndex === 0 || value - cuts[cutIndex - 1] > 1e-8);
    for (let cutIndex = 0; cutIndex < uniqueCuts.length - 1; cutIndex++) {
      const from = uniqueCuts[cutIndex];
      const to = uniqueCuts[cutIndex + 1];
      if (to - from <= 1e-8) continue;
      const middle = (from + to) / 2;
      const normal = { x: -dy / length * 1e-5, y: dx / length * 1e-5 };
      const sample = { x: start.x + dx * middle, y: start.y + dy * middle };
      const leftInside = allPolygons.some(candidate => pointInPolygon(
        { x: sample.x + normal.x, y: sample.y + normal.y },
        candidate,
      ));
      const rightInside = allPolygons.some(candidate => pointInPolygon(
        { x: sample.x - normal.x, y: sample.y - normal.y },
        candidate,
      ));
      if (leftInside === rightInside) continue;
      const fromPoint = { x: start.x + dx * from, y: start.y + dy * from };
      const toPoint = { x: start.x + dx * to, y: start.y + dy * to };
      outlines.push(`M ${fromPoint.x} ${fromPoint.y} L ${toPoint.x} ${toPoint.y}`);
    }
  }
  return outlines.join(' ');
}

export function wallRenderGeometry(wall: Wall, walls: Wall[]): WallRenderGeometry {
  const polygon = wallRenderPolygon(wall, walls);
  const otherPolygons = walls
    .filter(candidate => candidate.id !== wall.id)
    .map(candidate => wallRenderPolygon(candidate, walls));
  return { polygon, outlinePath: visibleOutlinePath(polygon, otherPolygons) };
}

export function wallBounds(wall: Wall) {
  const points = wallPolygon(wall);
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
}

export function wallStripPolygon(wall: Wall, start: number, end: number): Pt[] {
  const length = wallFrame(wall).length;
  const low = Math.max(0, Math.min(length, start));
  const high = Math.max(low, Math.min(length, end));
  const samples = [
    { point: wallPointAt(wall, low), distance: low },
    ...wallPolyline(wall).filter(sample => sample.distance > low && sample.distance < high),
    { point: wallPointAt(wall, high), distance: high },
  ];
  const half = wall.thickness / 2;
  const positive = samples.map(sample => {
    const frame = wallFrameAt(wall, sample.distance);
    return { x: sample.point.x + frame.nx * half, y: sample.point.y + frame.ny * half };
  });
  const negative = samples.slice().reverse().map(sample => {
    const frame = wallFrameAt(wall, sample.distance);
    return { x: sample.point.x - frame.nx * half, y: sample.point.y - frame.ny * half };
  });
  return [...positive, ...negative];
}

export function distToSegment(point: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared <= EPSILON) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared));
  return Math.hypot(point.x - (a.x + dx * t), point.y - (a.y + dy * t));
}

export function distanceToWall(point: Pt, wall: Wall): number {
  const samples = wallPolyline(wall);
  let minimum = Infinity;
  for (let index = 0; index < samples.length - 1; index++) {
    minimum = Math.min(minimum, distToSegment(point, samples[index].point, samples[index + 1].point));
  }
  return minimum;
}

export function projectPointToWall(point: Pt, wall: Wall) {
  const samples = wallPolyline(wall);
  let best = { offset: 0, point: wall.a, distance: Infinity };
  for (let index = 0; index < samples.length - 1; index++) {
    const start = samples[index];
    const end = samples[index + 1];
    const dx = end.point.x - start.point.x;
    const dy = end.point.y - start.point.y;
    const lengthSquared = dx * dx + dy * dy;
    const ratio = lengthSquared <= EPSILON
      ? 0
      : Math.max(0, Math.min(1, ((point.x - start.point.x) * dx + (point.y - start.point.y) * dy) / lengthSquared));
    const projected = { x: start.point.x + dx * ratio, y: start.point.y + dy * ratio };
    const distance = Math.hypot(point.x - projected.x, point.y - projected.y);
    if (distance < best.distance) {
      best = {
        offset: start.distance + (end.distance - start.distance) * ratio,
        point: projected,
        distance,
      };
    }
  }
  return best;
}

export function snapPointToWallNetwork(point: Pt, walls: Wall[], tolerance: number): Pt | null {
  const candidates: Pt[] = [];
  for (const wall of walls) {
    candidates.push(wall.a, wall.b);
    const projection = projectPointToWall(point, wall);
    if (projection.offset > 0.025 && projection.offset < wallFrame(wall).length - 0.025) candidates.push(projection.point);
  }
  return candidates.reduce<{ point: Pt; distance: number } | null>((best, candidate) => {
    const distance = Math.hypot(point.x - candidate.x, point.y - candidate.y);
    return distance <= tolerance && (!best || distance < best.distance) ? { point: candidate, distance } : best;
  }, null)?.point ?? null;
}

export function openingEndpoints(wall: Wall, opening: Opening): [Pt, Pt] {
  const halfWidth = opening.width / 2;
  return [
    wallPointAt(wall, Math.max(0, opening.offset - halfWidth)),
    wallPointAt(wall, Math.min(wallFrame(wall).length, opening.offset + halfWidth)),
  ];
}

export function clampOpeningOffset(wall: Wall, opening: Opening, offset: number): number {
  const halfWidth = opening.width / 2;
  const maxOffset = Math.max(halfWidth, wallFrame(wall).length - halfWidth);
  return Math.max(halfWidth, Math.min(maxOffset, offset));
}

function openingMountOffset(wall: Wall, opening: Opening) {
  if (opening.mount === 'side-a') return wall.thickness / 2;
  if (opening.mount === 'side-b') return -wall.thickness / 2;
  return 0;
}

function mountedPoint(wall: Wall, distance: number, mountOffset: number) {
  const frame = wallFrameAt(wall, distance);
  return { x: frame.point.x + frame.nx * mountOffset, y: frame.point.y + frame.ny * mountOffset };
}

export function openingCenter(wall: Wall, opening: Opening): Pt {
  return wallPointAt(wall, opening.offset);
}

export function wallPathData(wall: Wall) {
  return wallPolyline(wall)
    .map((sample, index) => `${index === 0 ? 'M' : 'L'} ${sample.point.x} ${sample.point.y}`)
    .join(' ');
}

export function rectPolygon(item: Pick<Floor['items'][number], 'x' | 'y' | 'w' | 'h' | 'rot'>): Pt[] {
  const cx = item.x + item.w / 2;
  const cy = item.y + item.h / 2;
  const angle = item.rot * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return [
    { x: item.x, y: item.y },
    { x: item.x + item.w, y: item.y },
    { x: item.x + item.w, y: item.y + item.h },
    { x: item.x, y: item.y + item.h },
  ].map(({ x, y }) => {
    const dx = x - cx;
    const dy = y - cy;
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  });
}

export function openingSwing(wall: Wall, opening: Opening) {
  const mountOffset = openingMountOffset(wall, opening);
  const halfWidth = opening.width / 2;
  const center = mountedPoint(wall, opening.offset, mountOffset);
  const side = opening.side == null ? 1 : opening.side;
  const hingeSign = opening.hinge === 'a' ? -1 : 1;
  const hingeDistance = opening.offset + halfWidth * hingeSign;
  const jambDistance = opening.offset - halfWidth * hingeSign;
  const hinge = mountedPoint(wall, hingeDistance, mountOffset);
  const jamb = mountedPoint(wall, jambDistance, mountOffset);
  const hingeFrame = wallFrameAt(wall, hingeDistance);
  const leaf = {
    x: hinge.x + hingeFrame.nx * side * opening.width,
    y: hinge.y + hingeFrame.ny * side * opening.width,
  };
  const a0 = Math.atan2(jamb.y - hinge.y, jamb.x - hinge.x);
  const a1 = Math.atan2(leaf.y - hinge.y, leaf.x - hinge.x);
  let delta = a1 - a0;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta < -Math.PI) delta += 2 * Math.PI;
  return { center, hinge, jamb, leaf, side, sweep: delta > 0 ? 1 : 0 };
}

export function itemPolygon(
  item: Pick<Floor['items'][number], 'x' | 'y' | 'w' | 'h' | 'rot' | 'poly'>,
  position?: Pt,
): Pt[] {
  const x = position?.x ?? item.x;
  const y = position?.y ?? item.y;
  if (!item.poly || item.poly.length < 3) return rectPolygon({ ...item, x, y });
  const cx = item.w / 2;
  const cy = item.h / 2;
  const angle = item.rot * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return item.poly.map(point => {
    const dx = point.x - cx;
    const dy = point.y - cy;
    return { x: x + cx + dx * cos - dy * sin, y: y + cy + dx * sin + dy * cos };
  });
}

export function polygonsIntersect(a: Pt[], b: Pt[]): boolean {
  if (a.length < 3 || b.length < 3) return false;
  for (const polygon of [a, b]) {
    for (let i = 0; i < polygon.length; i++) {
      const current = polygon[i];
      const next = polygon[(i + 1) % polygon.length];
      const axis = { x: -(next.y - current.y), y: next.x - current.x };
      let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity;
      for (const point of a) {
        const projection = point.x * axis.x + point.y * axis.y;
        aMin = Math.min(aMin, projection);
        aMax = Math.max(aMax, projection);
      }
      for (const point of b) {
        const projection = point.x * axis.x + point.y * axis.y;
        bMin = Math.min(bMin, projection);
        bMax = Math.max(bMax, projection);
      }
      if (aMax <= bMin + EPSILON || bMax <= aMin + EPSILON) return false;
    }
  }
  return true;
}

export function isConvexPolygon(points: Pt[]): boolean {
  let sign = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const c = points[(i + 2) % points.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) <= EPSILON) continue;
    const current = cross > 0 ? 1 : -1;
    if (sign === 0) sign = current;
    else if (sign !== current) return false;
  }
  return true;
}

function pointInTriangle(point: Pt, a: Pt, b: Pt, c: Pt): boolean {
  const d1 = (point.x - b.x) * (a.y - b.y) - (a.x - b.x) * (point.y - b.y);
  const d2 = (point.x - c.x) * (b.y - c.y) - (b.x - c.x) * (point.y - c.y);
  const d3 = (point.x - a.x) * (c.y - a.y) - (c.x - a.x) * (point.y - a.y);
  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNegative && hasPositive);
}

export function polygonTriangles(points: Pt[]): Pt[][] {
  if (points.length < 3) return [];
  if (points.length === 3) return [[...points]];
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    area += points[i].x * points[j].y - points[j].x * points[i].y;
  }
  const indices = points.map((_, index) => index);
  if (area < 0) indices.reverse();
  const triangles: Pt[][] = [];
  let guard = 0;
  while (indices.length > 3 && guard++ < 1000) {
    let clipped = false;
    for (let i = 0; i < indices.length; i++) {
      const prev = (i - 1 + indices.length) % indices.length;
      const next = (i + 1) % indices.length;
      const a = points[indices[prev]];
      const b = points[indices[i]];
      const c = points[indices[next]];
      const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (cross <= EPSILON) continue;
      let containsPoint = false;
      for (let j = 0; j < indices.length; j++) {
        if (j === prev || j === i || j === next) continue;
        if (pointInTriangle(points[indices[j]], a, b, c)) {
          containsPoint = true;
          break;
        }
      }
      if (containsPoint) continue;
      triangles.push([a, b, c]);
      indices.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break;
  }
  if (indices.length === 3) triangles.push([points[indices[0]], points[indices[1]], points[indices[2]]]);
  return triangles;
}

export function solidPolygonsIntersect(a: Pt[], b: Pt[]): boolean {
  if (isConvexPolygon(a) && isConvexPolygon(b)) return polygonsIntersect(a, b);
  const aTriangles = polygonTriangles(a);
  const bTriangles = polygonTriangles(b);
  return aTriangles.some(aTriangle => bTriangles.some(bTriangle => polygonsIntersect(aTriangle, bTriangle)));
}

export function polyBounds(points: Pt[]) {
  if (!points.length) throw new RangeError('Cannot find bounds of an empty polygon');
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

type RoomGrid = {
  x0: number;
  y0: number;
  cell: number;
  width: number;
  height: number;
  roomIndex: Int32Array;
  roomIds: string[];
};

export function buildRooms(floor: Pick<Floor, 'walls' | 'openings' | 'roomNames'>): { rooms: Room[]; grid: RoomGrid | null } {
  if (floor.walls.length === 0) return { rooms: [], grid: null };
  const margin = 0.6;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const wall of floor.walls) {
    const bounds = wallBounds(wall);
    minX = Math.min(minX, bounds.x);
    minY = Math.min(minY, bounds.y);
    maxX = Math.max(maxX, bounds.x + bounds.w);
    maxY = Math.max(maxY, bounds.y + bounds.h);
  }
  const x0 = minX - margin;
  const y0 = minY - margin;
  const spanX = maxX - minX + margin * 2;
  const spanY = maxY - minY + margin * 2;
  const cell = Math.max(0.05, spanX / 300, spanY / 300);
  const width = Math.ceil(spanX / cell);
  const height = Math.ceil(spanY / cell);
  const cellCount = width * height;
  const blocked = new Uint8Array(cellCount);
  const labels = new Int32Array(cellCount).fill(-3);
  const cellPoint = (x: number, y: number): Pt => ({ x: x0 + (x + 0.5) * cell, y: y0 + (y + 0.5) * cell });

  for (const wall of floor.walls) {
    const bounds = wallBounds(wall);
    const minCellX = Math.max(0, Math.floor((bounds.x - x0) / cell));
    const maxCellX = Math.min(width - 1, Math.ceil((bounds.x + bounds.w - x0) / cell));
    const minCellY = Math.max(0, Math.floor((bounds.y - y0) / cell));
    const maxCellY = Math.min(height - 1, Math.ceil((bounds.y + bounds.h - y0) / cell));
    for (let y = minCellY; y <= maxCellY; y++) {
      for (let x = minCellX; x <= maxCellX; x++) {
        if (distanceToWall(cellPoint(x, y), wall) <= wall.thickness / 2) blocked[y * width + x] = 1;
      }
    }
  }

  for (const opening of floor.openings) {
    const wall = floor.walls.find(candidate => candidate.id === opening.wallId);
    if (!wall || wall.kind === 'ext') continue;
    // Двери и купе — границы помещений: попоточные расчёты (ОВ, тепловая карта,
    // подписи) требуют отдельных комнат; v43 связывал комнаты через двери
    if (opening.type === 'door' || opening.type === 'slide') continue;
    const center = wallPointAt(wall, opening.offset);
    const bounds = wallBounds(wall);
    const halfWidth = opening.width / 2;
    const halfThickness = wall.thickness / 2 + cell;
    const extent = halfWidth + halfThickness;
    const minCellX = Math.max(0, Math.floor((Math.max(bounds.x, center.x - extent) - x0) / cell));
    const maxCellX = Math.min(width - 1, Math.ceil((Math.min(bounds.x + bounds.w, center.x + extent) - x0) / cell));
    const minCellY = Math.max(0, Math.floor((Math.max(bounds.y, center.y - extent) - y0) / cell));
    const maxCellY = Math.min(height - 1, Math.ceil((Math.min(bounds.y + bounds.h, center.y + extent) - y0) / cell));
    for (let y = minCellY; y <= maxCellY; y++) {
      for (let x = minCellX; x <= maxCellX; x++) {
        const index = y * width + x;
        const point = cellPoint(x, y);
        const projected = projectPointToWall(point, wall);
        if (Math.abs(projected.offset - opening.offset) <= halfWidth &&
          projected.distance <= halfThickness) blocked[index] = 0;
      }
    }
  }

  const queue = new Int32Array(cellCount);
  const flood = (seed: number, label: number) => {
    let head = 0;
    let tail = 0;
    let sumX = 0, sumY = 0;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    labels[seed] = label;
    queue[tail++] = seed;
    while (head < tail) {
      const index = queue[head++];
      const point = cellPoint(index % width, Math.floor(index / width));
      sumX += point.x;
      sumY += point.y;
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
      const x = index % width;
      const y = Math.floor(index / width);
      const visit = (next: number) => {
        if (!blocked[next] && labels[next] === -3) {
          labels[next] = label;
          queue[tail++] = next;
        }
      };
      if (x > 0) visit(index - 1);
      if (x < width - 1) visit(index + 1);
      if (y > 0) visit(index - width);
      if (y < height - 1) visit(index + width);
    }
    return {
      label,
      count: tail,
      centroid: { x: sumX / tail, y: sumY / tail },
      bbox: { x: minX - cell / 2, y: minY - cell / 2, w: maxX - minX + cell, h: maxY - minY + cell },
    };
  };

  const borderSeeds = new Set<number>();
  for (let x = 0; x < width; x++) {
    borderSeeds.add(x);
    borderSeeds.add((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    borderSeeds.add(y * width);
    borderSeeds.add(y * width + width - 1);
  }
  for (const seed of borderSeeds) {
    if (!blocked[seed] && labels[seed] === -3) flood(seed, -1);
  }

  const components: ReturnType<typeof flood>[] = [];
  let label = 0;
  for (let index = 0; index < cellCount; index++) {
    if (!blocked[index] && labels[index] === -3) {
      const component = flood(index, label++);
      if (component.count * cell * cell >= 0.45) components.push(component);
    }
  }
  components.sort((a, b) => b.count - a.count);
  const oldToNew = new Map(components.map((component, index) => [component.label, index]));
  const roomIndex = new Int32Array(cellCount).fill(-1);
  for (let i = 0; i < labels.length; i++) {
    const index = oldToNew.get(labels[i]);
    if (index !== undefined) roomIndex[i] = index;
  }
  const rooms = components.map((component, index): Room => {
    const key = `${Math.round(component.centroid.x * 2) / 2}_${Math.round(component.centroid.y * 2) / 2}`;
    return {
      id: `room-${index + 1}`,
      key,
      name: floor.roomNames[key] || `Помещение ${index + 1}`,
      area: component.count * cell * cell,
      centroid: component.centroid,
      bbox: component.bbox,
    };
  });
  return { rooms, grid: { x0, y0, cell, width, height, roomIndex, roomIds: rooms.map(room => room.id) } };
}

export function roomAt(grid: RoomGrid | null, x: number, y: number): string | null {
  if (!grid) return null;
  const ix = Math.floor((x - grid.x0) / grid.cell);
  const iy = Math.floor((y - grid.y0) / grid.cell);
  if (ix < 0 || iy < 0 || ix >= grid.width || iy >= grid.height) return null;
  const roomIndex = grid.roomIndex[iy * grid.width + ix];
  return roomIndex >= 0 ? grid.roomIds[roomIndex] : null;
}

export function isInsideFloor(grid: RoomGrid | null, rect: { x: number; y: number; w: number; h: number; rot: number }): boolean {
  const corners = rectPolygon(rect);
  const roomId = roomAt(grid, corners[0].x, corners[0].y);
  return roomId !== null && corners.every(point => roomAt(grid, point.x, point.y) === roomId);
}
