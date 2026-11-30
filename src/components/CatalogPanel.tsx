import { useMemo, useState } from 'react';
import {
  catalogCategories,
  catalogEntries,
  type CatalogCategory,
  type CatalogEntry,
} from '../domain/catalog';
import { cabinetCatalogEntry, createCabinetModule, type CabinetModule } from '../domain/cabinet';
import { libraryEntryToCatalogEntry } from '../domain/project-library';
import CabinetConstructor from './CabinetConstructor';
import PhotoRecognitionPanel from './PhotoRecognitionPanel';
import type { PhotoFeatures } from '../domain/photo-recognition';

type Props = {
  activeEntryId: string | null;
  library: Record<string, unknown>[];
  onChoose: (entry: CatalogEntry) => void;
  onRemoveLibraryEntry: (id: string) => void;
  onSaveCabinet: (module: CabinetModule) => void;
};

const symbols: Record<string, string> = {
  fridge: '❄', cooktop: '🔥', oven: '♨', hood: '🌀', microwave: '◉',
  sink: '◉', dishwasher: '≋', coffee: '☕', stool: '▢',
  bed: '▭', sofa: '▬', desk: '▤', chair: '◫', wardrobe: '▥',
  nightstand: '▫', console: '▭', rug: '▦', plant: '❋', lamp: '✺',
  tub: '◻', shower: '◈', wc: '◉', basin: '◉', bidet: '◉',
  washer: '⊚', dryer: '⊚', boiler: '◉', 'towel-rail': '≡',
  tv: '▣', screen: '▭', projector: '◉', soundbar: '▬',
  speaker: '◉', router: '◉', 'robot-vacuum': '◔', 'air-conditioner': '❄',
  charger: '⚡',
  panel: '⊞', 'junction-box': '⊞', outlet: '⊙', 'outlet-380': '⚡',
  usb: '⊙', 'smart-outlet': '⊙', switch: '⌁', 'pass-switch': '⌁',
  light: '✳', spot: '✦', led: '≋', sensor: '◉',
  rj45: '⌘', 'tv-antenna': '⌁', hdmi: '⌁',
  'power-outlet': '⚡', 'ac-outlet': '❄',
  'water-point': '◍', 'cold-water': '◍', 'hot-water': '◍', drain: '⊘',
  fan: '❋', grille: '▦', 'kitchen-hood': '❋', 'supply-valve': '◈',
  'vent-shaft': '▥',
  module: '▦',
};

function symbolFor(entry: CatalogEntry): string {
  if (entry.kind === 'item') return symbols[entry.itemKind] ?? '▢';
  if (entry.kind === 'electrical') return symbols[entry.nodeKind] ?? '⊙';
  if (entry.kind === 'water') return symbols[entry.nodeType] ?? '◍';
  if (entry.kind === 'shaft') return '▥';
  return symbols[entry.nodeType] ?? '❋';
}

function sizeLabel(entry: CatalogEntry): string {
  if (entry.kind === 'item') {
    return `${Math.round(entry.width * 100)}×${Math.round(entry.depth * 100)}×${Math.round(entry.height * 100)} см`;
  }
  if (entry.kind === 'electrical') return `h=${(entry.height).toFixed(2)} м`;
  if (entry.kind === 'water') return `h=${entry.height.toFixed(2)} м · Ø${entry.drainDiameter || '—'}`;
  if (entry.kind === 'shaft') return `Ø${Math.round(Math.sqrt(entry.area / Math.PI) * 2000)} мм`;
  return `Ø${entry.diameter} мм`;
}

function matchesSearch(entry: CatalogEntry, query: string): boolean {
  const q = query.toLowerCase().trim();
  if (!q) return true;
  if (entry.label.toLowerCase().includes(q)) return true;
  if (entry.kind === 'item' && entry.itemKind.includes(q)) return true;
  if (entry.kind === 'electrical' && entry.nodeKind.includes(q)) return true;
  if (entry.kind === 'water' && entry.nodeType.includes(q)) return true;
  if (entry.kind === 'ventilation' && entry.nodeType.includes(q)) return true;
  return false;
}

function categoryOf(entry: CatalogEntry): CatalogCategory {
  return entry.category;
}

