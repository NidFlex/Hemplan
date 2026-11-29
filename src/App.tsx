import { useEffect, useMemo, useState } from 'react';
import Plan2D, { type Selection } from './components/Plan2D';
import Plan3D from './components/Plan3D';
import CatalogPanel from './components/CatalogPanel';
import BoardPanel from './components/BoardPanel';
import EstimatePanel from './components/EstimatePanel';
import SpecificationPanel from './components/SpecificationPanel';
import PrintableEngineeringSheet from './components/PrintableEngineeringSheet';
import { auditProject, type AuditFinding } from './domain/audit';
import { cabinetLibraryEntry, type CabinetModule } from './domain/cabinet';
import { buildSpecification, calculateProjectEstimate, type ProjectEstimate, type SpecificationRow } from './domain/commercial';
import type { CatalogEntry } from './domain/catalog';
import { saveItemToProjectLibrary } from './domain/project-library';
import { buildRooms } from './domain/geometry';
import { calculateElectrical, type ElectricalCalculation } from './domain/electrical';
import { autoVentilationNodes, autoWaterNodes } from './domain/engineering';
import { migrateProject } from './domain/migrations';
import { autoLinkFloor } from './domain/network';
import { createProjectFromTemplate, projectTemplates, type ProjectTemplateId } from './domain/project-templates';
import {
  addProjectFloor,
  getProjectVariantSavedAt,
  removeProjectFloor,
  renameProjectFloor,
  restoreProjectVariant,
  saveProjectVariant,
  type ProjectVariantSlot,
} from './domain/project-workflows';
import { createStarterProject } from './domain/seed';
import { buildTrunks } from './domain/trunks';
import { createPrintSheetData, printablePlanSvg, type PrintSheetData, type PrintSystem } from './domain/print-sheets';
import { calculateWater, type WaterCalculation } from './domain/water';
import { calculateVentilation, type VentilationCalculation } from './domain/ventilation';
import type { Floor, Item, Project } from './domain/types';
import './App.css';

type WorkspaceSection = 'plan' | 'floors' | 'settings' | 'electrical' | 'board' | 'specification' | 'estimate' | 'water' | 'ventilation' | 'audit';

