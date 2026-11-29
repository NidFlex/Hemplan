import type { Pt, RoutePoint } from './types';

function same(a: number, b: number) {
  return Math.abs(a - b) < 1e-6;
}

export function orthogonalizeRoute(points: RoutePoint[]): RoutePoint[] {
  const result: RoutePoint[] = [];
  points.forEach((point, index) => {
    if (index > 0) {
      const previous = points[index - 1];
      if (!same(previous.x, point.x) && !same(previous.y, point.y)) {
        const hasElevation = previous.z !== undefined || point.z !== undefined;
        result.push({
          x: point.x,
          y: previous.y,
          ...(hasElevation ? { z: ((previous.z ?? 0) + (point.z ?? 0)) / 2 } : {}),
        });
      }
    }
    result.push({ ...point });
  });
  return simplifyRoute(result);
}

export function simplifyRoute(points: RoutePoint[]): RoutePoint[] {
  const result = points.map(point => ({ ...point }));
  for (let index = result.length - 2; index > 0; index--) {
    const previous = result[index - 1];
    const current = result[index];
    const next = result[index + 1];
    const duplicate = (same(previous.x, current.x) && same(previous.y, current.y)) ||
      (same(next.x, current.x) && same(next.y, current.y));
    const collinear = (same(previous.x, current.x) && same(current.x, next.x)) ||
      (same(previous.y, current.y) && same(current.y, next.y));
    if (duplicate || collinear) result.splice(index, 1);
  }
  return result;
}

export function filletRoute(points: RoutePoint[], radius: number): RoutePoint[] {
  if (points.length < 3 || !Number.isFinite(radius) || radius <= 0) {
    return points.map(point => ({ ...point }));
  }

  const result = [{ ...points[0] }];
  for (let index = 1; index < points.length - 1; index++) {
    const previous = points[index - 1];
    const corner = points[index];
    const next = points[index + 1];
    const incomingX = corner.x - previous.x;
    const incomingY = corner.y - previous.y;
    const outgoingX = next.x - corner.x;
    const outgoingY = next.y - corner.y;
    const incomingLength = Math.hypot(incomingX, incomingY);
    const outgoingLength = Math.hypot(outgoingX, outgoingY);
    if (incomingLength < 1e-6 || outgoingLength < 1e-6) {
      result.push({ ...corner });
      continue;
    }

    const tangent = Math.min(radius, incomingLength / 2, outgoingLength / 2);
    const start = {
      x: corner.x - incomingX / incomingLength * tangent,
      y: corner.y - incomingY / incomingLength * tangent,
    };
    const end = {
      x: corner.x + outgoingX / outgoingLength * tangent,
      y: corner.y + outgoingY / outgoingLength * tangent,
    };
    result.push({ ...start, z: corner.z });
    for (let step = 1; step <= 4; step++) {
      const progress = step / 4;
      const startWeight = (1 - progress) ** 2;
      const cornerWeight = 2 * progress * (1 - progress);
      const endWeight = progress ** 2;
      result.push({
        x: startWeight * start.x + cornerWeight * corner.x + endWeight * end.x,
        y: startWeight * start.y + cornerWeight * corner.y + endWeight * end.y,
        z: corner.z,
      });
    }
  }
  result.push({ ...points[points.length - 1] });
  return result;
}

export function insertRoutePoint(
  points: RoutePoint[],
  segmentIndex: number,
  point: Pt,
): RoutePoint[] {
  if (segmentIndex < 0 || segmentIndex >= points.length - 1) return points;
  const start = points[segmentIndex];
  const end = points[segmentIndex + 1];
  const next = points.map(value => ({ ...value }));
  next.splice(segmentIndex + 1, 0, {
    ...point,
    z: ((start.z ?? 0) + (end.z ?? 0)) / 2,
  });
  return orthogonalizeRoute(next);
}

export function prepareRouteSegment(
  route: RoutePoint[],
  segmentIndex: number,
  horizontal: boolean,
): { points: RoutePoint[]; index: number } {
  const points = route.map(point => ({ ...point }));
  let index = segmentIndex;
  if (index < 0 || index >= points.length - 1) return { points, index };

  if (index + 2 < points.length) {
    const next = points[index + 2];
    const end = points[index + 1];
    if (horizontal ? same(next.y, end.y) : same(next.x, end.x)) {
      points.splice(index + 2, 0, { ...end });
    }
  }
  if (index > 0) {
    const previous = points[index - 1];
    const start = points[index];
    if (horizontal ? same(previous.y, start.y) : same(previous.x, start.x)) {
      points.splice(index, 0, { ...start });
      index++;
    }
  }
  if (index === 0) {
    points.unshift({ ...points[0] });
    index++;
  }
  if (index + 1 === points.length - 1) {
    points.push({ ...points[index + 1] });
  }
  return { points, index };
}

export function moveRouteVertex(points: RoutePoint[], index: number, position: Pt): RoutePoint[] {
  if (index <= 0 || index >= points.length - 1) return points;
  const next = points.map(point => ({ ...point }));
  next[index].x = position.x;
  next[index].y = position.y;
  return orthogonalizeRoute(next);
}

export function moveRouteSegment(
  points: RoutePoint[],
  index: number,
  horizontal: boolean,
  delta: number,
): RoutePoint[] {
  if (index < 0 || index >= points.length - 1) return points;
  const next = points.map(point => ({ ...point }));
  if (horizontal) {
    next[index].y += delta;
    next[index + 1].y += delta;
  } else {
    next[index].x += delta;
    next[index + 1].x += delta;
  }
  return orthogonalizeRoute(next);
}
