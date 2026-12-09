import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import type {
  Project,
  Floor,
  Item,
} from '../domain/types';
import type { CatalogEntry } from '../domain/catalog';
import type { Selection } from '../components/Plan2D';
import type { CabinetModule } from '../domain/cabinet';
import type { PrintSheetData } from '../domain/print-sheets';
import type { ProjectVariantSlot } from '../domain/project-workflows';
import type { ProjectTemplateId } from '../domain/project-templates';
import { migrateProject } from '../domain/migrations';
import { createProjectFromTemplate } from '../domain/project-templates';
import { createStarterProject } from '../domain/seed';
import {
  addProjectFloor,
  removeProjectFloor,
  renameProjectFloor,
  saveProjectVariant,
  restoreProjectVariant,
} from '../domain/project-workflows';
import { saveItemToProjectLibrary } from '../domain/project-library';
import { cabinetLibraryEntry } from '../domain/cabinet';
import { autoWaterNodes, autoVentilationNodes } from '../domain/engineering';
import { autoLinkFloor } from '../domain/network';
import { buildTrunks } from '../domain/trunks';

export type WorkspaceSection =
  | 'plan'
  | 'floors'
  | 'settings'
  | 'electrical'
  | 'board'
  | 'specification'
  | 'estimate'
  | 'water'
  | 'ventilation'
  | 'audit';

export type Tool = 'select' | 'wall' | 'arc' | 'room' | 'contour' | 'poly' | 'measure' | 'delete' | 'route' | 'trunk' | 'place';
export type PlanView = '2d' | '3d';

const PROJECT_STORAGE_KEY = 'electroplan:projects:v1';
const MAX_HISTORY = 120;
const MAX_SAVED_PROJECTS = 12;

interface PrintSheetState {
  data: PrintSheetData;
  planSvg: string;
}

interface ElectroplanState {
  // ===== Данные проекта =====
  project: Project | null;
  savedProjects: Project[];
  storageError: string | null;

  // ===== UI-состояние =====
  activeSection: WorkspaceSection;
  planView: PlanView;
  floorId: string;
  tool: Tool;
  catalogOpen: boolean;
  placementEntry: CatalogEntry | null;
  selected: Selection;
  showHeatmap: boolean;
  printSheet: PrintSheetState | null;
  notice: string;
  error: string | null;
  loading: boolean;

  // ===== История (undo/redo) =====
  history: Project[];
  historyIndex: number;

  // ===== Actions: проекты =====
  setProject: (project: Project | null) => void;
  startProject: (templateId: ProjectTemplateId) => void;
  startCustomProject: (project: Project) => void;
  openSavedProject: (saved: Project) => void;
  deleteSavedProject: (id: string) => void;
  createExample: () => void;
  importProject: (raw: unknown) => void;
  showProjectLibrary: () => void;

  // ===== Actions: пол =====
  setActiveFloor: (floorId: string) => void;
  updateFloor: (update: (floor: Floor) => Floor, options?: { skipHistory?: boolean }) => void;
  createFloor: (copyLayout: boolean) => void;
  renameFloor: (floorId: string, name: string) => void;
  deleteFloor: (floorId: string) => void;

  // ===== Actions: варианты =====
  storeVariant: (slot: ProjectVariantSlot) => void;
  openVariant: (slot: ProjectVariantSlot) => void;

  // ===== Actions: UI =====
  setActiveSection: (section: WorkspaceSection) => void;
  setPlanView: (view: PlanView) => void;
  setTool: (tool: Tool) => void;
  setCatalogOpen: (open: boolean) => void;
  select: (selection: Selection) => void;
  toggleHeatmap: () => void;
  setPrintSheet: (sheet: PrintSheetState | null) => void;
  setNotice: (notice: string) => void;
  setError: (error: string | null) => void;
  setLoading: (loading: boolean) => void;
  updateSetting: (key: string, value: string | number | boolean) => void;

  // ===== Actions: размещение =====
  beginCatalogPlacement: (entry: CatalogEntry) => void;
  cancelCatalogPlacement: () => void;

  // ===== Actions: библиотека =====
  saveSelectedItemToLibrary: (item: Item) => void;
  removeLibraryEntry: (id: string) => void;
  saveCabinetToLibrary: (module: CabinetModule) => void;