const PROJECT_STORAGE_KEY = 'electroplan:projects:v1';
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
  anchor.download = `${project.name || 'electroplan'}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function readSavedProjects(): Project[] {
  const contents = window.localStorage.getItem(PROJECT_STORAGE_KEY);
  if (!contents) return [];
  const parsed: unknown = JSON.parse(contents);
  if (!Array.isArray(parsed)) throw new Error('Список проектов в браузере имеет неверный формат');
  return parsed.map(value => migrateProject(value));
}

function saveProjectSnapshot(project: Project): Project[] {
  const existing = readSavedProjects();
  const saved = { ...project, updatedAt: new Date().toISOString() };
  const next = [saved, ...existing.filter(candidate => candidate.id !== saved.id)].slice(0, 12);
  window.localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export default function App() {
  const [storedProjectState] = useState(() => {
    try {
      return { projects: readSavedProjects(), error: null as string | null };
    } catch (reason) {
      return {
        projects: [] as Project[],
        error: reason instanceof Error ? `Не удалось прочитать список проектов: ${reason.message}` : 'Не удалось прочитать список проектов',
      };
    }
  });
  const [project, setProject] = useState<Project | null>(null);
  const [savedProjects, setSavedProjects] = useState<Project[]>(storedProjectState.projects);
  const [error, setError] = useState<string | null>(storedProjectState.error);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('plan');
  const [planView, setPlanView] = useState<'2d' | '3d'>('2d');
  const [floorId, setFloorId] = useState('');
  const [tool, setTool] = useState<'select' | 'wall' | 'route' | 'trunk' | 'place'>('select');
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [placementEntry, setPlacementEntry] = useState<CatalogEntry | null>(null);
  const [printSheet, setPrintSheet] = useState<{ data: PrintSheetData; planSvg: string } | null>(null);
  const [selected, setSelected] = useState<Selection>(null);
    const [showHeatmap, setShowHeatmap] = useState(false);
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
          floor,
          projectSettings,
          electricalReport.calculation,
          waterReport.calculation,
          ventilationReport.calculation,
        ),
        estimate: calculateProjectEstimate(
          floor,
          projectSettings,
          electricalReport.calculation,
          waterReport.calculation,
          ventilationReport.calculation,
        ),
        error: null,
      };
    } catch (reason) {
      if (reason instanceof RangeError) return { specification: [], estimate: null, error: reason.message };
      throw reason;
    }
  }, [floor, projectSettings, electricalReport, waterReport, ventilationReport]);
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
        floor,
        projectCircuits,
        electricalReport.calculation,
        waterReport.calculation,
        ventilationReport.calculation,
      ),
      error: null,
    };
  }, [floor, projectCircuits, electricalReport, waterReport, ventilationReport]);

  useEffect(() => {
    if (!project) return;
    const timer = window.setTimeout(() => {
      try {
        setSavedProjects(saveProjectSnapshot(project));
        setError(null);
      } catch (reason) {
        setError(reason instanceof Error
          ? `Автосохранение не выполнено: ${reason.message}`
          : 'Автосохранение не выполнено. Скачайте проект JSON-файлом.');
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [project]);

  function persistCurrentProject(): boolean {
    if (!project) return true;
    try {
      setSavedProjects(saveProjectSnapshot(project));
      setError(null);
      return true;
    } catch (reason) {
      setError(reason instanceof Error
        ? `Не удалось сохранить проект перед переключением: ${reason.message}`
        : 'Не удалось сохранить проект перед переключением. Скачайте проект JSON-файлом.');
      return false;
    }
  }

  function showProjectLibrary() {
    if (!persistCurrentProject()) return;
    setProject(null);
    setSelected(null);
    setError(null);
  }

  function startProject(templateId: ProjectTemplateId) {
    if (!persistCurrentProject()) return;
    const next = createProjectFromTemplate(templateId);
    setProject(next);
    setFloorId(next.floors[0]?.id ?? '');
    setSelected(null);
    setTool('select');
    setPlanView('2d');
    setActiveSection('plan');
    setError(null);
    setNotice('');
  }

  function openSavedProject(saved: Project) {
    if (!persistCurrentProject()) return;
    setProject(saved);
    setFloorId(saved.floors[0]?.id ?? '');
    setSelected(null);
    setTool('select');
    setPlanView('2d');
    setActiveSection('plan');
    setError(null);
    setNotice('');
  }

  function deleteSavedProject(saved: Project) {
    if (!window.confirm(`Удалить проект «${saved.name}» из этого браузера?`)) return;
    try {
      const next = readSavedProjects().filter(candidate => candidate.id !== saved.id);
      window.localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(next));
      setSavedProjects(next);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? `Не удалось удалить проект: ${reason.message}` : 'Не удалось удалить проект');
    }
  }

  function updateFloor(update: (current: Floor) => Floor) {
    if (!floor) return;
    setProject(current => current ? {
      ...current,
      updatedAt: new Date().toISOString(),
      floors: current.floors.map(candidate => candidate.id === floor.id ? update(candidate) : candidate),
    } : current);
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
      setPrintSheet({ data, planSvg: printablePlanSvg(svg, system) });
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? `Лист не сформирован: ${reason.message}` : 'Лист не сформирован.');
    }
  }

  function updateSetting(key: string, value: string | number | boolean) {
    setProject(current => current ? {
      ...current,
      updatedAt: new Date().toISOString(),
      settings: { ...current.settings, [key]: value },
    } : current);
    setError(null);
  }

  function beginCatalogPlacement(entry: CatalogEntry) {
    setPlacementEntry(entry);
    setTool('place');
    setPlanView('2d');
    setSelected(null);
    setCatalogOpen(false);
  }

  function cancelCatalogPlacement() {
    setPlacementEntry(null);
    setTool('select');
  }

  function saveSelectedItemToLibrary(item: Item) {
    if (!project || project.library.some(entry => entry.id === item.id)) return;
    setProject(current => current ? {
      ...current,
      updatedAt: new Date().toISOString(),
      library: [...current.library, saveItemToProjectLibrary(item)],
    } : current);
    setNotice(`«${item.label}» сохранён в библиотеку этого проекта`);
  }

  function removeLibraryEntry(id: string) {
    setProject(current => current ? {
      ...current,
      updatedAt: new Date().toISOString(),
      library: current.library.filter(entry => entry.id !== id),
    } : current);
  }

  function saveCabinetToLibrary(module: CabinetModule) {
    const entry = cabinetLibraryEntry(module);
    setProject(current => current ? {
      ...current,
      updatedAt: new Date().toISOString(),
      library: [...current.library, entry],
    } : current);
    setNotice(`«${module.name}» сохранён в библиотеку этого проекта`);
  }

  function createFloor(copyLayout: boolean) {
    if (!project || !floor) return;
    const result = addProjectFloor(project, floor, copyLayout);
    setProject(result.project);
    setFloorId(result.floorId);
    setSelected(null);
    setTool('select');
    setPlanView('2d');
    setActiveSection('plan');
    setError(null);
    setNotice(copyLayout ? 'Создан этаж с копией стен и проёмов' : 'Создан новый пустой этаж');
  }

  function renameFloor(floorToRename: Floor) {
    if (!project) return;
    const name = window.prompt('Название этажа', floorToRename.name);
    if (name === null) return;
    try {
      setProject(renameProjectFloor(project, floorToRename.id, name));
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось переименовать этаж');
    }
  }

  function deleteFloor(floorToDelete: Floor) {
    if (!project || !window.confirm(`Удалить этаж «${floorToDelete.name}» и его данные?`)) return;
    try {
      const result = removeProjectFloor(project, floorToDelete.id);
      setProject(result.project);
      if (floorId === floorToDelete.id) setFloorId(result.activeFloorId);
      setSelected(null);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось удалить этаж');
    }
  }

  function storeVariant(slot: ProjectVariantSlot) {
    if (!project) return;
    setProject(saveProjectVariant(project, slot));
    setNotice(`Вариант ${slot} сохранён вместе со всеми этажами и настройками`);
    setError(null);
  }

  function openVariant(slot: ProjectVariantSlot) {
    if (!project) return;
    try {
      const restored = restoreProjectVariant(project, slot);
      setProject(restored);
      setFloorId(restored.floors.some(candidate => candidate.id === floorId) ? floorId : restored.floors[0].id);
      setSelected(null);
      setError(null);
      setNotice(`Вариант ${slot} восстановлен`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : `Не удалось открыть вариант ${slot}`);
    }
  }

  function addWaterPoints() {
    if (!floor) return;
    const result = autoWaterNodes(floor);
    if (result.added) updateFloor(() => result.floor);
    setNotice(result.added ? `Автокомплект ВК: добавлено приборов — ${result.added}` : 'Автокомплект ВК: все подходящие приборы уже подключены');
  }

  function addVentilationNodes() {
    if (!floor) return;
    const result = autoVentilationNodes(floor, project?.settings);
    if (result.addedNodes || result.addedShafts) updateFloor(() => result.floor);
    setNotice(`Автокомплект ОВ: узлов — ${result.addedNodes}, шахт — ${result.addedShafts}`);
  }

  function buildAutomaticTrunks() {
    if (!floor) return;
    const updated = buildTrunks(floor);
    updateFloor(() => updated);
    setNotice(`Магистрали: построено пучков — ${updated.trunks.length}`);
  }

  function createExample() {
    if (!persistCurrentProject()) return;
    const next = createStarterProject();
    setProject(next);
    setFloorId(next.floors[0].id);
    setSelected(null);
    setTool('select');
    setPlanView('2d');
    setActiveSection('plan');
    setError(null);
    setNotice('');
  }

  async function importFile(file?: File) {
    if (!file) return;
    if (!persistCurrentProject()) return;
    setLoading(true);
    setError(null);
    try {
      const contents = await file.text();
      const nextProject = migrateProject(JSON.parse(contents) as unknown);
      setProject(nextProject);
      setFloorId(nextProject.floors[0]?.id ?? '');
      setSelected(null);
      setPlanView('2d');
      setActiveSection('plan');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось прочитать файл проекта');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Electroplan — главная">
          <span className="brand-mark">E</span>
          <span><strong>ELECTROPLAN</strong><small>ПЛАНИРОВЩИК · ИНЖЕНЕРИЯ</small></span>
        </a>
        <span className="phase-badge"><i />{project ? ` РАЗДЕЛ · ${workspaceSections.find(section => section.id === activeSection)?.shortTitle}` : ' ПРОЕКТЫ · ЛОКАЛЬНО'}</span>
      </header>

      <section className="workspace">
        <aside className="sidebar">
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
                    setProject(current => current ? { ...current, name, updatedAt: new Date().toISOString() } : current);
                    setError(null);
                  }
                }}
                onKeyDown={event => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
              />
              <button className="example-button new-project-button" type="button" onClick={() => startProject('blank')}>＋ Новый проект</button>
              <nav className="workspace-navigation" aria-label="Разделы проекта">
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
              {error && <div className="error-box" role="alert"><strong>Проблема проекта</strong><span>{error}</span></div>}
              <footer className="sidebar-footer">ДАННЫЕ ОСТАЮТСЯ В БРАУЗЕРЕ · СЕРВЕР НЕ ИСПОЛЬЗУЕТСЯ</footer>
            </>
          ) : (
            <>
              <div className="eyebrow">ЛОКАЛЬНЫЕ ПРОЕКТЫ</div>
              <h1>Инженерный<br />план начинается здесь.</h1>
              <p className="intro">Создайте проект с нуля, выберите планировку или продолжите работу с сохранённым проектом.</p>
              <button className="example-button new-project-button" type="button" onClick={() => startProject('blank')}>＋ Новый проект</button>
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

        <section className="content" aria-live="polite">
          {project && floor ? (
            <>
              <div className="content-heading">
                <div>
                  <div className="eyebrow">{workspaceSections.find(section => section.id === activeSection)?.title.toLocaleUpperCase('ru-RU')}</div>
                  <h2>{activeSection === 'plan' ? project.name : workspaceSections.find(section => section.id === activeSection)?.title}</h2>
                </div>
                {project.floors.length > 1 && (
                  <label className="floor-select">
                    <span>ЭТАЖ</span>
                    <select value={floor.id} onChange={event => { setFloorId(event.target.value); setSelected(null); }}>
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
                  <button type="button" aria-pressed={planView === '2d'} onClick={() => setPlanView('2d')}>2D план</button>
                  <button type="button" aria-pressed={planView === '3d'} onClick={() => { cancelCatalogPlacement(); setPlanView('3d'); }}>3D</button>
                </div>
                {planView === '2d' ? (
                  <>
                    <button className={tool === 'select' ? 'active' : ''} type="button" onClick={() => setTool('select')}>Выбор</button>
                    <button className={tool === 'wall' ? 'active' : ''} type="button" onClick={() => setTool('wall')}>Стена</button>
                    <button className={tool === 'route' ? 'active' : ''} type="button" onClick={() => setTool('route')}>Трассы</button>
                    <button className={tool === 'trunk' ? 'active' : ''} type="button" onClick={() => setTool('trunk')}>Редактор магистралей</button>
                    <button className={catalogOpen ? 'active' : ''} type="button" aria-expanded={catalogOpen} onClick={() => setCatalogOpen(open => !open)}>Каталог</button>
                    <button type="button" onClick={() => updateFloor(current => autoLinkFloor(current, project.circuits))}>Авторазводка</button>
                    <button type="button" onClick={buildAutomaticTrunks}>Магистрали</button>
                    <button type="button" onClick={addWaterPoints}>Автокомплект ВК</button>
                    <button type="button" onClick={addVentilationNodes}>Автокомплект ОВ</button>
                                    <button 
                                      className={showHeatmap ? 'active' : ''} 
                                      type="button" 
                                      onClick={() => setShowHeatmap(!showHeatmap)}
                                      title="Тепловая карта нагрузки"
                                    >
                                      🔥
                                    </button>
                    <span>{tool === 'trunk'
                      ? 'Выберите пучок на плане для настройки уровня и состава'
                      : tool === 'route'
                        ? 'Правка трасс и магистралей ЭМ · ВК · ОВ'
                      : tool === 'place' && placementEntry
                        ? `Клик по плану: ${placementEntry.label} · Shift — серия · Esc — отмена`
                        : 'Тяга предметов · колесо — масштаб · Q/E — поворот'}</span>
                  </>
                ) : <span>Перетаскивание — орбита · Shift — панорама · колесо — масштаб</span>}
              </div>
              {notice && <div className="engineering-notice" role="status">{notice}</div>}
              {activeSection === 'plan' && catalogOpen && (
                <CatalogPanel
                  activeEntryId={placementEntry?.id ?? null}
                  library={project.library}
                  onChoose={beginCatalogPlacement}
                  onRemoveLibraryEntry={removeLibraryEntry}
                  onSaveCabinet={saveCabinetToLibrary}
                />
              )}
              {planView === '2d'
                ? <Plan2D
                    floor={floor}
                    tool={tool}
                    placement={placementEntry}
                    circuits={project.circuits}
                    selected={selected}
                    librarySaved={selectedItemIsInLibrary}
                    routeHeight={routeHeight}
                    routeFillet={routeFillet}
                    onPrintSheet={printEngineeringSheet}
                    onSelect={setSelected}
                    onChange={updateFloor}
                    onCancelPlacement={cancelCatalogPlacement}
                    onSaveToLibrary={saveSelectedItemToLibrary}
                                  showHeatmap={showHeatmap}
                  />
                : <Plan3D floor={floor} selected={selected} routeHeight={routeHeight} onSelect={setSelected} />}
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
                        {electricalReport.calculation.circuits.map(result => (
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
              ) : commercialReport.estimate && <EstimatePanel estimate={commercialReport.estimate} />)}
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
                        {waterReport.calculation.fixtures.map(result => (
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
                        {ventilationReport.calculation.rooms.map(room => (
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
                        {ventilationReport.calculation.ducts.map(duct => (
                          <tr key={duct.node.id}>
                            <th scope="row">{duct.node.note || duct.node.type}{duct.shaft ? ` · ${duct.shaft.label}` : ''}</th>
                            <td>{duct.flow} м³/ч</td>
                            <td>Ø{duct.diameter} мм</td>
                            <td>{duct.velocity.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} м/с</td>
                            <td>{duct.length.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м / {duct.pressureLoss.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} Па</td>
                            <td>{duct.withinVelocityLimit ? 'Скорость в пределах модели' : 'Скорость выше лимита'}</td>
                          </tr>
                        ))}
                        {ventilationReport.calculation.shafts.map(result => (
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
                              {finding.rows.map((row, index) => (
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
                            <button type="button" onClick={() => { setFloorId(projectFloor.id); setActiveSection('plan'); setSelected(null); }}>Открыть план</button>
                            <button type="button" onClick={() => renameFloor(projectFloor)}>Переименовать</button>
                            <button type="button" disabled={project.floors.length === 1} onClick={() => deleteFloor(projectFloor)}>Удалить</button>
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
                  <button className="primary-action" type="button" onClick={() => startProject('blank')}>＋ Новый проект</button>
                </div>
                {error && <div className="error-box" role="alert"><strong>Не удалось выполнить действие</strong><span>{error}</span></div>}
                <section className="library-section" aria-labelledby="templates-title">
                  <div className="library-section-heading">
                    <h3 id="templates-title">Типовые планировки</h3>
                    <span>Начните с контура и доработайте его под свой проект</span>
                  </div>
                  <div className="template-grid">
                    {projectTemplates.map(template => (
                      <button className="template-card" key={template.id} type="button" onClick={() => startProject(template.id)}>
                        <span className="template-icon" aria-hidden="true">⌂</span>
                        <strong>{template.name}</strong>
                        <small>{template.description}</small>
                        <span className="template-open">Создать проект <span aria-hidden="true">→</span></span>
                      </button>
                    ))}
                    <button className="template-card demo-template" type="button" onClick={createExample}>
                      <span className="template-icon" aria-hidden="true">◈</span>
                      <strong>Демо · квартира 96 м² · 2 этажа</strong>
                      <small>План, мебель, электрооборудование, ВК, ОВ и магистрали</small>
                      <span className="template-open">Открыть демо <span aria-hidden="true">→</span></span>
                    </button>
                  </div>
                </section>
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
                            <button className="delete-project-button" type="button" aria-label={`Удалить проект ${saved.name}`} onClick={() => deleteSavedProject(saved)}>×</button>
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
      {printSheet && (
        <PrintableEngineeringSheet
          data={printSheet.data}
          planSvg={printSheet.planSvg}
          onClose={() => setPrintSheet(null)}
        />
      )}
    </main>
  );
}

