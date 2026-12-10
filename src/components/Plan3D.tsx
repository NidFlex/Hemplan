import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildCabinetParts, normalizeCabinetModule } from '../domain/cabinet';
import { buildItemParts } from '../domain/item-models';
import { buildRooms, itemPolygon, wallFrame, wallFrameAt, wallPointAt, wallRenderSegments } from '../domain/geometry';
import { linkColor } from '../domain/network';
import { findTrunkTap } from '../domain/trunks';
import type { Circuit, Floor, Pt } from '../domain/types';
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

type Scene3DSettings = {
  scale: number;
  rotation: number;
  tilt: number;
  wallHeight: number;
  cutaway: number;
  glow: number;
  flowSpeed: number;
  trunkThickness: number;
  quality: string;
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
    glow: Number(settings['scene3d.glow'] ?? 55),
    flowSpeed: Number(settings['scene3d.flowSpeed'] ?? 1),
    trunkThickness: Number(settings['scene3d.trunkThickness'] ?? 2),
    quality: String(settings['scene3d.quality'] ?? 'balanced'),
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

const colors = {
  floor: '#172233',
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

const roundKinds = new Set(['stool', 'plant', 'lamp', 'robot', 'alice', 'coffee', 'bidet', 'charger']);
// Встраиваемая техника: утапливается в столешницу/корпус заподлицо, а не стоит башней.
const builtInKinds = new Set(['sink', 'cooktop', 'oven', 'dw', 'mw', 'hob']);

function itemColor(kind: string) {
  if (['fridge', 'washer', 'dw', 'oven', 'boiler', 'mw'].includes(kind)) return colors.appliance;
  if (['sink', 'basin', 'wc', 'tub', 'shower'].includes(kind)) return '#56aebe';
  if (kind === 'solid') return '#9b6bff';
  return colors.furniture;
}

function boundsOf(walls: Floor['walls']) {
  const points = walls.flatMap(wall => [wall.a, wall.b]);
  if (!points.length) return { x: 0, y: 0, width: 8, height: 6 };
  const xs = points.map(point => point.x);
  const ys = points.map(point => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x: x - 0.3, y: y - 0.3, width: Math.max(...xs) - x + 0.6, height: Math.max(...ys) - y + 0.6 };
}

// План (x, y) → three (x, высота, y): экструзия формы в плоскости XY с поворотом.
function extrudePlan(points: Pt[], bottom: number, top: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(points.map(point => new THREE.Vector2(point.x, -point.y)));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.005, top - bottom), bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bottom, 0);
  return geometry;
}

function labelSprite(text: string, sub: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const context = canvas.getContext('2d')!;
  context.textAlign = 'center';
  context.font = '600 30px system-ui, sans-serif';
  context.fillStyle = '#d3deeb';
  context.fillText(text, 128, 38);
  context.font = '22px monospace';
  context.fillStyle = '#8797ad';
  context.fillText(sub, 128, 72);
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.2, 0.82, 1);
  return sprite;
}

