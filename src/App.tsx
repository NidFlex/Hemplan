import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { useStore, type Tool } from './state/store';
import { usePresentationStore } from './state/presentation';
import { usePresentationRouting } from './state/usePresentationRouting';
import { playFeedback, setMuted } from './domain/audio-feedback';
import { useThemeStore } from './state/themeStore';
import { THEMES, type ThemeId } from './domain/theme';
import HelpOverlay from './components/HelpOverlay';
import ObjectConstructor from './components/ObjectConstructor';
import NewProjectWizard from './components/NewProjectWizard';
import CoachTour from './components/CoachTour';
import InteractiveTutorial from './components/InteractiveTutorial';
import CommandPalette, { type Command } from './components/CommandPalette';
import CutListDialog from './components/CutListDialog';
import { moduleFromItem } from './domain/cutlist';
import { cabinetCatalogEntry, type CabinetModule } from './domain/cabinet';
import Plan2D from './components/Plan2D';
// Perf (§6): three/fiber/drei вынесены в отдельный чанк — 3D-сцена грузится
// лениво, только когда пользователь переключается на вид '3d' (по умолчанию 2D).
const Scene3D = lazy(() => import('./components/Scene3D'));
import CatalogPanel from './components/CatalogPanel';
import ControlPanel from './components/ControlPanel';
import StatusBar from './components/StatusBar';
import BoardPanel from './components/BoardPanel';
import EstimatePanel from './components/EstimatePanel';
import FinishPanel from './components/FinishPanel';
import SpecificationPanel from './components/SpecificationPanel';
import { planFinishes, readFinishAssignments, assignFinishMaterial as assignFinishMaterialDomain, type FinishSurface } from './domain/materials';
import PrintableEngineeringSheet from './components/PrintableEngineeringSheet';
import PresentationOverlay from './components/PresentationOverlay';
import { auditProject, type AuditFinding } from './domain/audit';
import { buildSpecification, calculateProjectEstimate, type ProjectEstimate, type SpecificationRow } from './domain/commercial';
import { buildRooms, clampOpeningOffset, wallFrame } from './domain/geometry';
import { resolveItemMove } from './domain/placement';
import { clampOpeningsToWalls, translateWallConnected } from './domain/wall-editing';
import { defaultDoorEntry } from './domain/catalog';
import { calculateElectrical, type ElectricalCalculation } from './domain/electrical';
import { getProjectVariantSavedAt } from './domain/project-workflows';
import { createPrintSheetData, printablePlanSvg, type PrintSystem } from './domain/print-sheets';
import { calculateWater, type WaterCalculation } from './domain/water';
import { calculateVentilation, type VentilationCalculation } from './domain/ventilation';
import type { Item, Project } from './domain/types';
import './App.css';
// Оболочки и фулскрин-компоновка (ТЗ §4) — после App.css, чтобы
// переопределить компоновку, не трогая визуальный язык панелей.
import './styles/shells.css';

type WorkspaceSection = 'plan' | 'floors' | 'settings' | 'electrical' | 'board' | 'specification' | 'estimate' | 'water' | 'ventilation' | 'audit';

const workspaceSections: Array<{ id: WorkspaceSection; title: string; shortTitle: string }> = [
  { id: 'plan', title: 'План и трассы', shortTitle: 'План' },
  { id: 'floors', title: 'Этажи и варианты', shortTitle: 'Этажи' },
  { id: 'settings', title: 'Инженерные настройки', shortTitle: 'Настройки' },
  { id: 'electrical', title: 'Электроснабжение', shortTitle: 'ЭМ' },
  { id: 'board', title: 'Щиток', shortTitle: 'Щиток' },
  { id: 'specification', title: 'Спецификация', shortTitle: 'Спецификация' },
  { id: 'estimate', title: 'Смета', shortTitle: 'Смета' },
  { id: 'water', title: 'Водоснабжение и слив', shortTitle: 'ВК' },
  { id: 'ventilation', title: 'Вентиляция', shortTitle: 'ОВ' },
  { id: 'audit', title: 'Аудит проекта', shortTitle: 'Аудит' },
];

const gridSteps = [
  { value: 0.01, label: '1 см' },
  { value: 0.05, label: '5 см' },
  { value: 0.1, label: '10 см' },
  { value: 0, label: 'Свободно' },
];

function settingNumber(settings: Project['settings'], key: string, legacyKey: string, fallback: number): number {
  const value = settings[key] ?? settings[legacyKey];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function settingFlag(settings: Project['settings'], key: string, legacyKey: string, fallback: boolean): boolean {
  const value = settings[key] ?? settings[legacyKey];
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === 0) return value === 1;
  return fallback;
}

function SettingsRange({
  label, value, min, max, step = 1, format, onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="settings-control">
      <span>{label}<strong>{format(value)}</strong></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={event => onChange(Number(event.target.value))} />
    </label>
  );
}