export default function CatalogPanel({
  activeEntryId,
  library,
  onChoose,
  onRemoveLibraryEntry,
  onSaveCabinet,
}: Props) {
  const [activeCategory, setActiveCategory] = useState<CatalogCategory>('kitchen');
  const [search, setSearch] = useState('');
  const [cabinetOpen, setCabinetOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [cabinetInitial, setCabinetInitial] = useState<CabinetModule | undefined>(undefined);

  const libraryEntries = useMemo(() => {
    return library
      .map(entry => libraryEntryToCatalogEntry(entry))
      .filter((entry): entry is CatalogEntry => entry !== null);
  }, [library]);

  const baseEntries = useMemo(() => {
    if (activeCategory === 'my') return [];
    return catalogEntries.filter(entry => entry.category === activeCategory);
  }, [activeCategory]);

  const visibleEntries = useMemo(() => {
    const source = activeCategory === 'my' ? libraryEntries : baseEntries;
    if (!search.trim()) return source;
    return source.filter(entry => matchesSearch(entry, search));
  }, [activeCategory, baseEntries, libraryEntries, search]);

  function handlePlaceCabinet(module: CabinetModule) {
    const entry = cabinetCatalogEntry(module);
    onChoose(entry);
    setCabinetOpen(false);
    setCabinetInitial(undefined);
  }

  function handleSaveCabinet(module: CabinetModule) {
    onSaveCabinet(module);
  }

  function handlePhotoCreateCabinet(
    entry: Extract<CatalogEntry, { kind: 'item' }>,
    features: PhotoFeatures,
  ) {
    const initial = createCabinetModule('base');
    initial.W = entry.width;
    initial.D = entry.depth;
    initial.H = entry.height;
    initial.name = entry.label;
    if (features.pal[0]) {
      initial.bc = features.pal[0].c;
      initial.fc = features.pal[0].c;
    }
    setCabinetInitial(initial);
    setPhotoOpen(false);
    setCabinetOpen(true);
  }

  return (
    <div className="catalog-panel">
      <div className="catalog-top-actions">
        <button type="button" onClick={() => { setCabinetInitial(undefined); setCabinetOpen(true); }}>
          ✚ Свой шкаф
        </button>
        <button type="button" onClick={() => setPhotoOpen(true)}>
          📷 По фото
        </button>
      </div>

      <div className="catalog-categories">
        {catalogCategories.map(category => (
          <button
            key={category.id}
            type="button"
            className={activeCategory === category.id ? 'active' : ''}
            onClick={() => { setActiveCategory(category.id); setSearch(''); }}
          >
            {category.name}
          </button>
        ))}
      </div>

      <div className="catalog-search">
        <span>Поиск</span>
        <input
          type="search"
          placeholder="Название или тип объекта"
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
      </div>

      <div className="catalog-items">
        {visibleEntries.map(entry => {
          const isActive = activeEntryId === entry.id;
          const isFromLibrary = entry.id.startsWith('library-');
          const libraryId = isFromLibrary ? entry.id.slice('library-'.length) : null;
          return (
            <div className="catalog-card" key={entry.id}>
              <button
                type="button"
                className={`catalog-item${isActive ? ' selected' : ''}`}
                onClick={() => onChoose(entry)}
                title={entry.label}
              >
                <span className="catalog-symbol" aria-hidden="true">{symbolFor(entry)}</span>
                <strong>{entry.label}</strong>
                <small>{sizeLabel(entry)}</small>
              </button>
              {isFromLibrary && libraryId && (
                <button
                  type="button"
                  className="catalog-remove"
                  onClick={() => onRemoveLibraryEntry(libraryId)}
                >
                  Удалить из моих
                </button>
              )}
            </div>
          );
        })}
        {!visibleEntries.length && (
          <p className="catalog-empty">
            {activeCategory === 'my'
              ? 'В вашей библиотеке пока нет объектов. Выберите предмет на плане и нажмите «Сохранить в мою библиотеку».'
              : 'По вашему запросу ничего не найдено.'}
          </p>
        )}
      </div>

      <p className="catalog-help">
        Клик по карточке — размещение на плане · Shift+клик — серия · Q/E — поворот · Esc — отмена
      </p>

      {cabinetOpen && (
        <div className="catalog-modal-backdrop" onClick={() => { setCabinetOpen(false); setCabinetInitial(undefined); }}>
          <div className="catalog-modal" onClick={event => event.stopPropagation()}>
            <CabinetConstructor
              initialModule={cabinetInitial}
              onSave={handleSaveCabinet}
              onPlace={handlePlaceCabinet}
              onClose={() => { setCabinetOpen(false); setCabinetInitial(undefined); }}
            />
          </div>
        </div>
      )}

      {photoOpen && (
        <div className="catalog-modal-backdrop" onClick={() => setPhotoOpen(false)}>
          <div className="catalog-modal catalog-modal-wide" onClick={event => event.stopPropagation()}>
            <PhotoRecognitionPanel
              onClose={() => setPhotoOpen(false)}
              onPlace={entry => { onChoose(entry); setPhotoOpen(false); }}
              onCreateCabinet={handlePhotoCreateCabinet}
            />
          </div>
        </div>
      )}
    </div>
  );
}