export default function Plan3D({
  floor, circuits, selected, routeHeight, settings, onSelect,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const worldRef = useRef<THREE.Group | null>(null);
  const wallGroupsRef = useRef<Array<{ group: THREE.Group; nx: number; ny: number; kind: string; cx: number; cy: number }>>([]);
  const walkRef = useRef({ active: false, x: 0, y: 0, yaw: 35, pitch: 8 });
  const [walkMode, setWalkMode] = useState(false);
  walkRef.current.active = walkMode;

  const scene3d = useMemo(() => readScene3D(settings), [settings]);
  const scene3dRef = useRef(scene3d);
  scene3dRef.current = scene3d;
  const bounds = useMemo(() => boundsOf(floor.walls), [floor.walls]);
  const center = useMemo(() => ({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }), [bounds]);
  const rooms = useMemo(() => buildRooms({ walls: floor.walls, openings: floor.openings, roomNames: floor.roomNames }).rooms, [floor.walls, floor.openings, floor.roomNames]);

  // Инициализация WebGL-рендера, света, орбиты и цикла отрисовки (один раз).
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b121e');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 200);
    cameraRef.current = camera;

    const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x0b121e, 1.0);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(12, 22, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -20;
    sun.shadow.camera.right = 20;
    sun.shadow.camera.top = 20;
    sun.shadow.camera.bottom = -20;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minDistance = 1;
    controls.maxDistance = 60;
    controlsRef.current = controls;

    const world = new THREE.Group();
    scene.add(world);
    worldRef.current = world;

    const resize = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    // Прогулка: обзор тягой, шаг WASD/колесо; орбита иначе через OrbitControls.
    let dragging = false;
    let downX = 0;
    let downY = 0;
    let moved = false;
    const dom = renderer.domElement;
    const onDown = (event: PointerEvent) => {
      dragging = true;
      moved = false;
      downX = event.clientX;
      downY = event.clientY;
      dom.setPointerCapture(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - downX;
      const dy = event.clientY - downY;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      if (!walkRef.current.active) return;
      if (event.shiftKey) {
        const yaw = walkRef.current.yaw * Math.PI / 180;
        walkRef.current.x += Math.sin(yaw) * -dy * 0.01 + Math.cos(yaw) * dx * 0.01;
        walkRef.current.y += Math.cos(yaw) * -dy * 0.01 - Math.sin(yaw) * dx * 0.01;
      } else {
        walkRef.current.yaw += dx * 0.3;
        walkRef.current.pitch = Math.max(-30, Math.min(60, walkRef.current.pitch + dy * 0.2));
      }
      downX = event.clientX;
      downY = event.clientY;
    };
    const onUp = (event: PointerEvent) => {
      dragging = false;
      if (moved) return;
      const rect = dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(world.children, true);
      for (const hit of hits) {
        let object: THREE.Object3D | null = hit.object;
        while (object && !object.userData.selection) object = object.parent;
        if (object?.userData.selection) {
          onSelect(object.userData.selection as Selection);
          return;
        }
      }
      onSelect(null);
    };
    const onWheel = (event: WheelEvent) => {
      if (!walkRef.current.active) return;
      event.preventDefault();
      const yaw = walkRef.current.yaw * Math.PI / 180;
      const step = -event.deltaY * 0.003;
      walkRef.current.x += Math.sin(yaw) * step;
      walkRef.current.y += Math.cos(yaw) * step;
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      if (!walkRef.current.active) return;
      const step = event.shiftKey ? 0.5 : 0.15;
      const yaw = walkRef.current.yaw * Math.PI / 180;
      const forward = { x: Math.sin(yaw), y: Math.cos(yaw) };
      const right = { x: Math.cos(yaw), y: -Math.sin(yaw) };
      if (event.code === 'KeyW') { event.preventDefault(); walkRef.current.x += forward.x * step; walkRef.current.y += forward.y * step; }
      else if (event.code === 'KeyS') { event.preventDefault(); walkRef.current.x -= forward.x * step; walkRef.current.y -= forward.y * step; }
      else if (event.code === 'KeyA') { event.preventDefault(); walkRef.current.x -= right.x * step; walkRef.current.y -= right.y * step; }
      else if (event.code === 'KeyD') { event.preventDefault(); walkRef.current.x += right.x * step; walkRef.current.y += right.y * step; }
      else if (event.key === 'Escape') setWalkMode(false);
    };
    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);

    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const walk = walkRef.current;
      controls.enabled = !walk.active;
      if (walk.active) {
        camera.position.set(walk.x, 1.6, walk.y);
        const yaw = walk.yaw * Math.PI / 180;
        const pitch = walk.pitch * Math.PI / 180;
        camera.lookAt(
          walk.x + Math.sin(yaw) * Math.cos(pitch),
          1.6 - Math.sin(pitch),
          walk.y + Math.cos(yaw) * Math.cos(pitch),
        );
      } else {
        controls.update();
      }
      // «Кукольный домик»: ближние к камере стены срезаются, мебель видна.
      for (const entry of wallGroupsRef.current) {
        const dx = camera.position.x - entry.cx;
        const dz = camera.position.z - entry.cy;
        const length = Math.hypot(dx, dz) || 1;
        const facing = (entry.nx * dx + entry.ny * dz) / length;
        const cut = scene3dRef.current.cutaway;
        entry.group.scale.y = cut > 0 && facing > 0.2
          ? (entry.kind === 'ext' ? Math.max(0.2, 1 - cut / 100) : 0.15)
          : 1;
      }
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      controls.dispose();
      renderer.dispose();
      container.removeChild(renderer.domElement);
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      worldRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Начальная позиция камеры при смене этажа / сбросе настроек.
  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const span = Math.max(bounds.width, bounds.height, 5);
    const distance = (span * 1.5) / (scene3d.scale / 100);
    const azimuth = scene3d.rotation * Math.PI / 180;
    const polar = (90 - scene3d.tilt) * Math.PI / 180;
    controls.target.set(center.x, 0.8, center.y);
    camera.position.set(
      center.x + distance * Math.sin(polar) * Math.sin(azimuth),
      0.8 + distance * Math.cos(polar),
      center.y + distance * Math.sin(polar) * Math.cos(azimuth),
    );
    walkRef.current.x = center.x;
    walkRef.current.y = center.y;
    walkRef.current.yaw = scene3d.rotation;
    controls.update();
  }, [bounds, center, floor.id, scene3d.scale, scene3d.rotation, scene3d.tilt]);

  // Тени / качество из настроек.
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.shadowMap.enabled = scene3d.shadows;
    renderer.setPixelRatio(scene3d.quality === 'fast' ? 1 : Math.min(2, window.devicePixelRatio || 1));
  }, [scene3d.shadows, scene3d.quality]);

  // Пересборка meshes сцены при изменении плана/настроек/выделения.
  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    while (world.children.length) {
      const child = world.children[0];
      world.remove(child);
      child.traverse(object => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach(entry => entry.dispose());
        else material?.dispose();
      });
    }
    wallGroupsRef.current = [];
    const pick = (object: THREE.Object3D, selection: Exclude<Selection, null>) => {
      object.userData.selection = selection;
    };

    // Пол
    const floorMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(bounds.width + 2, bounds.height + 2),
      new THREE.MeshStandardMaterial({ color: colors.floor, roughness: 1 }),
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(center.x, -0.02, center.y);
    floorMesh.receiveShadow = true;
    world.add(floorMesh);

    if (scene3d.grid) {
      const grid = new THREE.GridHelper(Math.max(bounds.width, bounds.height) + 2, Math.round(Math.max(bounds.width, bounds.height) + 2), 0x34445a, 0x243247);
      grid.position.set(center.x, 0.0, center.y);
      (grid.material as THREE.Material).transparent = true;
      (grid.material as THREE.Material).opacity = 0.35;
      world.add(grid);
    }

    // Стены с митрованными стыками и проёмами (буфер глубины сам разруливает порядок).
    for (const wall of floor.walls) {
      const frame = wallFrame(wall);
      const middle = wallFrameAt(wall, frame.length / 2);
      const group = new THREE.Group();
      const wallOpenings = floor.openings
        .filter(opening => opening.wallId === wall.id)
        .map(opening => ({
          opening,
          start: Math.max(0, opening.offset - opening.width / 2),
          end: Math.min(frame.length, opening.offset + opening.width / 2),
        }))
        .filter(entry => entry.end > entry.start);
      const materialColors: Record<string, string> = {
        concrete: colors.exterior, brick: '#a26d61', block: '#9eacbd',
        gypsum: colors.interior, wood: '#a8753d', glass: colors.glass, other: colors.interior,
      };
      const wallColor = wall.material ? materialColors[wall.material] ?? colors.interior : wall.kind === 'ext' ? colors.exterior : colors.interior;
      const material = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.9, wireframe: scene3d.wireframe });
      const segments = wallRenderSegments(wall, floor.walls, wallOpenings.flatMap(entry => [entry.start, entry.end]), 1.2);
      for (const segment of segments) {
        const midpoint = (segment.from + segment.to) / 2;
        const active = wallOpenings.find(entry => midpoint > entry.start && midpoint < entry.end)?.opening;
        const add = (bottom: number, top: number) => {
          if (top - bottom <= 0.005) return;
          const mesh = new THREE.Mesh(extrudePlan(segment.polygon, bottom, top), material);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          pick(mesh, { kind: 'wall', id: wall.id });
          group.add(mesh);
        };
        if (!active) {
          add(0, scene3d.wallHeight);
        } else {
          const openingTop = Math.min(scene3d.wallHeight, active.sill + active.height);
          const sill = active.type === 'window' ? Math.min(scene3d.wallHeight, active.sill) : 0;
          add(0, sill);
          add(openingTop, scene3d.wallHeight);
          if (active.type === 'window' || active.type === 'glass') {
            const glass = new THREE.Mesh(
              extrudePlan(segment.polygon, sill, openingTop),
              new THREE.MeshStandardMaterial({ color: colors.glass, transparent: true, opacity: 0.35, roughness: 0.2 }),
            );
            pick(glass, { kind: 'opening', id: active.id });
            group.add(glass);
          }
        }
      }
      world.add(group);
      const midPoint = wallPointAt(wall, frame.length / 2);
      wallGroupsRef.current.push({ group, nx: middle.nx, ny: middle.ny, kind: wall.kind, cx: midPoint.x, cy: midPoint.y });
    }

    // Мебель
    if (scene3d.furniture) {
      for (const item of floor.items) {
        const group = new THREE.Group();
        group.position.set(item.x + item.w / 2, 0, item.y + item.h / 2);
        group.rotation.y = -item.rot * Math.PI / 180;
        const baseColor = item.color ?? itemColor(item.kind);
        // Встраиваемая техника утапливается в.host заподлицо: верх на уровне
        // столешницы (+микро-выступ чтобы не сливаться), тело внутри корпуса.
        const host = item.hostId ? floor.items.find(candidate => candidate.id === item.hostId) : undefined;
        const recessed = Boolean(host && builtInKinds.has(item.kind));
        const ownHeight = Math.max(0.03, item.z1 - item.z0);
        const renderItem = recessed && host
          ? { ...item, z0: Math.max(0, host.z1 - ownHeight), z1: host.z1 + 0.004 }
          : item;
        const addBox = (x: number, y: number, w: number, d: number, z0: number, z1: number, color: string) => {
          const height = Math.max(0.01, z1 - z0);
          const geometry = roundKinds.has(item.kind)
            ? new THREE.CylinderGeometry(w / 2, w / 2, height, 24)
            : new THREE.BoxGeometry(w, height, d);
          const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.7, wireframe: scene3d.wireframe }));
          if (roundKinds.has(item.kind)) mesh.scale.z = d / Math.max(0.01, w);
          mesh.position.set(x + w / 2 - item.w / 2, z0 + height / 2, y + d / 2 - item.h / 2);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          pick(mesh, { kind: 'item', id: item.id });
          group.add(mesh);
        };
        const hostedBuiltIn = floor.items.filter(candidate => candidate.hostId === item.id && builtInKinds.has(candidate.kind));
        if (item.kind === 'counter' && hostedBuiltIn.length) {
          // Столешница с вырезами под встраиваемую технику.
          const shape = new THREE.Shape([
            new THREE.Vector2(0, 0), new THREE.Vector2(item.w, 0),
            new THREE.Vector2(item.w, -item.h), new THREE.Vector2(0, -item.h),
          ]);
          for (const child of hostedBuiltIn) {
            const hx = child.x - item.x;
            const hy = child.y - item.y;
            shape.holes.push(new THREE.Path([
              new THREE.Vector2(hx, -hy), new THREE.Vector2(hx + child.w, -hy),
              new THREE.Vector2(hx + child.w, -(hy + child.h)), new THREE.Vector2(hx, -(hy + child.h)),
            ]));
          }
          const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false });
          geometry.rotateX(-Math.PI / 2);
          geometry.translate(0, item.z1 - 0.05, 0);
          const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.7 }));
          mesh.position.set(-item.w / 2, 0, -item.h / 2);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          pick(mesh, { kind: 'item', id: item.id });
          group.add(mesh);
        } else if (item.kind === 'module') {
          const module = normalizeCabinetModule(item.module);
          const parts = module ? buildCabinetParts(module) : [];
          if (parts.length) {
            for (const part of parts) {
              // Столешница со свесом не должна выходить за габарит 2D-плана.
              const px = part.kind === 'tabletop' ? Math.max(0, part.x) : part.x;
              const py = part.kind === 'tabletop' ? Math.max(0, part.y) : part.y;
              const pw = part.kind === 'tabletop' ? Math.min(part.w, item.w - px) : part.w;
              const pd = part.kind === 'tabletop' ? Math.min(part.d, item.h - py) : part.d;
              addBox(px, py, pw, pd, part.z0, part.z1, part.color);
            }
          } else {
            // Страховка: модуль без деталей всё равно виден как корпус.
            addBox(0, 0, item.w, item.h, item.z0, Math.max(item.z0 + 0.03, item.z1), baseColor);
          }
        } else if (item.poly && item.poly.length >= 3) {
          const mesh = new THREE.Mesh(
            extrudePlan(itemPolygon(item), renderItem.z0, Math.max(renderItem.z0 + 0.03, renderItem.z1)),
            new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.7 }),
          );
          mesh.position.set(-item.w / 2, 0, -item.h / 2);
          mesh.castShadow = true;
          pick(mesh, { kind: 'item', id: item.id });
          group.add(mesh);
        } else {
          for (const part of buildItemParts(renderItem, baseColor)) addBox(part.x, part.y, part.w, part.d, part.z0, part.z1, part.color);
        }
        // Узнаваемые детали: чтобы по форме было понятно, что за объект.
        const dz0 = renderItem.z0;
        const dz1 = Math.max(dz0 + 0.03, renderItem.z1);
        const dh = dz1 - dz0;
        const minSide = Math.min(item.w, item.h);
        const addMesh = (geometry: THREE.BufferGeometry, color: string, cx: number, cy: number, cz: number) => {
          const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
          mesh.position.set(cx - item.w / 2, cz, cy - item.h / 2);
          mesh.castShadow = true;
          pick(mesh, { kind: 'item', id: item.id });
          group.add(mesh);
          return mesh;
        };
        switch (item.kind) {
          case 'cooktop':
            for (const [fx, fy] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) {
              addMesh(new THREE.CylinderGeometry(minSide * 0.15, minSide * 0.15, 0.012, 20), '#20242c', item.w * fx, item.h * fy, dz1 + 0.006);
            }
            break;
          case 'sink':
            addBox(item.w * 0.14, item.h * 0.16, item.w * 0.72, item.h * 0.6, dz1 - 0.07, dz1 - 0.015, '#2a3140');
            addMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 10), '#cfd6e0', item.w * 0.5, item.h * 0.08, dz1 + 0.1);
            break;
          case 'washer':
          case 'dryer': {
            const door = addMesh(new THREE.CylinderGeometry(minSide * 0.28, minSide * 0.28, 0.02, 24), '#1b202b', item.w / 2, 0, dz0 + dh * 0.55);
            door.rotation.x = Math.PI / 2;
            break;
          }
          case 'oven':
          case 'mw':
          case 'dw':
            addBox(item.w * 0.12, -0.012, item.w * 0.76, 0.02, dz0 + dh * 0.25, dz0 + dh * 0.75, '#1b202b');
            addBox(item.w * 0.12, -0.024, item.w * 0.76, 0.02, dz0 + dh * 0.8, dz0 + dh * 0.86, '#cfd6e0');
            break;
          case 'fridge':
            addBox(item.w / 2 - 0.01, -0.012, 0.02, 0.02, dz0 + 0.05, dz1 - 0.05, '#5b6472');
            addBox(item.w * 0.42, -0.024, 0.03, 0.02, dz0 + dh * 0.3, dz0 + dh * 0.55, '#cfd6e0');
            addBox(item.w * 0.55, -0.024, 0.03, 0.02, dz0 + dh * 0.3, dz0 + dh * 0.55, '#cfd6e0');
            break;
          case 'tvset':
          case 'screen':
            addBox(item.w * 0.06, -0.012, item.w * 0.88, 0.02, dz0 + dh * 0.12, dz0 + dh * 0.88, '#0e1420');
            break;
          case 'bed':
          case 'mattress':
            addBox(item.w * 0.08, item.h - 0.42, item.w * 0.36, 0.3, dz1, dz1 + 0.09, '#e8eef5');
            addBox(item.w * 0.56, item.h - 0.42, item.w * 0.36, 0.3, dz1, dz1 + 0.09, '#e8eef5');
            break;
          case 'plant':
            addMesh(new THREE.SphereGeometry(minSide * 0.3, 16, 12), '#3f7d4a', item.w / 2, item.h / 2, dz1);
            break;
          case 'lamp':
            addMesh(new THREE.CylinderGeometry(0.015, 0.015, dh, 8), '#8a8f98', item.w / 2, item.h / 2, dz0 + dh / 2);
            addMesh(new THREE.ConeGeometry(minSide * 0.32, 0.24, 20), '#e8d9a0', item.w / 2, item.h / 2, dz1 - 0.1);
            break;
          case 'wardrobe':
          case 'cab':
            addBox(item.w * 0.46, -0.012, 0.02, 0.02, dz0 + dh * 0.45, dz0 + dh * 0.55, '#cfd6e0');
            addBox(item.w * 0.52, -0.012, 0.02, 0.02, dz0 + dh * 0.45, dz0 + dh * 0.55, '#cfd6e0');
            break;
          case 'wc':
            addMesh(new THREE.CylinderGeometry(minSide * 0.3, minSide * 0.3, 0.04, 20), '#f2f5f8', item.w / 2, item.h * 0.62, dz0 + dh * 0.42);
            break;
          case 'tub':
            addBox(0.1, 0.1, item.w - 0.2, item.h - 0.2, dz1 - 0.1, dz1 - 0.04, '#43b9d1');
            break;
          case 'chair':
            addBox(0, 0, item.w, 0.06, dz0 + dh * 0.5, dz1, '#96703f');
            break;
          default:
            break;
        }
        if (selected?.kind === 'item' && selected.id === item.id) {
          const box = new THREE.BoxHelper(group, new THREE.Color(colors.selected));
          world.add(box);
        }
        world.add(group);
      }
    }

    // Инженерные трассы и узлы
    const addLine = (points: Array<Pt & { z: number }>, color: string, dashed = false) => {
      if (points.length < 2) return;
      const geometry = new THREE.BufferGeometry().setFromPoints(points.map(point => new THREE.Vector3(point.x, point.z, point.y)));
      const material = dashed
        ? new THREE.LineDashedMaterial({ color, dashSize: 0.12, gapSize: 0.08 })
        : new THREE.LineBasicMaterial({ color });
      const line = new THREE.Line(geometry, material);
      if (dashed) line.computeLineDistances();
      world.add(line);
    };
    const trunkHeight = (trunkId: string) => {
      const trunk = floor.trunks.find(candidate => candidate.id === trunkId);
      if (!trunk) return routeHeight - 0.08;
      return typeof trunk.level === 'number' ? trunk.level
        : trunk.level === 'ceil' ? routeHeight - 0.08
          : trunk.level === 'wall' ? routeHeight * 0.68 : 0.12;
    };
    if (scene3d.electrical) {
      for (const link of floor.links) {
        const start = floor.nodes.find(node => node.id === link.fromId);
        const end = floor.nodes.find(node => node.id === link.toId);
        if (!start || !end) continue;
        const color = linkColor(circuits.find(candidate => candidate.id === link.circuitId)?.kind, link.role);
        const tap = findTrunkTap(end, end.id, 'elec', floor.trunks);
        const points = tap
          ? [{ x: end.x, y: end.y, z: end.h }, { ...tap.point, z: trunkHeight(tap.trunkId) }]
          : [{ x: start.x, y: start.y, z: start.h }, ...link.waypoints.map(point => ({ ...point, z: Math.max(start.h, end.h, 2.1) })), { x: end.x, y: end.y, z: end.h }];
        addLine(points, color);
      }
      for (const node of floor.nodes) {
        const color = node.kind === 'panel' ? '#ffac57' : node.kind === 'jbox' ? '#a777ff' : '#5d8fff';
        const mesh = new THREE.Mesh(
          node.kind === 'panel' || node.kind === 'jbox' ? new THREE.BoxGeometry(0.12, 0.12, 0.12) : new THREE.SphereGeometry(0.06, 12, 12),
          new THREE.MeshBasicMaterial({ color }),
        );
        mesh.position.set(node.x, node.h, node.y);
        pick(mesh, { kind: 'node', id: node.id });
        world.add(mesh);
      }
    }
    if (scene3d.water || scene3d.drain) {
      for (const node of floor.waterNodes) {
        const tap = findTrunkTap(node, node.id, 'water', floor.trunks);
        const route = tap
          ? [{ x: node.x, y: node.y, z: node.h }, { ...tap.point, z: trunkHeight(tap.trunkId) }]
          : [{ ...floor.collector, z: floor.collector.h }, { x: node.x, y: node.y, z: node.h }];
        if (scene3d.water && node.cold) addLine(route, colors.water);
        if (scene3d.water && node.hot) addLine(route, colors.hotWater, true);
        if (scene3d.drain && node.drainDia > 0) addLine([{ x: node.x, y: node.y, z: node.h }, { ...floor.riser, z: 0.05 }], colors.drain, true);
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), new THREE.MeshBasicMaterial({ color: colors.water }));
        mesh.position.set(node.x, node.h, node.y);
        pick(mesh, { kind: 'water', id: node.id });
        world.add(mesh);
      }
    }
    if (scene3d.ventilation) {
      for (const shaft of floor.shafts) {
        const size = Math.max(0.18, Math.sqrt(shaft.area));
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, routeHeight, size), new THREE.MeshStandardMaterial({ color: colors.shaft, roughness: 0.6 }));
        mesh.position.set(shaft.x, routeHeight / 2, shaft.y);
        mesh.castShadow = true;
        pick(mesh, { kind: 'shaft', id: shaft.id });
        world.add(mesh);
      }
      for (const node of floor.ventNodes) {
        const shaft = node.shaftId ? floor.shafts.find(candidate => candidate.id === node.shaftId) : undefined;
        if (shaft) addLine([{ x: node.x, y: node.y, z: node.h }, { x: shaft.x, y: shaft.y, z: node.h }, { x: shaft.x, y: shaft.y, z: 0.05 }], colors.ventilation);
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), new THREE.MeshBasicMaterial({ color: colors.ventilation }));
        mesh.position.set(node.x, node.h, node.y);
        pick(mesh, { kind: 'vent', id: node.id });
        world.add(mesh);
      }
    }
    for (const trunk of floor.trunks) {
      if (trunk.waypoints.length < 2) continue;
      if (trunk.system === 'elec' && !scene3d.electrical) continue;
      if (trunk.system === 'water' && !scene3d.water) continue;
      if (trunk.system === 'drain' && !scene3d.drain) continue;
      if (trunk.system === 'vent' && !scene3d.ventilation) continue;
      const color = trunk.system === 'water' ? colors.water : trunk.system === 'vent' ? colors.ventilation : colors.electrical;
      addLine(trunk.waypoints.map(point => ({ ...point, z: trunkHeight(trunk.id) })), color);
    }

    // Подписи помещений
    if (scene3d.dimensions) {
      for (const room of rooms) {
        const sprite = labelSprite(room.name, `${room.bbox.w.toFixed(2)} × ${room.bbox.h.toFixed(2)} м · ${room.area.toFixed(1)} м²`);
        sprite.position.set(room.centroid.x, 0.05, room.centroid.y);
        world.add(sprite);
      }
    }
  }, [floor, circuits, scene3d, routeHeight, selected, rooms, bounds, center]);

  function setView(preset: 'top' | 'iso') {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    setWalkMode(false);
    const span = Math.max(bounds.width, bounds.height, 5);
    const distance = (span * 1.5) / (scene3d.scale / 100);
    controls.target.set(center.x, 0.8, center.y);
    if (preset === 'top') {
      camera.position.set(center.x, distance, center.y + 0.01);
    } else {
      const azimuth = scene3d.rotation * Math.PI / 180;
      const polar = (90 - scene3d.tilt) * Math.PI / 180;
      camera.position.set(
        center.x + distance * Math.sin(polar) * Math.sin(azimuth),
        0.8 + distance * Math.cos(polar),
        center.y + distance * Math.sin(polar) * Math.cos(azimuth),
      );
    }
    controls.update();
  }

  return (
    <div className="plan-3d-editor">
      <div className="plan-3d-toolbar">
        <button
          type="button"
          aria-pressed={walkMode}
          title="Переключить орбиту и прогулку по помещениям от первого лица"
          onClick={() => setWalkMode(current => !current)}
        >{walkMode ? '🚶 Прогулка' : '🛰 Орбита'}</button>
        <button type="button" title="Вид сверху (план)" onClick={() => setView('top')}>Сверху</button>
        <button type="button" title="Изометрический вид 3/4" onClick={() => setView('iso')}>3/4</button>
        <span>
          {walkMode
            ? 'WASD — шаг · Shift — быстрее · тяга — обзор · Shift+тяга — шаг · колесо — вперёд/назад · Esc — орбита'
            : `Масштаб ${scene3d.scale}% · Поворот ${scene3d.rotation}° · Наклон ${scene3d.tilt}° · Высота стен ${scene3d.wallHeight.toFixed(2)} м`}
        </span>
        <span>{walkMode ? 'Клик — выбор объекта' : 'Тяга — орбита · Shift+тяга / ПКМ — панорама · колесо — масштаб'}</span>
      </div>
      <div ref={containerRef} className="plan-3d-canvas" aria-label={`3D-модель: ${floor.name}`} />
      <div className="plan-footer">
        {selected ? <span>Выбран объект · детализация и перемещение доступны в плане 2D</span> : <span>Перетаскивайте для вращения модели · кликните объект для выбора</span>}
      </div>
    </div>
  );
}