function downloadProject(project: Project) {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${project.name || 'hemplan'}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function ToolIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    cursor: 'M2 1 L10 6 L6 7 L5 11 Z',
    trash: 'M2 3 H10 M4 3 V10 H8 V3 M5 1 H7',
    ruler: 'M1 8 L8 1 M3 6 L4 7 M5 4 L6 5 M7 2 L8 3',
    wall: 'M1 4.5 H11 V7.5 H1 Z',
    door: 'M2.5 1.5 H8.5 V10.5 H2.5 Z M8.5 6 H10.5 M5.5 6 H5.7',
    arc: 'M1 10 A5 5 0 0 1 11 10',
    room: 'M1.5 1.5 H10.5 V10.5 H1.5 Z',
    poly: 'M2 10 V4 L6 1 L10 4 V10 Z',
    chain: 'M1 9 H4 V4 H8 V9 H11',
    route: 'M1 10 H5 V2 H10',
    trunk: 'M1 6 H11 M3 3 V9 M6 3 V9 M9 3 V9',
    catalog: 'M1.5 1.5 H10.5 V10.5 H1.5 Z M1.5 4.5 H10.5 M4.5 4.5 V10.5',
    wand: 'M2 10 L8 4 M8 1 V4 M6.5 2.5 H9.5 M10 6 V9 M8.5 7.5 H11.5',
    help: 'M6 1 A5 5 0 1 0 6 11 A5 5 0 1 0 6 1 M4.6 4.6 A1.5 1.5 0 1 1 6 6.4 V7.2 M6 9 V9.2',
  };
  return (
    <svg className="tool-icon" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d={paths[name] ?? paths.cursor} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default function App() {
  const {
    project,
    savedProjects,
    storageError,
    activeSection,
    planView,
    floorId,
    tool,
    catalogOpen,
    placementEntry,
    selected,
    showHeatmap,
    printSheet,
    notice,
    error,
    loading,
    history,
    historyIndex,
    setProject,
    startCustomProject,
    openSavedProject,
    deleteSavedProject,
    createExample,
    importProject,
    showProjectLibrary,
    setActiveFloor,
    updateFloor,
    createFloor,
    renameFloor,
    deleteFloor,
    storeVariant,
    openVariant,
    setActiveSection,
    setPlanView,
    setTool,
    setCatalogOpen,
    select,
    toggleHeatmap,
    setPrintSheet,
    setError,
    setLoading,
    updateSetting,
    beginCatalogPlacement,
    cancelCatalogPlacement,
    saveSelectedItemToLibrary,
    removeLibraryEntry,
    saveCabinetToLibrary,
    runAutoRoute,
    runAutoWater,
    runAutoVentilation,
    runBuildTrunks,
    runClearRoutes,
    undo,
    redo,
    persistNow,
  } = useStore();

  // Короткие звуковые сигналы для авто-операций (§6, Ф9).
  const runAutoRouteWithFeedback = () => { runAutoRoute(); playFeedback('confirm'); };
  const runBuildTrunksWithFeedback = () => { runBuildTrunks(); playFeedback('confirm'); };

  const [gridStep, setGridStep] = useState(0.05);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Звук, fullscreen и focus mode (§4.7, §8.7).
  const [audioMuted, setAudioMuted] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const toggleAudioMute = () => {
    setAudioMuted(current => {
      const next = !current;
      setMuted(next);
      return next;
    });
  };
  // Маршруты режимов (§4, Ф5): URL — источник истины, store живёт поверх него.
  usePresentationRouting();
  const presentationMode = usePresentationStore(state => state.mode);
  const presentationSlide = usePresentationStore(state => state.slide);
  const theme = useThemeStore(state => state.theme);
  const setTheme = useThemeStore(state => state.setTheme);
  // data-theme на <html> переключает токены §5.2 во всей оболочке.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);
  // Fullscreen (§4.7): состояние кнопки отражает режим; kiosk входит автоматически.
  useEffect(() => {
    const handler = () => setIsFullscreen(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);
  useEffect(() => {
    if (presentationMode !== 'kiosk') return;
    // Kiosk по умолчанию muted (§8.7), включается жестом; fullscreen авто.
    // setState отложен тиком — effect синхронизируется с внешней системой.
    const id = window.setTimeout(() => {
      setAudioMuted(true);
      setMuted(true);
    }, 0);
    const el = mainRef.current;
    if (el && !document.fullscreenElement) void el.requestFullscreen().catch(() => undefined);
    return () => window.clearTimeout(id);
  }, [presentationMode]);
  const toggleFullscreen = () => {
    const el = mainRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen().catch(() => undefined);
  };
  const [autoMenuOpen, setAutoMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [tutorialOn, setTutorialOn] = useState(() => {
    try {
      return (localStorage.getItem('electroplan.tutorial') ?? 'on') !== 'off';
    } catch {
      return true;
    }
  });

  function setTutorial(on: boolean) {
    setTutorialOn(on);
    try {
      localStorage.setItem('electroplan.tutorial', on ? 'on' : 'off');
    } catch {
      // приватный режим
    }
  }
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [cutListItem, setCutListItem] = useState<Item | null>(null);
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'error'>('saved');
  const toastTimer = useRef<number | undefined>(undefined);

  function notify(message: string) {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }
  const [wizardOpen, setWizardOpen] = useState(false);
  const [constructorOpen, setConstructorOpen] = useState(false);
  const [constructorItem, setConstructorItem] = useState<Item | undefined>(undefined);
  const [constructorModule, setConstructorModule] = useState<CabinetModule | undefined>(undefined);

  function openConstructor(item?: Item, module?: CabinetModule) {
    setConstructorItem(item);
    setConstructorModule(module);
    setConstructorOpen(true);
  }
  const [helpOpen, setHelpOpen] = useState(() => {
    try {
      return localStorage.getItem('electroplan.helpSeen') !== '1';
    } catch {
      return false;
    }
  });

  function closeHelp() {
    setHelpOpen(false);
    try {
      localStorage.setItem('electroplan.helpSeen', '1');
      if (localStorage.getItem('electroplan.tourSeen') !== '1') setTourOpen(true);
    } catch {
      // localStorage недоступен (приватный режим) — справку просто закрываем
    }
  }

  const commands: Command[] = [
    { id: 'tool-select', label: 'Инструмент: Выбор', hint: 'V', run: () => setTool('select') },
    { id: 'tool-wall', label: 'Инструмент: Стена', hint: 'W', run: () => setTool('wall') },
    { id: 'tool-arc', label: 'Инструмент: Дуга стены', run: () => setTool('arc') },
    { id: 'tool-room', label: 'Инструмент: Комната', hint: 'R', run: () => setTool('room') },
    { id: 'tool-poly', label: 'Инструмент: Свой контур', hint: 'C', run: () => setTool('poly') },
    { id: 'tool-contour', label: 'Инструмент: Цепь стен', run: () => setTool('contour') },
    { id: 'tool-measure', label: 'Инструмент: Рулетка', hint: 'M', run: () => setTool('measure') },
    { id: 'tool-delete', label: 'Инструмент: Удалить', hint: 'X', run: () => setTool('delete') },
    { id: 'tool-route', label: 'Инструмент: Трассы', run: () => setTool('route') },
    { id: 'tool-trunk', label: 'Инструмент: Пучки', run: () => setTool('trunk') },
    { id: 'view-2d', label: 'Вид: 2D план', hint: '1', run: () => setPlanView('2d') },
    { id: 'view-3d', label: 'Вид: 3D', hint: '2', run: () => { cancelCatalogPlacement(); setPlanView('3d'); } },
    { id: 'catalog', label: 'Мебель и техника (каталог)', keywords: 'мебель техника каталог двери окна', run: () => setCatalogOpen(true) },
    { id: 'auto-route', label: 'Авторазводка электрики', hint: 'Авто', run: runAutoRouteWithFeedback },
    { id: 'auto-trunks', label: 'Собрать пучки трасс', hint: 'Авто', run: runBuildTrunksWithFeedback },
    { id: 'auto-water', label: 'Автокомплект ВК', hint: 'Авто', run: runAutoWater },
    { id: 'auto-vent', label: 'Автокомплект ОВ', hint: 'Авто', run: runAutoVentilation },
    { id: 'auto-clear', label: 'Очистить трассы', hint: 'Авто', run: runClearRoutes },
    { id: 'wizard', label: 'Мастер нового проекта', run: () => setWizardOpen(true) },
    { id: 'constructor', label: 'Конструктор мебели', keywords: 'мебель форма диван шкаф кровать', run: () => openConstructor() },
    { id: 'help', label: 'Обучение и горячие клавиши', run: () => setHelpOpen(true) },
    { id: 'tour', label: 'Тур по интерфейсу', run: () => setTourOpen(true) },
    { id: 'legend', label: 'Легенда систем: показать/скрыть', run: () => updateSetting('plan.legend', !(project?.settings['plan.legend'] ?? true)) },
    { id: 'heatmap', label: 'Тепловая карта нагрузки', run: toggleHeatmap },
    { id: 'undo', label: 'Отменить', hint: 'Ctrl+Z', run: undo },
    { id: 'redo', label: 'Повторить', hint: 'Ctrl+Shift+Z', run: redo },
    { id: 'sheet-elec', label: 'PDF-лист: Электрика', run: () => printEngineeringSheet('elec') },
    { id: 'sheet-water', label: 'PDF-лист: Вода и канализация', run: () => printEngineeringSheet('water') },
    { id: 'sheet-vent', label: 'PDF-лист: Вентиляция', run: () => printEngineeringSheet('vent') },
    { id: 'export', label: 'Скачать JSON проекта', run: () => { if (project) downloadProject(project); } },
    ...workspaceSections.map(section => ({
      id: `section-${section.id}`,
      label: `Раздел: ${section.title}`,
      run: () => setActiveSection(section.id),
    })),
  ];

  const floor = project?.floors.find(candidate => candidate.id === floorId) ?? project?.floors[0];
  const projectCircuits = project?.circuits;
  const projectSettings = project?.settings;
  const selectedCatalogItem = selected?.kind === 'item'
    ? floor?.items.find(item => item.id === selected.id)
    : undefined;
  const selectedItemIsInLibrary = Boolean(selectedCatalogItem &&
    project?.library.some(entry => entry.id === selectedCatalogItem.id));
  const configuredRouteHeight = projectSettings?.wallHeight ?? projectSettings?.wallH;
  const routeHeight = typeof configuredRouteHeight === 'number' && Number.isFinite(configuredRouteHeight) && configuredRouteHeight > 0
    ? configuredRouteHeight
    : 2.7;
  const routeFillet = Math.max(0, Math.min(0.35, projectSettings
    ? settingNumber(projectSettings, 'filletRadius', 'fillet', 0.12)
    : 0.12));
  const floorWalls = floor?.walls;
  const floorOpenings = floor?.openings;
  const roomNames = floor?.roomNames;

  const roomResult = useMemo(
    () => floorWalls && floorOpenings && roomNames
      ? buildRooms({ walls: floorWalls, openings: floorOpenings, roomNames })
      : { rooms: [], grid: null },
    [floorWalls, floorOpenings, roomNames],
  );

  const placementOptions = useMemo(() => ({
    magnet: Boolean(projectSettings?.['physics.wallMagnet'] ?? true),
    alignToWall: Boolean(projectSettings?.['physics.wallsSolid'] ?? true),
    magnetDistance: Number(projectSettings?.['physics.magnetThreshold'] ?? 0.08),
    wallGap: Number(projectSettings?.['physics.wallGap'] ?? 0),
    // По умолчанию свободное пересечение: конфликт только подсвечивается.
    blockCollisions: Boolean(projectSettings?.['physics.itemCollision'] ?? false),
  }), [projectSettings]);
  const highlightClashes = true;

  const electricalReport = useMemo((): { calculation: ElectricalCalculation | null; error: string | null } => {
    if (!floor || !projectCircuits || !projectSettings) return { calculation: null, error: null };
    try {
      return { calculation: calculateElectrical(floor, projectCircuits, projectSettings), error: null };
    } catch (reason) {
      if (reason instanceof RangeError) return { calculation: null, error: reason.message };
      throw reason;
    }
  }, [floor, projectCircuits, projectSettings]);

  const waterReport = useMemo((): { calculation: WaterCalculation | null; error: string | null } => {
    if (!floor || !projectSettings) return { calculation: null, error: null };
    try {
      return { calculation: calculateWater(floor, projectSettings), error: null };
    } catch (reason) {
      if (reason instanceof RangeError) return { calculation: null, error: reason.message };
      throw reason;
    }
  }, [floor, projectSettings]);

  const ventilationReport = useMemo((): { calculation: VentilationCalculation | null; error: string | null } => {
    if (!floor || !projectSettings) return { calculation: null, error: null };
    try {
      return { calculation: calculateVentilation(floor, projectSettings), error: null };
    } catch (reason) {
      if (reason instanceof RangeError) return { calculation: null, error: reason.message };
      throw reason;
    }
  }, [floor, projectSettings]);

  const commercialReport = useMemo((): {
    specification: SpecificationRow[];
    estimate: ProjectEstimate | null;
    error: string | null;
  } => {
    if (!floor || !projectSettings || !electricalReport.calculation ||
      !waterReport.calculation || !ventilationReport.calculation) {
      return {
        specification: [],
        estimate: null,
        error: electricalReport.error ?? waterReport.error ?? ventilationReport.error,
      };
    }
    try {
      return {
        specification: buildSpecification(
          floor, projectSettings,
          electricalReport.calculation, waterReport.calculation, ventilationReport.calculation,
        ),
        estimate: calculateProjectEstimate(
          floor, projectSettings,
          electricalReport.calculation, waterReport.calculation, ventilationReport.calculation,
        ),
        error: null,
      };
    } catch (reason) {
      if (reason instanceof RangeError) return { specification: [], estimate: null, error: reason.message };
      throw reason;
    }
  }, [floor, projectSettings, electricalReport, waterReport, ventilationReport]);

  // Отделка: выбор покрытия хранится в Floor.extra.finishAssignments (фаза UI).
  const finishAssignments = useMemo(
    () => (floor ? readFinishAssignments(floor) : {}),
    [floor],
  );
  const finishPlan = useMemo(
    () => (floor ? planFinishes(floor, finishAssignments) : { rows: [], total: 0, wallArea: 0, floorArea: 0 }),
    [floor, finishAssignments],
  );
  const assignFinishMaterial = useCallback((surface: FinishSurface, materialId: string) => {
    updateFloor(current => assignFinishMaterialDomain(current, surface, materialId));
  }, [updateFloor]);

  const auditReport = useMemo((): { findings: AuditFinding[]; error: string | null } => {
    if (!floor || !projectCircuits || !electricalReport.calculation ||
      !waterReport.calculation || !ventilationReport.calculation) {
      return {
        findings: [],
        error: electricalReport.error ?? waterReport.error ?? ventilationReport.error,
      };
    }
    return {
      findings: auditProject(
        floor, projectCircuits,
        electricalReport.calculation, waterReport.calculation, ventilationReport.calculation,
      ),
      error: null,
    };
  }, [floor, projectCircuits, electricalReport, waterReport, ventilationReport]);

  useEffect(() => {
    if (!project) return;
    const start = window.setTimeout(() => setSaveState('saving'), 0);
    const timer = window.setTimeout(() => {
      try {
        persistNow();
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    }, 450);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(timer);
    };
  }, [project, persistNow]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      const isMac = typeof navigator !== 'undefined' && /MAC/i.test(navigator.platform);
      const ctrlOrCmd = isMac ? event.metaKey : event.ctrlKey;
      // event.code не зависит от раскладки: Ctrl+Z работает и в русской раскладке
      if (ctrlOrCmd) {
        if (event.code === 'KeyZ' && !event.shiftKey) {
          event.preventDefault();
          undo();
        } else if ((event.code === 'KeyZ' && event.shiftKey) || event.code === 'KeyY') {
          event.preventDefault();
          redo();
        } else if (event.code === 'KeyK') {
          event.preventDefault();
          setPaletteOpen(current => !current);
        } else if (event.code === 'KeyD' && selected?.kind === 'item' && floor) {
          event.preventDefault();
          const source = floor.items.find(item => item.id === selected.id);
          if (source) {
            const copy = { ...source, id: `${source.kind}-${crypto.randomUUID()}`, x: source.x + 0.25, y: source.y + 0.25, hostId: undefined };
            updateFloor(current => ({ ...current, items: [...current.items, copy] }));
            select({ kind: 'item', id: copy.id });
          }
        }
        return;
      }
      // Клавиатура колоды (§10): стрелки листают deck-слайды.
      if (presentationMode === 'deck' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        const store = usePresentationStore.getState();
        store.setSlide(store.slide + (event.key === 'ArrowRight' ? 1 : -1));
        return;
      }
      // Клавиатурная карта (§10.4): F — focus mode, G — сетка, L — метки.
      // Существующие хоткеи инструментов (W/R/M) не трогаем.
      if (event.code === 'KeyF') {
        event.preventDefault();
        setFocusMode(current => !current);
        return;
      }
      if (event.code === 'KeyG' && project) {
        event.preventDefault();
        updateSetting('scene3d.grid', !(project.settings['scene3d.grid'] ?? true));
        return;
      }
      if (event.code === 'KeyL' && project) {
        event.preventDefault();
        updateSetting('scene3d.dimensions', !(project.settings['scene3d.dimensions'] ?? true));
        return;
      }
      const arrows: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
      };
      const arrow = arrows[event.key];
      if (arrow && selected && floor) {
        event.preventDefault();
        const base = gridStep > 0 ? gridStep : 0.01;
        const step = base * (event.shiftKey ? 10 : 1);
        const dx = arrow[0] * step;
        const dy = arrow[1] * step;
        if (selected.kind === 'item') {
          const item = floor.items.find(candidate => candidate.id === selected.id);
          if (!item || item.locked) return;
          const result = resolveItemMove(floor, item, { x: item.x + dx, y: item.y + dy }, { ...placementOptions, magnet: false });
          updateFloor(current => ({
            ...current,
            items: current.items.map(candidate => candidate.id === item.id ? { ...candidate, x: result.x, y: result.y, rot: result.rot } : candidate),
          }));
        } else if (selected.kind === 'wall') {
          updateFloor(current => {
            const walls = translateWallConnected(current.walls, selected.id, { x: dx, y: dy });
            return { ...current, walls, openings: clampOpeningsToWalls(current.openings, walls) };
          });
        } else if (selected.kind === 'opening') {
          updateFloor(current => ({
            ...current,
            openings: current.openings.map(candidate => {
              if (candidate.id !== selected.id) return candidate;
              const wall = current.walls.find(w => w.id === candidate.wallId);
              if (!wall) return candidate;
              const frame = wallFrame(wall);
              return { ...candidate, offset: clampOpeningOffset(wall, candidate, candidate.offset + dx * frame.ux + dy * frame.uy) };
            }),
          }));
        } else if (selected.kind === 'node') {
          updateFloor(current => ({ ...current, nodes: current.nodes.map(node => node.id === selected.id ? { ...node, x: node.x + dx, y: node.y + dy } : node) }));
        } else if (selected.kind === 'water') {
          updateFloor(current => ({
            ...current,
            waterNodes: current.waterNodes.map(node => node.id === selected.id ? {
              ...node, x: node.x + dx, y: node.y + dy,
              waypoints: node.waypoints?.map((point, index) => index === 0 ? { ...point, x: point.x + dx, y: point.y + dy } : point),
              drainWaypoints: node.drainWaypoints?.map((point, index) => index === 0 ? { ...point, x: point.x + dx, y: point.y + dy } : point),
            } : node),
          }));
        } else if (selected.kind === 'vent') {
          updateFloor(current => ({
            ...current,
            ventNodes: current.ventNodes.map(node => node.id === selected.id ? {
              ...node, x: node.x + dx, y: node.y + dy,
              waypoints: node.waypoints?.map((point, index) => index === 0 ? { ...point, x: point.x + dx, y: point.y + dy } : point),
            } : node),
          }));
        } else if (selected.kind === 'shaft') {
          updateFloor(current => ({ ...current, shafts: current.shafts.map(shaft => shaft.id === selected.id ? { ...shaft, x: shaft.x + dx, y: shaft.y + dy } : shaft) }));
        }
        return;
      }
      if (planView !== '3d') {
        const toolByCode: Record<string, Tool> = { KeyV: 'select', KeyW: 'wall', KeyR: 'room', KeyC: 'poly', KeyX: 'delete', KeyM: 'measure' };
        const nextTool = toolByCode[event.code];
        if (nextTool) {
          setTool(nextTool);
          return;
        }
      }
      if (event.code === 'Digit1') setPlanView('2d');
      else if (event.code === 'Digit2') {
        cancelCatalogPlacement();
        setPlanView('3d');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, selected, floor, updateFloor, select, setTool, setPlanView, cancelCatalogPlacement, gridStep, placementOptions, planView, presentationMode, project, updateSetting]);

  async function importFile(file?: File) {
    if (!file) return;
    persistNow();
    setLoading(true);
    setError(null);
    try {
      const contents = await file.text();
      importProject(JSON.parse(contents) as unknown);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось прочитать файл проекта');
    } finally {
      setLoading(false);
    }
  }

  function printEngineeringSheet(system: PrintSystem) {
    if (!project || !floor) return;
    const svg = document.querySelector<SVGSVGElement>('svg.plan-canvas');
    if (!svg) {
      setError('Для печатного листа сначала откройте 2D-план этажа.');
      return;
    }
    try {
      const data = createPrintSheetData(project.name, floor, system, {
        electrical: electricalReport.calculation,
        water: waterReport.calculation,
        ventilation: ventilationReport.calculation,
      });
      setPrintSheet({
        data,
        planSvg: printablePlanSvg(svg, system, floor.nodes.map(node => ({ id: node.id, x: node.x, y: node.y, h: node.h, kind: node.kind }))),
      });
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? `Лист не сформирован: ${reason.message}` : 'Лист не сформирован.');
    }
  }

  const activeSectionMeta = workspaceSections.find(section => section.id === activeSection);

  return (
    <main className="app-shell" ref={mainRef} data-mode={presentationMode} data-deck-slide={String(presentationSlide).padStart(2, '0')} data-focus={focusMode ? 'on' : 'off'}>
      {/* Skip-link (§10): переход к основному содержимому с клавиатуры */}
      <a className="skip-link" href="#workspace">К основному содержимому</a>
      <header className="topbar">
        <button
          className="sidebar-toggle"
          type="button"
          aria-label="Меню проекта и разделов"
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen(current => !current)}
        >☰</button>
        <a className="brand" href="/" aria-label="Hemplan — главная">
          <span className="brand-mark">H</span>
          <span><strong>HEMPLAN</strong><small>ДОМ · ПЛАН · ИНЖЕНЕРИЯ</small></span>
        </a>
        <span className="phase-badge"><i />{project ? ` РАЗДЕЛ · ${activeSectionMeta?.shortTitle}` : ' ПРОЕКТЫ · ЛОКАЛЬНО'}</span>
        {/* Переключатель тем (§5.2): четыре темы из domain/theme.ts */}
        <div className="theme-picker" role="group" aria-label="Тема оформления">
          {(Object.keys(THEMES) as ThemeId[]).map(id => (
            <button
              key={id}
              type="button"
              className={`theme-swatch${theme === id ? ' active' : ''}`}
              style={{ background: THEMES[id].bg, borderColor: THEMES[id].line }}
              aria-label={`Тема ${id}`}
              title={id}
              aria-current={theme === id ? 'true' : undefined}
              onClick={() => setTheme(id)}
            />
          ))}
        </div>
        {/* Контролы сцены (§4.5): mute, focus mode, fullscreen */}
        <div className="topbar-actions" role="group" aria-label="Контролы сцены">
          <button
            type="button"
            className="topbar-action"
            aria-pressed={audioMuted}
            aria-label={audioMuted ? 'Звук выключен' : 'Звук включён'}
            title={audioMuted ? 'Включить звук' : 'Выключить звук'}
            onClick={toggleAudioMute}
          >{audioMuted ? '🔇' : '🔊'}</button>
          <button
            type="button"
            className="topbar-action"
            aria-pressed={focusMode}
            aria-label="Режим фокуса"
            title="Режим фокуса (F)"
            onClick={() => setFocusMode(current => !current)}
          >F</button>
          <button
            type="button"
            className="topbar-action"
            aria-pressed={isFullscreen}
            aria-label="Полный экран"
            title="Полный экран (Esc выходит)"
            onClick={toggleFullscreen}
          >⛶</button>
        </div>
      </header>

      {/* Краевые скримы и виньетка (§4.4): pointer-events none,
          жесты проходят к сцене, центр остаётся чистым */}
      <div className="edge-scrim" aria-hidden="true" />

      <section className="workspace" id="workspace">
        {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
        <aside className={`sidebar shell-glass-2 shell-scroll${sidebarOpen ? ' open' : ''}`}>
          {project && floor ? (
            <>
              <button className="library-link" type="button" onClick={showProjectLibrary}>← Все проекты</button>
              <div className="eyebrow">ТЕКУЩИЙ ПРОЕКТ</div>
              <input
                className="project-name-input"
                key={project.id}
                aria-label="Название проекта"
                defaultValue={project.name}
                onBlur={event => {
                  const name = event.currentTarget.value.trim();
                  if (!name) {
                    event.currentTarget.value = project.name;
                    setError('Название проекта не может быть пустым');
                    return;
                  }
                  if (name !== project.name) {
                    setProject({ ...project, name, updatedAt: new Date().toISOString() });
                    setError(null);
                  }
                }}
                onKeyDown={event => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
              />
              <button className="example-button new-project-button" type="button" onClick={() => setWizardOpen(true)}>＋ Новый проект</button>
              <nav className="workspace-navigation" aria-label="Разделы проекта" data-tour="sections" onClick={() => setSidebarOpen(false)}>
                {workspaceSections.map(section => (
                  <button
                    className={activeSection === section.id ? 'active' : ''}
                    type="button"
                    key={section.id}
                    onClick={() => setActiveSection(section.id)}
                  >
                    <span>{section.title}</span><span aria-hidden="true">›</span>
                  </button>
                ))}
              </nav>
              <div className="sidebar-project-actions">
                <button className="export-button" type="button" onClick={() => downloadProject(project)}>
                  Скачать JSON <span>↓</span>
                </button>
                <label className={`upload-card compact-upload ${loading ? 'is-loading' : ''}`}>
                  <input
                    type="file"
                    accept=".json,application/json"
                    disabled={loading}
                    onChange={event => {
                      void importFile(event.currentTarget.files?.[0]);
                      event.currentTarget.value = '';
                    }}
                  />
                  <strong>{loading ? 'Проверяем файл…' : 'Импортировать другой проект'}</strong>
                </label>
              </div>
              <div className="autosave-note">Автосохранение в этом браузере</div>
              {storageError && <div className="error-box" role="alert"><strong>Проблема сохранения</strong><span>{storageError}</span></div>}
              {error && <div className="error-box" role="alert"><strong>Проблема проекта</strong><span>{error}</span></div>}
              <footer className="sidebar-footer">ДАННЫЕ ОСТАЮТСЯ В БРАУЗЕРЕ · СЕРВЕР НЕ ИСПОЛЬЗУЕТСЯ</footer>
            </>
          ) : (
            <>
              <div className="eyebrow">ЛОКАЛЬНЫЕ ПРОЕКТЫ</div>
              <h1>Инженерный<br />план начинается здесь.</h1>
              <p className="intro">Создайте проект с нуля, выберите планировку или продолжите работу с сохранённым проектом.</p>
              <button className="example-button new-project-button" type="button" onClick={() => setWizardOpen(true)}>＋ Новый проект</button>
              <button className="example-button" type="button" onClick={createExample}>Открыть демо-проект <span>↗</span></button>
              <label className={`upload-card ${loading ? 'is-loading' : ''}`}>
                <input
                  type="file"
                  accept=".json,application/json"
                  disabled={loading}
                  onChange={event => {
                    void importFile(event.currentTarget.files?.[0]);
                    event.currentTarget.value = '';
                  }}
                />
                <span className="upload-icon" aria-hidden="true">↑</span>
                <strong>{loading ? 'Проверяем проект…' : 'Импортировать проект'}</strong>
                <small>Выберите JSON, экспортированный из v43</small>
              </label>
              {error && <div className="error-box" role="alert"><strong>Не удалось открыть проект</strong><span>{error}</span></div>}
              <div className="source-note">
                <span className="note-dot" />
                <p><strong>О файле v43.html</strong><br />Это исходный код приложения, а не файл сохранённого проекта. Для импорта нужен экспорт JSON из v43.</p>
              </div>
              <footer className="sidebar-footer">ДАННЫЕ ОСТАЮТСЯ В БРАУЗЕРЕ · СЕРВЕР НЕ ИСПОЛЬЗУЕТСЯ</footer>
            </>
          )}
        </aside>

        <section className="content shell-glass-1" aria-live="polite">
          {project && floor ? (
            <>
              <div className="content-heading">
                <div>
                  <div className="eyebrow">{activeSectionMeta?.title.toLocaleUpperCase('ru-RU')}</div>
                  <h2>{activeSection === 'plan' ? project.name : activeSectionMeta?.title}</h2>
                </div>
                {project.floors.length > 1 && (
                  <label className="floor-select">
                    <span>ЭТАЖ</span>
                    <select value={floor.id} onChange={event => setActiveFloor(event.target.value)}>
                      {project.floors.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
                    </select>
                  </label>
                )}
              </div>

              {activeSection === 'plan' && (
                <>
                  <div className="plan-summary">
                    <span>{floor.walls.length} стен</span><span>{floor.items.length} предметов</span>
                    <span>{floor.nodes.length} электроузлов</span><span>{roomResult.rooms.length} помещений</span>
                  </div>
                  <div className="editor-tools" role="toolbar" aria-label="Инструменты плана">
                    <div className="plan-view-toggle" role="group" aria-label="Вид плана">
                      <button type="button" aria-pressed={planView === '2d'} title="Клавиша 1" onClick={() => setPlanView('2d')}>2D план</button>
                      <button type="button" aria-pressed={planView === '3d'} title="Клавиша 2" onClick={() => { cancelCatalogPlacement(); setPlanView('3d'); }}>3D</button>
                    </div>
                    {planView === '2d' ? (
                      <>
                        <div className="tool-cluster" role="group" aria-label="Выбор и правка" data-tour="tools">
                          <button className={tool === 'select' ? 'active' : ''} type="button" aria-pressed={tool === 'select'} title="V · тяга объектов, угловые квадраты меняют размер" onClick={() => setTool('select')}><ToolIcon name="cursor" />Выбор</button>
                          <button className={tool === 'delete' ? 'active' : ''} type="button" aria-pressed={tool === 'delete'} title="X · клик по объекту удаляет его, отмена — Ctrl+Z" onClick={() => setTool('delete')}><ToolIcon name="trash" />Удалить</button>
                          <button className={tool === 'measure' ? 'active' : ''} type="button" aria-pressed={tool === 'measure'} title="M · два клика — расстояние" onClick={() => setTool('measure')}><ToolIcon name="ruler" />Рулетка</button>
                        </div>
                        <div className="tool-cluster" role="group" aria-label="Рисование">
                          <button className={tool === 'wall' ? 'active' : ''} type="button" aria-pressed={tool === 'wall'} data-tut="wall" title="W · тяните стену; длина и угол видны во время черчения · Shift — произвольный угол · привязка к стенам" onClick={() => setTool('wall')}><ToolIcon name="wall" />Стена</button>
                          <button className={tool === 'arc' ? 'active' : ''} type="button" aria-pressed={tool === 'arc'} title="Укажите начало, точку изгиба и конец; форма дуги видна до завершения" onClick={() => setTool('arc')}><ToolIcon name="arc" />Дуга</button>
                          <button className={tool === 'room' ? 'active' : ''} type="button" aria-pressed={tool === 'room'} title="R · кликайте углы; размеры и площадь обновляются на плане · клик по первой точке или Enter — завершить · Esc — отменить" onClick={() => setTool('room')}><ToolIcon name="room" />Комната</button>
                          <button className={tool === 'poly' ? 'active' : ''} type="button" aria-pressed={tool === 'poly'} title="C · кликайте вершины контура; клик по первой точке или Enter — завершить · Esc — отменить" onClick={() => setTool('poly')}><ToolIcon name="poly" />Свой контур</button>
                          <button className={tool === 'contour' ? 'active' : ''} type="button" aria-pressed={tool === 'contour'} title="Кликайте вершины; клик по первой точке замыкает цепь · Enter — завершить · Esc — отменить" onClick={() => setTool('contour')}><ToolIcon name="chain" />Цепь стен</button>
                        </div>
                        <div className="tool-cluster" role="group" aria-label="Инженерные трассы">
                          <button className={tool === 'route' ? 'active' : ''} type="button" aria-pressed={tool === 'route'} title="Тяните участок или колено трассы, клик рядом добавляет колено" onClick={() => setTool('route')}><ToolIcon name="route" />Трассы</button>
                          <button className={tool === 'trunk' ? 'active' : ''} type="button" aria-pressed={tool === 'trunk'} title="Клик по пучку — уровень и состав магистрали" onClick={() => setTool('trunk')}><ToolIcon name="trunk" />Пучки</button>
                        </div>
                        <button type="button" title="Дверь 90 см · клик по стене ставит дверь · другие двери и окна — в каталоге «Двери и окна»" onClick={() => beginCatalogPlacement(defaultDoorEntry)}><ToolIcon name="door" />Дверь</button>
                        <button className={catalogOpen ? 'active' : ''} type="button" aria-expanded={catalogOpen} data-tour="catalog" data-tut="catalog" title="Каталог: мебель, двери и окна, техника и инженерные точки" onClick={() => setCatalogOpen(!catalogOpen)}><ToolIcon name="catalog" />Мебель и техника</button>
                        <div className="tool-menu" data-tour="auto">
                          <button type="button" aria-expanded={autoMenuOpen} aria-haspopup="menu" data-tut="auto" title="Автоматические операции инженерии" onClick={() => setAutoMenuOpen(current => !current)}><ToolIcon name="wand" />Авто ▾</button>
                          {autoMenuOpen && (
                            <>
                              <div className="tool-menu-backdrop" onClick={() => setAutoMenuOpen(false)} />
                              <div className="tool-menu-panel" role="menu">
                                <button type="button" role="menuitem" onClick={() => { runAutoRouteWithFeedback(); setAutoMenuOpen(false); }}>Авторазводка электрики</button>
                                <button type="button" role="menuitem" onClick={() => { runBuildTrunksWithFeedback(); setAutoMenuOpen(false); }}>Собрать пучки трасс</button>
                                <button type="button" role="menuitem" onClick={() => { runAutoWater(); setAutoMenuOpen(false); }}>Автокомплект ВК</button>
                                <button type="button" role="menuitem" onClick={() => { runAutoVentilation(); setAutoMenuOpen(false); }}>Автокомплект ОВ</button>
                                <button type="button" role="menuitem" className="danger" onClick={() => { runClearRoutes(); setAutoMenuOpen(false); }}>Очистить трассы…</button>
                              </div>
                            </>
                          )}
                        </div>
                        <button type="button" title="Справка, обучение и горячие клавиши" onClick={() => setHelpOpen(true)}><ToolIcon name="help" />Обучение</button>
                        <button type="button" title="Тур по интерфейсу с подсветкой элементов" onClick={() => setTourOpen(true)}>Тур</button>
                        <button type="button" aria-pressed={tutorialOn} title="Пошаговое обучение: включено — ведёт по созданию первого чертежа" onClick={() => setTutorial(!tutorialOn)}>🎓</button>
                        <button type="button" title="Командная палитра · Ctrl+K" onClick={() => setPaletteOpen(true)}>⌘K</button>

                        <div className="tool-separator" />

                        <label className="grid-step-selector" title="Шаг привязки при перетаскивании и сдвига стрелками. Shift+стрелки — шаг ×10. «Свободно» — без привязки, стрелки по 1 см.">
                          <span>Шаг сетки:</span>
                          <select value={gridStep} onChange={event => setGridStep(Number(event.target.value))}>
                            {gridSteps.map(step => (
                              <option key={step.value} value={step.value}>{step.label}</option>
                            ))}
                          </select>
                        </label>

                        <button
                          className={showHeatmap ? 'active' : ''}
                          type="button"
                          onClick={toggleHeatmap}
                          title="Тепловая карта нагрузки"
                        >
                          🔥
                        </button>

                        <span>{tool === 'trunk'
                          ? 'Выберите пучок на плане для настройки уровня и состава'
                          : tool === 'route'
                            ? 'Правка трасс и магистралей ЭМ · ВК · ОВ'
                            : tool === 'room'
                                ? 'Размеры и площадь комнаты обновляются при перемещении курсора'
                              : tool === 'poly'
                                  ? 'Кликайте вершины своего контура · Enter — завершить · Esc — отмена'
                                : tool === 'contour'
                                    ? 'Кликайте вершины цепи · Enter — завершить · Esc — отмена'
                                : tool === 'measure'
                                  ? 'Кликните начальную и конечную точку для измерения'
                                  : tool === 'delete'
                                    ? 'Кликните объект для удаления'
                                    : tool === 'place' && placementEntry
                                      ? `Клик по плану: ${placementEntry.label} · Shift — серия · Esc — отмена`
                                      : 'Тяга предметов · колесо — масштаб · Q/E — поворот · двойной клик — конструктор'}</span>
                      </>
                    ) : <span>Перетаскивание — орбита · Shift — панорама · колесо — масштаб</span>}
                  </div>
                  {notice && <div className="engineering-notice" role="status">{notice}</div>}
                  {catalogOpen && (
                    <CatalogPanel
                      activeEntryId={placementEntry?.id ?? null}
                      library={project.library}
                      onChoose={beginCatalogPlacement}
                      onOpenConstructor={module => openConstructor(undefined, module)}
                      onRemoveLibraryEntry={removeLibraryEntry}
                    />
                  )}
                  {planView === '2d' ? (
                    <div className="plan-with-control">
                      <Plan2D
                        floor={floor}
                        tool={tool}
                        placement={placementEntry}
                        circuits={project.circuits}
                        selected={selected}
                        librarySaved={selectedItemIsInLibrary}
                        routeHeight={routeHeight}
                        routeFillet={routeFillet}
                        gridStep={gridStep}
                        onPrintSheet={printEngineeringSheet}
                        onSelect={select}
                        onChange={updateFloor}
                        onCancelPlacement={cancelCatalogPlacement}
                        onSaveToLibrary={saveSelectedItemToLibrary}
                        onEditObject={item => openConstructor(item)}
                        onCutList={item => setCutListItem(item)}
                        onOpenWizard={() => setWizardOpen(true)}
                        onSetTool={setTool}
                        onOpenCatalog={() => setCatalogOpen(true)}
                        onNotify={notify}
                        showHeatmap={showHeatmap}
                        showLegend={Boolean(project.settings['plan.legend'] ?? true)}
                        onToggleLegend={() => updateSetting('plan.legend', !(project.settings['plan.legend'] ?? true))}
                        legendVisibility={{
                          walls: Boolean(project.settings['plan.legend.layer.walls'] ?? true),
                          items: Boolean(project.settings['plan.legend.layer.items'] ?? true),
                          sockets: Boolean(project.settings['plan.legend.layer.sockets'] ?? true),
                          lighting: Boolean(project.settings['plan.legend.layer.lighting'] ?? true),
                          power: Boolean(project.settings['plan.legend.layer.power'] ?? true),
                          lowVoltage: Boolean(project.settings['plan.legend.layer.lowVoltage'] ?? true),
                          water: Boolean(project.settings['plan.legend.layer.water'] ?? true),
                          drain: Boolean(project.settings['plan.legend.layer.drain'] ?? true),
                          ventilation: Boolean(project.settings['plan.legend.layer.ventilation'] ?? true),
                          trunks: Boolean(project.settings['plan.legend.layer.trunks'] ?? true),
                          conflicts: Boolean(project.settings['plan.legend.layer.conflicts'] ?? true),
                          electrical: Boolean(project.settings['plan.legend.layer.electrical'] ?? true),
                        }}
                        onToggleLegendLayer={layer => updateSetting(
                          `plan.legend.layer.${layer}`,
                          !(project.settings[`plan.legend.layer.${layer}`] ?? true),
                        )}
                        flowEnabled={Boolean(project.settings['scene3d.flow'] ?? true)}
                        flowSpeed={Number(project.settings['scene3d.flowSpeed'] ?? 1)}
                        placementOptions={placementOptions}
                        highlightClashes={highlightClashes}
                      />
                      <ControlPanel
                        floor={floor}
                        settings={project.settings}
                        showHeatmap={showHeatmap}
                        planView={planView}
                        onChange={updateFloor}
                        onUpdateSetting={updateSetting}
                        onToggleHeatmap={toggleHeatmap}
                        onOpenConstructor={() => openConstructor()}
                        onAutoLink={runAutoRouteWithFeedback}
                        onBuildTrunks={runBuildTrunksWithFeedback}
                      />
                    </div>
                  ) : (
                    <Suspense
                      fallback={
                        <div className="scene-loading shell-glass-2" role="status" aria-live="polite">
                          <span className="scene-loading-dot" aria-hidden="true" />
                          Подготовка 3D-сцены…
                        </div>
                      }
                    >
                      <Scene3D
                        floor={floor}
                        circuits={project.circuits}
                        selected={selected}
                        routeHeight={routeHeight}
                        settings={project.settings}
                        showHeatmap={showHeatmap}
                        onUpdateSetting={updateSetting}
                        onSelect={select}
                      />
                    </Suspense>
                  )}
                </>
              )}

              {activeSection === 'settings' && (
                <div className="project-settings">
                  <section className="rooms-panel settings-panel" aria-labelledby="setting-height-title">
                    <div className="panel-title"><span id="setting-height-title">ПАРАМЕТРЫ ПОМЕЩЕНИЯ</span><span>Влияют на высоты трасс и ОВ</span></div>
                    <div className="settings-grid">
                      <SettingsRange label="Высота стен" value={settingNumber(project.settings, 'wallHeight', 'wallH', 2.7)} min={2.4} max={4} step={0.01} format={value => `${value.toFixed(2)} м`} onChange={value => updateSetting('wallHeight', value)} />
                    </div>
                  </section>
                  <section className="rooms-panel settings-panel" aria-labelledby="setting-route-title">
                    <div className="panel-title"><span id="setting-route-title">ПЛАН И ТРАССЫ</span><span>Геометрия участков</span></div>
                    <div className="settings-grid">
                      <SettingsRange label="Радиус изгиба трасс" value={routeFillet} min={0} max={0.35} step={0.01} format={value => `${Math.round(value * 100)} см`} onChange={value => updateSetting('filletRadius', value)} />
                    </div>
                  </section>
                  <section className="rooms-panel settings-panel" aria-labelledby="setting-power-title">
                    <div className="panel-title"><span id="setting-power-title">ЭЛЕКТРОСНАБЖЕНИЕ</span><span>Расчёты ЭМ и ввод</span></div>
                    <div className="settings-grid">
                      <label className="settings-control"><span>Сеть</span><select value={settingNumber(project.settings, 'net', 'net', 230)} onChange={event => updateSetting('net', Number(event.target.value))}><option value={230}>Однофазная · 230 В</option><option value={400}>Трёхфазная · 400/230 В</option></select></label>
                      <label className="settings-control"><span>Материал жил</span><select value={String(project.settings.material ?? project.settings.mat ?? 'cu')} onChange={event => updateSetting('material', event.target.value)}><option value="cu">Медь</option><option value="al">Алюминий</option></select></label>
                      <SettingsRange label="Коэффициент спроса" value={settingNumber(project.settings, 'demandFactor', 'kd', 0.5)} min={0.2} max={1} step={0.01} format={value => value.toFixed(2)} onChange={value => updateSetting('demandFactor', value)} />
                      <SettingsRange label="Запас кабеля" value={settingNumber(project.settings, 'spareCable', 'spare', 0.15)} min={0} max={0.4} step={0.01} format={value => `${Math.round(value * 100)}%`} onChange={value => updateSetting('spareCable', value)} />
                      <SettingsRange label="Допустимое падение напряжения" value={settingNumber(project.settings, 'voltageDropLimit', 'duLim', 3)} min={1.5} max={6} step={0.1} format={value => `${value.toFixed(1)}%`} onChange={value => updateSetting('voltageDropLimit', value)} />
                      <label className="settings-control"><span>Бренд аппаратов</span><select value={String(project.settings.brand ?? 'abb')} onChange={event => updateSetting('brand', event.target.value)}><option value="abb">ABB</option><option value="sch">Schneider Electric</option><option value="iek">IEK</option></select></label>
                      <label className="settings-control"><span>Трансформатор</span><select value={settingNumber(project.settings, 'transformerKva', 'sk', 630)} onChange={event => updateSetting('transformerKva', Number(event.target.value))}><option value={250}>250 кВА</option><option value={400}>400 кВА</option><option value={630}>630 кВА</option><option value={1000}>1000 кВА</option></select></label>
                      <SettingsRange label="Напряжение короткого замыкания Uк" value={settingNumber(project.settings, 'transformerUk', 'uk', 5.5)} min={4} max={8} step={0.1} format={value => `${value.toFixed(1)}%`} onChange={value => updateSetting('transformerUk', value)} />
                      <SettingsRange label="Длина питающей линии" value={settingNumber(project.settings, 'feederLength', 'feed', 40)} min={5} max={200} format={value => `${Math.round(value)} м`} onChange={value => updateSetting('feederLength', value)} />
                      <label className="settings-control"><span>Сечение ввода</span><select value={settingNumber(project.settings, 'feederSection', 'feedS', 95)} onChange={event => updateSetting('feederSection', Number(event.target.value))}><option value={70}>4×70 мм² Al</option><option value={95}>4×95 мм² Al</option><option value={120}>4×120 мм² Al</option></select></label>
                    </div>
                  </section>
                  <section className="rooms-panel settings-panel" aria-labelledby="setting-water-title">
                    <div className="panel-title"><span id="setting-water-title">ВОДА И СЛИВ</span><span>Расчёты ВК</span></div>
                    <div className="settings-grid">
                      <SettingsRange label="Доступное давление" value={settingNumber(project.settings, 'pressure', 'press', 3)} min={1.5} max={6} step={0.1} format={value => `${value.toFixed(1)} бар`} onChange={value => updateSetting('pressure', value)} />
                      <label className="settings-control"><span>Материал труб</span><select value={String(project.settings.pipe ?? 'pp')} onChange={event => updateSetting('pipe', event.target.value)}><option value="pp">PP-R</option><option value="pex">PEX-a</option><option value="mp">Металлопластик</option><option value="ss">Нержавеющая гофра</option></select></label>
                      <SettingsRange label="Уклон слива" value={settingNumber(project.settings, 'slope', 'slope', 0.03)} min={0.01} max={0.05} step={0.001} format={value => `${(value * 100).toFixed(1)}%`} onChange={value => updateSetting('slope', value)} />
                      <label className="settings-toggle"><input type="checkbox" checked={settingFlag(project.settings, 'filter', 'filter', true)} onChange={event => updateSetting('filter', event.target.checked)} /><span>Фильтр и редуктор давления</span></label>
                      <label className="settings-toggle"><input type="checkbox" checked={settingFlag(project.settings, 'leakProtection', 'leak', true)} onChange={event => updateSetting('leakProtection', event.target.checked)} /><span>Защита от протечек</span></label>
                    </div>
                  </section>
                  <section className="rooms-panel settings-panel" aria-labelledby="setting-vent-title">
                    <div className="panel-title"><span id="setting-vent-title">ВЕНТИЛЯЦИЯ</span><span>Расчёты ОВ</span></div>
                    <div className="settings-grid">
                      <label className="settings-control"><span>Тип плиты</span><select value={String(project.settings.stove ?? 'el')} onChange={event => updateSetting('stove', event.target.value)}><option value="el">Электрическая</option><option value="gas">Газовая</option></select></label>
                      <SettingsRange label="Кратность воздухообмена" value={settingNumber(project.settings, 'airChanges', 'air', 0.35)} min={0.1} max={1} step={0.01} format={value => `${value.toFixed(2)} 1/ч`} onChange={value => updateSetting('airChanges', value)} />
                      <SettingsRange label="Предельная скорость в канале" value={settingNumber(project.settings, 'maxVelocity', 'vel', 3)} min={1} max={7} step={0.1} format={value => `${value.toFixed(1)} м/с`} onChange={value => updateSetting('maxVelocity', value)} />
                      <label className="settings-toggle"><input type="checkbox" checked={settingFlag(project.settings, 'checkValves', 'check', true)} onChange={event => updateSetting('checkValves', event.target.checked)} /><span>Учитывать обратные клапаны</span></label>
                    </div>
                  </section>
                  <p className="electrical-disclaimer">Настройки автоматически сохраняются вместе с проектом в браузере и входят в снимки вариантов A/B.</p>
                </div>
              )}

              {activeSection === 'electrical' && (electricalReport.error ? (
                <div className="error-box electrical-error" role="alert">
                  <strong>Расчёт ЭМ не выполнен</strong><span>{electricalReport.error}</span>
                </div>
              ) : electricalReport.calculation && (
                <section className="rooms-panel electrical-panel" aria-labelledby="electrical-title">
                  <div className="panel-title">
                    <span id="electrical-title">РАСЧЁТ ЭЛЕКТРИЧЕСКИХ ГРУПП · МОДЕЛЬ V43</span>
                    <span>{electricalReport.calculation.circuits.length} групп</span>
                  </div>
                  <div className="electrical-metrics">
                    <div><span>УСТАНОВЛЕННАЯ НАГРУЗКА</span><strong>{electricalReport.calculation.installedPower.toLocaleString('ru-RU')} Вт</strong></div>
                    <div><span>РАСЧЁТНАЯ НАГРУЗКА КВАРТИРЫ</span><strong>{electricalReport.calculation.apartmentDemandPower.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} Вт</strong></div>
                    <div><span>ВВОДНОЙ ТОК</span><strong>{electricalReport.calculation.inputCurrent.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} А</strong></div>
                    <div><span>ЩИТ · МАТЕРИАЛЬНАЯ ОЦЕНКА</span><strong>{electricalReport.calculation.enclosureSize} мод. · {electricalReport.calculation.totalMaterialCost.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽</strong></div>
                  </div>
                  <div className="electrical-table-wrap">
                    <table className="electrical-table">
                      <thead><tr><th>Группа</th><th>Нагрузка / ток</th><th>Кабель</th><th>Длина</th><th>ΔU</th><th>Ik</th><th>Аппарат</th></tr></thead>
                      <tbody>
                        {electricalReport.calculation.circuits.map((result: ElectricalCalculation['circuits'][number]) => (
                          <tr key={result.circuit.id}>
                            <th scope="row">{result.circuit.tag} · {result.circuit.name}</th>
                            <td>{result.installedPower.toLocaleString('ru-RU')} Вт / {result.current.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} А</td>
                            <td>{result.cable}</td>
                            <td>{result.totalLength.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м</td>
                            <td>{result.voltageDrop.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}%</td>
                            <td>{result.shortCircuitCurrent.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} А</td>
                            <td>{result.breaker?.name ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {electricalReport.calculation.circuits.length === 0 && (
                      <p className="empty-rooms">В документе пока нет электрических групп для расчёта.</p>
                    )}
                  </div>
                  <p className="electrical-disclaimer">Предварительная инженерная оценка по алгоритмам v43; не заменяет проектный расчёт и проверку нормативных условий.</p>
                </section>
              ))}

              {activeSection === 'board' && (electricalReport.error ? (
                <div className="error-box electrical-error" role="alert">
                  <strong>Раскладка щитка не выполнена</strong><span>{electricalReport.error}</span>
                </div>
              ) : electricalReport.calculation && <BoardPanel calculation={electricalReport.calculation} />)}

              {activeSection === 'specification' && (commercialReport.error ? (
                <div className="error-box electrical-error" role="alert">
                  <strong>Спецификация не сформирована</strong><span>{commercialReport.error}</span>
                </div>
              ) : project && <SpecificationPanel projectName={project.name} rows={commercialReport.specification} />)}

              {activeSection === 'estimate' && (commercialReport.error ? (
                <div className="error-box electrical-error" role="alert">
                  <strong>Смета не рассчитана</strong><span>{commercialReport.error}</span>
                </div>
              ) : (
                <>
                  {commercialReport.estimate && <EstimatePanel estimate={commercialReport.estimate} />}
                  <FinishPanel plan={finishPlan} assignments={finishAssignments} onAssign={assignFinishMaterial} />
                </>
              ))}

              {activeSection === 'water' && (waterReport.error ? (
                <div className="error-box electrical-error" role="alert">
                  <strong>Расчёт ВК не выполнен</strong><span>{waterReport.error}</span>
                </div>
              ) : waterReport.calculation && (
                <section className="rooms-panel electrical-panel" aria-labelledby="water-title">
                  <div className="panel-title">
                    <span id="water-title">РАСЧЁТ ВОДОСНАБЖЕНИЯ И СЛИВОВ · МОДЕЛЬ V43</span>
                    <span>{waterReport.calculation.fixtures.length} приборов</span>
                  </div>
                  <div className="electrical-metrics">
                    <div><span>РАСХОД ХВ / ГВ</span><strong>{waterReport.calculation.coldFlow.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} / {waterReport.calculation.hotFlow.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} л/с</strong></div>
                    <div><span>ТРЕБУЕМЫЙ / ДОСТУПНЫЙ НАПОР</span><strong>{waterReport.calculation.requiredPressure.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} / {waterReport.calculation.availablePressure.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} бар</strong></div>
                    <div><span>МАГИСТРАЛЬ · СКОРОСТЬ</span><strong>Ø{waterReport.calculation.mainDiameter} · {waterReport.calculation.mainVelocity.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} м/с</strong></div>
                    <div><span>ДЛИНЫ · ОЦЕНКА МАТЕРИАЛОВ</span><strong>ХВ {waterReport.calculation.coldLength.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м · ГВ {waterReport.calculation.hotLength.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м · {waterReport.calculation.estimatedCost.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽</strong></div>
                  </div>
                  <div className="electrical-table-wrap">
                    <table className="electrical-table">
                      <thead><tr><th>Прибор</th><th>Труба / скорость</th><th>Потеря напора</th><th>Слив Ø / длина</th><th>Перепад</th><th>Проверка</th></tr></thead>
                      <tbody>
                        {waterReport.calculation.fixtures.map((result: WaterCalculation['fixtures'][number]) => (
                          <tr key={result.node.id}>
                            <th scope="row">{result.name}</th>
                            <td>Ø{result.pipeDiameter} · {result.velocity.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} м/с</td>
                            <td>{result.pressureDrop.toLocaleString('ru-RU', { maximumFractionDigits: 3 })} бар</td>
                            <td>{result.drainDiameter || '—'}{result.drainDiameter ? ` · ${result.drainLength.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м` : ''}</td>
                            <td>{result.drainDiameter ? `${result.drainDrop.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} м` : '—'}</td>
                            <td>{result.drainSlopeOk === false ? 'Нужен подиум' : result.velocityOk ? 'В пределах модели' : 'Высокая скорость'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {waterReport.calculation.fixtures.length === 0 && (
                      <p className="empty-rooms">В документе пока нет водоразборных или сливных приборов.</p>
                    )}
                  </div>
                  <p className="electrical-disclaimer">Предварительная оценка по алгоритмам v43; проверка перепада слива использует ограничение модели 0,35 м, а не заменяет проектную проверку уклонов.</p>
                </section>
              ))}

              {activeSection === 'ventilation' && (ventilationReport.error ? (
                <div className="error-box electrical-error" role="alert">
                  <strong>Расчёт ОВ не выполнен</strong><span>{ventilationReport.error}</span>
                </div>
              ) : ventilationReport.calculation && (
                <section className="rooms-panel electrical-panel" aria-labelledby="ventilation-title">
                  <div className="panel-title">
                    <span id="ventilation-title">РАСЧЁТ ВЕНТИЛЯЦИИ · МОДЕЛЬ V43</span>
                    <span>{ventilationReport.calculation.ducts.length} каналов</span>
                  </div>
                  <div className="electrical-metrics">
                    <div><span>ВЫТЯЖКА · НОРМАТИВНЫЙ РАСХОД</span><strong>{ventilationReport.calculation.totalExhaust} / {ventilationReport.calculation.totalRequired} м³/ч</strong></div>
                    <div><span>ПРИТОК · БАЛАНС</span><strong>{ventilationReport.calculation.totalSupply} м³/ч · {ventilationReport.calculation.balanced ? 'сбалансирован' : 'нужна проверка'}</strong></div>
                    <div><span>ВОЗДУХОВОДЫ</span><strong>{ventilationReport.calculation.profileName} · {ventilationReport.calculation.ductLength.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м</strong></div>
                    <div><span>ПРЕДВАРИТЕЛЬНАЯ СТОИМОСТЬ</span><strong>{ventilationReport.calculation.estimatedCost.toLocaleString('ru-RU', { maximumFractionDigits: 0 })} ₽</strong></div>
                  </div>
                  <div className="electrical-table-wrap">
                    <table className="electrical-table">
                      <thead><tr><th>Помещение</th><th>Площадь / объём</th><th>Норма</th><th>Вытяжка / приток</th><th>Кратность</th><th>Статус</th></tr></thead>
                      <tbody>
                        {ventilationReport.calculation.rooms.map((room: VentilationCalculation['rooms'][number]) => (
                          <tr key={room.roomId}>
                            <th scope="row">{room.name}</th>
                            <td>{room.area.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м² / {room.volume.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м³</td>
                            <td>{room.requiredExhaust} м³/ч</td>
                            <td>{room.exhaust} / {room.supply} м³/ч</td>
                            <td>{room.airChanges.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} 1/ч</td>
                            <td>{room.meetsRequirement ? 'Расход выполнен' : 'Недостаточная вытяжка'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {ventilationReport.calculation.rooms.length === 0 && (
                      <p className="empty-rooms">Помещения не определены: сначала задайте замкнутые стены.</p>
                    )}
                  </div>
                  <div className="electrical-table-wrap">
                    <table className="electrical-table">
                      <thead><tr><th>Узел / шахта</th><th>Расход</th><th>Диаметр</th><th>Скорость</th><th>Длина / потери</th><th>Статус</th></tr></thead>
                      <tbody>
                        {ventilationReport.calculation.ducts.map((duct: VentilationCalculation['ducts'][number]) => (
                          <tr key={duct.node.id}>
                            <th scope="row">{duct.node.note || duct.node.type}{duct.shaft ? ` · ${duct.shaft.label}` : ''}</th>
                            <td>{duct.flow} м³/ч</td>
                            <td>Ø{duct.diameter} мм</td>
                            <td>{duct.velocity.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} м/с</td>
                            <td>{duct.length.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м / {duct.pressureLoss.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} Па</td>
                            <td>{duct.withinVelocityLimit ? 'Скорость в пределах модели' : 'Скорость выше лимита'}</td>
                          </tr>
                        ))}
                        {ventilationReport.calculation.shafts.map((result: VentilationCalculation['shafts'][number]) => (
                          <tr key={result.shaft.id}>
                            <th scope="row">{result.shaft.label}</th>
                            <td>{result.flow} / {result.capacity} м³/ч</td>
                            <td colSpan={3}>Расчётная пропускная способность шахты</td>
                            <td>{result.withinCapacity ? 'В пределах модели' : 'Превышена пропускная способность'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {ventilationReport.calculation.ducts.length === 0 && ventilationReport.calculation.shafts.length === 0 && (
                      <p className="empty-rooms">В документе пока нет вытяжных каналов или шахт.</p>
                    )}
                  </div>
                  <p className="electrical-disclaimer">Расходы по помещениям и диаметры рассчитаны по алгоритмам v43. Использован круглый ПВХ-профиль: исходник содержит каталоги круглых, плоских и гибких каналов, но расчёт обращается к DUCT.sizes/pr без выбора профиля.</p>
                </section>
              ))}

              {activeSection === 'audit' && (auditReport.error ? (
                <div className="error-box electrical-error" role="alert">
                  <strong>Аудит не выполнен</strong><span>{auditReport.error}</span>
                </div>
              ) : (
                <section className="rooms-panel electrical-panel" aria-labelledby="audit-title">
                  <div className="panel-title">
                    <span id="audit-title">АУДИТ ПРОЕКТА · ПРАВИЛА V43</span>
                    <span>
                      {auditReport.findings.filter(finding => finding.status === 'fail').length} ошибок · {' '}
                      {auditReport.findings.filter(finding => finding.status === 'warn').length} предупреждений
                    </span>
                  </div>
                  <div className="audit-list">
                    {auditReport.findings.map(finding => (
                      <details className="audit-finding" key={finding.id}>
                        <summary>
                          <span className={`audit-status audit-${finding.status}`}>
                            {finding.status === 'fail' ? 'ОШИБКА' : finding.status === 'warn' ? 'ПРОВЕРИТЬ' : finding.status === 'info' ? 'ДАННЫЕ' : 'НОРМА'}
                          </span>
                          <strong>{finding.title}</strong>
                          <span className="audit-summary-value">{finding.value}</span>
                        </summary>
                        <div className="audit-detail">
                          <p><strong>Критерий:</strong> {finding.norm}</p>
                          {finding.rows.length > 0 && (
                            <ul>
                              {finding.rows.map((row: AuditFinding['rows'][number], index: number) => (
                                <li key={`${row.label}-${index}`}>
                                  <span>{row.label}</span>
                                  <span>{row.value} · {row.status === 'fail' ? 'ошибка' : row.status === 'warn' ? 'проверить' : row.status === 'info' ? 'справочно' : 'норма'}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {finding.fixes.length > 0 && <p><strong>Рекомендации:</strong> {finding.fixes.join(' · ')}</p>}
                          {finding.references.length > 0 && <p><strong>Ссылки из v43:</strong> {finding.references.join(' · ')}</p>}
                        </div>
                      </details>
                    ))}
                  </div>
                  <p className="electrical-disclaimer">Автоматические проверки и ссылки перенесены из v43; результат зависит от полноты модели и не заменяет проверку специалистом по актуальным нормам.</p>
                </section>
              ))}

              {activeSection === 'floors' && (
                <div className="project-workflows">
                  {notice && <div className="engineering-notice" role="status">{notice}</div>}
                  <section className="rooms-panel" aria-labelledby="floor-management-title">
                    <div className="panel-title">
                      <span id="floor-management-title">ЭТАЖИ ПРОЕКТА</span>
                      <span>{project.floors.length} этаж(а)</span>
                    </div>
                    <div className="floor-management-actions">
                      <button type="button" onClick={() => createFloor(false)}>＋ Пустой этаж</button>
                      <button type="button" onClick={() => createFloor(true)}>Копировать планировку</button>
                    </div>
                    <div className="floor-management-list">
                      {project.floors.map(projectFloor => (
                        <article className={`floor-management-card ${projectFloor.id === floor.id ? 'current' : ''}`} key={projectFloor.id}>
                          <div>
                            <strong>{projectFloor.name}</strong>
                            <small>
                              Уровень {projectFloor.level + 1} · отметка {projectFloor.elevation.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} м
                              {' · '}{projectFloor.walls.length} стен · {projectFloor.items.length} предметов
                            </small>
                          </div>
                          <div className="floor-management-buttons">
                            <button type="button" onClick={() => { setActiveFloor(projectFloor.id); setActiveSection('plan'); }}>Открыть план</button>
                            <button type="button" onClick={() => {
                              const name = window.prompt('Название этажа', projectFloor.name);
                              if (name) renameFloor(projectFloor.id, name);
                            }}>Переименовать</button>
                            <button type="button" disabled={project.floors.length === 1} onClick={() => deleteFloor(projectFloor.id)}>Удалить</button>
                          </div>
                        </article>
                      ))}
                    </div>
                    <p className="electrical-disclaimer">У каждого этажа независимые стены, предметы, инженерные узлы и трассы. Копирование переносит стены, проёмы и шахты, но не копирует оборудование и маршруты.</p>
                  </section>

                  <section className="rooms-panel" aria-labelledby="variants-title">
                    <div className="panel-title">
                      <span id="variants-title">ВАРИАНТЫ ПЛАНА А / Б</span>
                      <span>Снимок всего проекта</span>
                    </div>
                    <div className="variant-management-grid">
                      {(['A', 'B'] as const).map(slot => {
                        const savedAt = getProjectVariantSavedAt(project, slot);
                        return (
                          <article className="variant-management-card" key={slot}>
                            <div>
                              <strong>Вариант {slot}</strong>
                              <small>{savedAt ? `Сохранён ${new Date(savedAt).toLocaleString('ru-RU')}` : 'Пока не сохранён'}</small>
                            </div>
                            <div className="floor-management-buttons">
                              <button type="button" onClick={() => storeVariant(slot)}>Записать {slot}</button>
                              <button type="button" disabled={!savedAt} onClick={() => openVariant(slot)}>Открыть {slot}</button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                    <p className="electrical-disclaimer">Снимок сохраняет этажи, цепи и настройки проекта. Последующие изменения не меняют уже записанный вариант.</p>
                  </section>
                </div>
              )}

              <div className="validated"><span>✓</span> Документ проверен · схема v{project.schemaVersion}</div>
            </>
          ) : (
            <div className="project-library">
              <div className="project-home-heading">
                <div>
                  <div className="eyebrow">МЕНЕДЖЕР ПРОЕКТОВ</div>
                  <h2>Создайте или откройте проект</h2>
                  <p>Проекты сохраняются локально в браузере. Рабочие разделы не смешиваются: переключайтесь между планом, инженерными системами и аудитом слева.</p>
                </div>
                <button className="primary-action" type="button" data-tut="new" onClick={() => setWizardOpen(true)}>＋ Новый проект</button>
              </div>
              {error && <div className="error-box" role="alert"><strong>Не удалось выполнить действие</strong><span>{error}</span></div>}
              {storageError && <div className="error-box" role="alert"><strong>Проблема хранилища</strong><span>{storageError}</span></div>}
              <section className="library-section saved-projects-section" aria-labelledby="saved-projects-title">
                <div className="library-section-heading">
                  <h3 id="saved-projects-title">Недавние проекты</h3>
                  <span>{savedProjects.length} из 12 слотов</span>
                </div>
                {savedProjects.length > 0 ? (
                  <div className="saved-project-list">
                    {savedProjects.map(saved => {
                      const savedFloor = saved.floors[0];
                      return (
                        <article className="saved-project-card" key={saved.id}>
                          <div className="saved-project-thumb" aria-hidden="true">
                            <span>{savedFloor?.walls.length ?? 0}</span><small>СТЕН</small>
                          </div>
                          <div className="saved-project-details">
                            <strong>{saved.name}</strong>
                            <small>{saved.floors.length} этаж(а) · {savedFloor?.items.length ?? 0} предметов · обновлён {new Date(saved.updatedAt).toLocaleString('ru-RU')}</small>
                          </div>
                          <button className="open-project-button" type="button" onClick={() => openSavedProject(saved)}>Открыть</button>
                          <button className="delete-project-button" type="button" aria-label={`Удалить проект ${saved.name}`} onClick={() => deleteSavedProject(saved.id)}>×</button>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className="empty-project-list">Здесь появятся проекты после создания или импорта. Изменения текущего проекта сохраняются автоматически.</p>
                )}
              </section>
              <div className="source-note library-source-note">
                <span className="note-dot" />
                <p><strong>Импорт v43</strong><br />Для переноса существующих данных импортируйте JSON, экспортированный из приложения v43. Сам файл v43.html содержит исходный код, а не сохранённый проект.</p>
              </div>
            </div>
          )}
        </section>
      </section>

      {project && floor && (
        <StatusBar
          auditFindings={auditReport.findings}
          electrical={electricalReport.calculation}
          water={waterReport.calculation}
          ventilation={ventilationReport.calculation}
          estimate={commercialReport.estimate}
          onUndo={undo}
          onRedo={redo}
          canUndo={historyIndex > 0}
          canRedo={historyIndex < history.length - 1}
          saveState={saveState}
        />
      )}

      {presentationMode !== 'edit' && (
        <PresentationOverlay mode={presentationMode} onPrint={printEngineeringSheet} onOpenHelp={() => setHelpOpen(true)} />
      )}

      {printSheet && (
        <PrintableEngineeringSheet
          data={printSheet.data}
          planSvg={printSheet.planSvg}
          onClose={() => setPrintSheet(null)}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          <span>{toast}</span>
          {historyIndex > 0 && (
            <button type="button" onClick={() => { undo(); setToast(null); }}>Отменить</button>
          )}
          <button type="button" className="ghost" aria-label="Скрыть уведомление" onClick={() => setToast(null)}>×</button>
        </div>
      )}

      {helpOpen && <HelpOverlay onClose={closeHelp} onTour={() => setTourOpen(true)} />}

      {paletteOpen && <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} />}

      {cutListItem && (() => {
        const cutModule = moduleFromItem(cutListItem);
        return cutModule ? <CutListDialog module={cutModule} onClose={() => setCutListItem(null)} /> : null;
      })()}
      {tourOpen && <CoachTour onClose={() => setTourOpen(false)} />}

      {tutorialOn && project && floor && (
        <InteractiveTutorial
          state={{
            walls: floor.walls.length,
            doors: floor.openings.filter(opening => opening.type === 'door').length,
            namedRooms: Object.values(floor.roomNames).filter(name => name.trim()).length,
            items: floor.items.length,
            outlets: floor.nodes.filter(node => ['outlet', 'outlet_hi', 'outlet380', 'usb', 'smart'].includes(node.kind)).length,
            links: floor.links.length,
            printOpen: printSheet != null,
          }}
          onDisable={() => setTutorial(false)}
        />
      )}

      {wizardOpen && (
        <NewProjectWizard
          onCreate={project => {
            startCustomProject(project);
            setWizardOpen(false);
          }}
          onClose={() => setWizardOpen(false)}
        />
      )}

      {constructorOpen && (
        <div className="catalog-modal-backdrop" onClick={() => setConstructorOpen(false)}>
          <div className="catalog-modal shell-glass-3" onClick={event => event.stopPropagation()}>
            <ObjectConstructor
              initialItem={constructorItem}
              initialModule={constructorModule}
              onPlaceEntry={entry => {
                beginCatalogPlacement(entry);
                setConstructorOpen(false);
              }}
              onUpdateItem={item => {
                updateFloor(current => ({
                  ...current,
                  items: current.items.map(candidate => candidate.id === item.id ? item : candidate),
                }));
                setConstructorOpen(false);
              }}
              onSaveModule={saveCabinetToLibrary}
              onPlaceModule={module => {
                beginCatalogPlacement(cabinetCatalogEntry(module));
                setConstructorOpen(false);
              }}
              onClose={() => setConstructorOpen(false)}
            />
          </div>
        </div>
      )}
    </main>
  );
}