  // ===== Actions: инженерные операции =====
  runAutoRoute: () => void;
  runAutoWater: () => void;
  runAutoVentilation: () => void;
  runBuildTrunks: () => void;
  runClearRoutes: () => void;

  // ===== Actions: история =====
  pushHistory: () => void;
  undo: () => void;
  redo: () => void;

  // ===== Вспомогательное =====
  getActiveFloor: () => Floor | null;
  persistNow: () => void;
}

function writeSavedProjectsToStorage(projects: Project[]): void {
  window.localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(projects));
}

export const useStore = create<ElectroplanState>()(
  devtools(
    persist(
      (set, get) => ({
        // ===== Начальное состояние =====
        project: null,
        savedProjects: [],
        storageError: null,

        activeSection: 'plan',
        planView: '2d',
        floorId: '',
        tool: 'select',
        catalogOpen: false,
        placementEntry: null,
        selected: null,
        showHeatmap: false,
        printSheet: null,
        notice: '',
        error: null,
        loading: false,

        history: [],
        historyIndex: -1,

        // ===== Проекты =====
        setProject: (project) => set({ project }),

        startProject: (templateId) => {
          get().persistNow();
          const next = createProjectFromTemplate(templateId);
          set({
            project: next,
            floorId: next.floors[0]?.id ?? '',
            selected: null,
            tool: 'select',
            planView: '2d',
            activeSection: 'plan',
            error: null,
            notice: '',
            history: [next],
            historyIndex: 0,
          });
        },

        startCustomProject: (project) => {
          get().persistNow();
          set({
            project,
            floorId: project.floors[0]?.id ?? '',
            selected: null,
            tool: 'select',
            planView: '2d',
            activeSection: 'plan',
            error: null,
            notice: '',
            history: [project],
            historyIndex: 0,
          });
        },

        openSavedProject: (saved) => {
          get().persistNow();
          set({
            project: saved,
            floorId: saved.floors[0]?.id ?? '',
            selected: null,
            tool: 'select',
            planView: '2d',
            activeSection: 'plan',
            error: null,
            notice: '',
            history: [saved],
            historyIndex: 0,
          });
        },

        deleteSavedProject: (id) => {
          if (!window.confirm('Удалить проект из этого браузера?')) return;
          const next = get().savedProjects.filter((p) => p.id !== id);
          try {
            writeSavedProjectsToStorage(next);
            set({ savedProjects: next, storageError: null });
          } catch (reason) {
            set({
              storageError:
                reason instanceof Error
                  ? `Не удалось удалить проект: ${reason.message}`
                  : 'Не удалось удалить проект',
            });
          }
        },

        createExample: () => {
          get().persistNow();
          const next = createStarterProject();
          set({
            project: next,
            floorId: next.floors[0].id,
            selected: null,
            tool: 'select',
            planView: '2d',
            activeSection: 'plan',
            error: null,
            notice: '',
            history: [next],
            historyIndex: 0,
          });
        },

        importProject: (raw) => {
          get().persistNow();
          try {
            const nextProject = migrateProject(raw) as Project;
            set({
              project: nextProject,
              floorId: nextProject.floors[0]?.id ?? '',
              selected: null,
              tool: 'select',
              planView: '2d',
              activeSection: 'plan',
              error: null,
              notice: '',
              history: [nextProject],
              historyIndex: 0,
            });
          } catch (reason) {
            set({
              error:
                reason instanceof Error
                  ? reason.message
                  : 'Не удалось прочитать файл проекта',
            });
          }
        },

        showProjectLibrary: () => {
          get().persistNow();
          set({ project: null, selected: null, error: null });
        },

        // ===== Пол =====
        setActiveFloor: (floorId) => set({ floorId, selected: null }),

        updateFloor: (update, options) => {
          const { project, floorId } = get();
          if (!project) return;
          set({
            project: {
              ...project,
              updatedAt: new Date().toISOString(),
              floors: project.floors.map((floor) =>
                floor.id === floorId ? update(floor) : floor
              ),
            },
          });
          // Промежуточные кадры перетаскивания не пишутся в историю:
          // отмена возвращает объект сразу в исходное положение (один жест = один шаг).
          if (!options?.skipHistory) get().pushHistory();
        },

        createFloor: (copyLayout) => {
          const { project } = get();
          const floor = get().getActiveFloor();
          if (!project || !floor) return;
          const result = addProjectFloor(project, floor, copyLayout);
          set({
            project: result.project,
            floorId: result.floorId,
            selected: null,
            tool: 'select',
            planView: '2d',
            activeSection: 'plan',
            error: null,
            notice: copyLayout
              ? 'Создан этаж с копией стен и проёмов'
              : 'Создан новый пустой этаж',
          });
          get().pushHistory();
        },

        renameFloor: (floorId, name) => {
          const { project } = get();
          if (!project) return;
          try {
            set({ project: renameProjectFloor(project, floorId, name), error: null });
            get().pushHistory();
          } catch (reason) {
            set({
              error:
                reason instanceof Error
                  ? reason.message
                  : 'Не удалось переименовать этаж',
            });
          }
        },

        deleteFloor: (floorId) => {
          const { project } = get();
          if (!project || !window.confirm('Удалить этаж и его данные?')) return;
          try {
            const result = removeProjectFloor(project, floorId);
            const currentFloorId = get().floorId;
            set({
              project: result.project,
              floorId: currentFloorId === floorId ? result.activeFloorId : currentFloorId,
              selected: null,
              error: null,
            });
            get().pushHistory();
          } catch (reason) {
            set({
              error:
                reason instanceof Error ? reason.message : 'Не удалось удалить этаж',
            });
          }
        },

        // ===== Варианты =====
        storeVariant: (slot) => {
          const { project } = get();
          if (!project) return;
          set({
            project: saveProjectVariant(project, slot),
            notice: `Вариант ${slot} сохранён вместе со всеми этажами и настройками`,
            error: null,
          });
        },

        openVariant: (slot) => {
          const { project, floorId } = get();
          if (!project) return;
          try {
            const restored = restoreProjectVariant(project, slot);
            set({
              project: restored,
              floorId: restored.floors.some((f) => f.id === floorId)
                ? floorId
                : restored.floors[0].id,
              selected: null,
              error: null,
              notice: `Вариант ${slot} восстановлен`,
            });
            get().pushHistory();
          } catch (reason) {
            set({
              error:
                reason instanceof Error
                  ? reason.message
                  : `Не удалось открыть вариант ${slot}`,
            });
          }
        },

        // ===== UI =====
        setActiveSection: (section) => set({ activeSection: section }),
        setPlanView: (view) => set({ planView: view }),
        setTool: (tool) => set({ tool }),
        setCatalogOpen: (open) => set({ catalogOpen: open }),
        select: (selection) => set({ selected: selection }),
        toggleHeatmap: () => set((state) => ({ showHeatmap: !state.showHeatmap })),
        setPrintSheet: (sheet) => set({ printSheet: sheet }),
        setNotice: (notice) => set({ notice }),
        setError: (error) => set({ error }),
        setLoading: (loading) => set({ loading }),

        updateSetting: (key, value) => {
          const { project } = get();
          if (!project) return;
          set({
            project: {
              ...project,
              updatedAt: new Date().toISOString(),
              settings: { ...project.settings, [key]: value },
            },
            error: null,
          });
          get().pushHistory();
        },

        // ===== Размещение =====
        beginCatalogPlacement: (entry) => {
          set({
            placementEntry: entry,
            tool: 'place',
            planView: '2d',
            selected: null,
            catalogOpen: false,
          });
        },

        cancelCatalogPlacement: () => {
          set({ placementEntry: null, tool: 'select' });
        },

        // ===== Библиотека =====
        saveSelectedItemToLibrary: (item) => {
          const { project } = get();
          if (!project || project.library.some((e) => e.id === item.id)) return;
          set({
            project: {
              ...project,
              updatedAt: new Date().toISOString(),
              library: [...project.library, saveItemToProjectLibrary(item)],
            },
            notice: `«${item.label}» сохранён в библиотеку этого проекта`,
          });
        },

        removeLibraryEntry: (id) => {
          const { project } = get();
          if (!project) return;
          set({
            project: {
              ...project,
              updatedAt: new Date().toISOString(),
              library: project.library.filter((entry) => entry.id !== id),
            },
          });
        },

        saveCabinetToLibrary: (module) => {
          const { project } = get();
          if (!project) return;
          const entry = cabinetLibraryEntry(module);
          set({
            project: {
              ...project,
              updatedAt: new Date().toISOString(),
              library: [...project.library, entry],
            },
            notice: `«${module.name}» сохранён в библиотеку этого проекта`,
          });
        },

        // ===== Инженерные операции =====
        runAutoRoute: () => {
          const { project } = get();
          const floor = get().getActiveFloor();
          if (!project || !floor) return;
          const updated = autoLinkFloor(floor, project.circuits);
          get().updateFloor(() => updated);
          set({ notice: 'Авторазводка выполнена' });
        },

        runAutoWater: () => {
          const floor = get().getActiveFloor();
          if (!floor) return;
          const result = autoWaterNodes(floor);
          if (result.added) get().updateFloor(() => result.floor);
          set({
            notice: result.added
              ? `Автокомплект ВК: добавлено приборов — ${result.added}`
              : 'Автокомплект ВК: все подходящие приборы уже подключены',
          });
        },

        runAutoVentilation: () => {
          const floor = get().getActiveFloor();
          const { project } = get();
          if (!floor) return;
          const result = autoVentilationNodes(floor, project?.settings);
          if (result.addedNodes || result.addedShafts) {
            get().updateFloor(() => result.floor);
          }
          set({
            notice: `Автокомплект ОВ: узлов — ${result.addedNodes}, шахт — ${result.addedShafts}`,
          });
        },

        runBuildTrunks: () => {
          const floor = get().getActiveFloor();
          if (!floor) return;
          const updated = buildTrunks(floor);
          get().updateFloor(() => updated);
          set({ notice: `Магистрали: построено пучков — ${updated.trunks.length}` });
        },

        runClearRoutes: () => {
          const floor = get().getActiveFloor();
          if (!floor) return;
          get().updateFloor((current) => ({
            ...current,
            links: [],
            trunks: current.trunks.filter((trunk) => trunk.manual),
          }));
          set({ notice: 'Автоматические трассы очищены. Ручные магистрали сохранены.' });
        },

        // ===== История =====
        pushHistory: () => {
          const { project, history, historyIndex } = get();
          if (!project) return;
          const newHistory = [
            ...history.slice(0, historyIndex + 1),
            project,
          ].slice(-MAX_HISTORY);
          set({ history: newHistory, historyIndex: newHistory.length - 1 });
        },

        undo: () => {
          const { history, historyIndex } = get();
          if (historyIndex <= 0) return;
          const previous = history[historyIndex - 1];
          if (!previous) return;
          set({ project: previous, historyIndex: historyIndex - 1 });
        },

        redo: () => {
          const { history, historyIndex } = get();
          if (historyIndex >= history.length - 1) return;
          const next = history[historyIndex + 1];
          if (!next) return;
          set({ project: next, historyIndex: historyIndex + 1 });
        },

        // ===== Вспомогательное =====
        getActiveFloor: () => {
          const { project, floorId } = get();
          if (!project) return null;
          return (
            project.floors.find((f) => f.id === floorId) ?? project.floors[0] ?? null
          );
        },

        persistNow: () => {
          const { project, savedProjects } = get();
          if (!project) return;
          try {
            const saved = { ...project, updatedAt: new Date().toISOString() };
            const next = [
              saved,
              ...savedProjects.filter((p) => p.id !== saved.id),
            ].slice(0, MAX_SAVED_PROJECTS);
            writeSavedProjectsToStorage(next);
            set({ savedProjects: next, storageError: null });
          } catch (reason) {
            set({
              storageError:
                reason instanceof Error
                  ? `Автосохранение не выполнено: ${reason.message}`
                  : 'Автосохранение не выполнено. Скачайте проект JSON-файлом.',
            });
          }
        },
      }),
      {
        name: 'electroplan-storage',
        partialize: (state) => ({
          savedProjects: state.savedProjects,
        }),
        merge: (persistedState: unknown, currentState: ElectroplanState): ElectroplanState => {
          const persisted = persistedState as { savedProjects?: unknown[] } | null | undefined;
          let savedProjects = currentState.savedProjects;
          if (persisted && Array.isArray(persisted.savedProjects)) {
            savedProjects = persisted.savedProjects
              .map((raw: unknown) => {
                try {
                  return migrateProject(raw) as Project;
                } catch {
                  return null;
                }
              })
              .filter((p): p is Project => p !== null);
          }
          return { ...currentState, savedProjects };
        },
      }
    ),
    { name: 'ElectroplanStore' }
  )
);