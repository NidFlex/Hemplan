import { useMemo, useState } from 'react';
import { catalogCategories, catalogEntries, type CatalogCategory, type CatalogEntry } from '../domain/catalog';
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

function description(entry: CatalogEntry) {
  if (entry.kind === 'item') return `${entry.width.toFixed(2)} × ${entry.depth.toFixed(2)} м${entry.watt ? ` · ${entry.watt} Вт` : ''}`;
  if (entry.kind === 'electrical') return `Электроузел · h=${entry.height.toFixed(2)} м`;
  if (entry.kind === 'water') return `ВК · h=${entry.height.toFixed(2)} м`;
  if (entry.kind === 'shaft') return `Площадь ${entry.area.toFixed(3)} м²`;
  return `ОВ · ${entry.flow ? `${entry.flow} м³/ч` : 'естественная'} · h=${entry.height.toFixed(2)} м`;
}

export default function CatalogPanel({ activeEntryId, library, onChoose, onRemoveLibraryEntry, onSaveCabinet }: Props) {
  const [category, setCategory] = useState<CatalogCategory>('kitchen');
  const [query, setQuery] = useState('');
  const [cabinetOpen, setCabinetOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [initialCabinet, setInitialCabinet] = useState<CabinetModule | undefined>();
  const [cabinetVersion, setCabinetVersion] = useState(0);
  const projectEntries = useMemo(
    () => library.map(libraryEntryToCatalogEntry).filter((entry): entry is CatalogEntry => entry !== null),
    [library],
  );
  const entries = useMemo(() => {
    const source = category === 'my'
      ? projectEntries
      : catalogEntries.filter(entry => entry.category === category);
    return source.filter(entry => entry.label.toLocaleLowerCase('ru-RU').includes(query.trim().toLocaleLowerCase('ru-RU')));
  }, [category, projectEntries, query]);
  const unsupportedLibraryEntries = category === 'my' ? library.length - projectEntries.length : 0;

  function createCabinetFromPhoto(entry: Extract<CatalogEntry, { kind: 'item' }>, features: PhotoFeatures) {
    const preset = entry.itemKind === 'wardrobe' || entry.itemKind === 'cab'
      ? 'tall'
      : entry.itemKind === 'shelf'
        ? 'open'
        : entry.itemKind === 'console'
          ? 'tv'
          : features.hb >= 2 ? 'drawers' : 'base';
    const module = createCabinetModule(preset);
    module.name = entry.label;
    module.W = entry.width;
    module.D = entry.depth;
    module.H = Math.max(0.15, Math.min(2.6, entry.height - module.e - module.p));
    if (entry.color) {
      const channels = entry.color.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
      if (channels) {
        const mixed = channels.slice(1).map(channel => Math.round(Number.parseInt(channel, 16) * 0.88 + 255 * 0.12));
        module.bc = entry.color;
        module.fc = `#${mixed.map(value => value.toString(16).padStart(2, '0')).join('')}`;
      }
    }
    if (features.hb >= 2) {
      module.s = [{ w: 1, t: 'drawers', sh: 0, dr: Math.max(1, Math.min(8, features.hb)), do: 'none', gl: 0 }];
    } else if (features.vb >= 1) {
      module.s = [{ w: 1, t: 'doors', sh: 2, dr: 0, do: features.vb >= 2 ? 'double' : 'single', gl: 0 }];
    }
    setInitialCabinet(module);
    setCabinetVersion(version => version + 1);
    setPhotoOpen(false);
    setCabinetOpen(true);
  }

  return (
    <section className="catalog-panel" aria-label="Каталог объектов">
      <div className="catalog-top-actions">
        <button type="button" aria-expanded={cabinetOpen} onClick={() => { setCabinetOpen(open => !open); setPhotoOpen(false); }}>
          {cabinetOpen ? 'Скрыть конструктор шкафов' : '＋ Конструктор шкафов'}
        </button>
        <button type="button" aria-expanded={photoOpen} onClick={() => { setPhotoOpen(open => !open); setCabinetOpen(false); }}>
          {photoOpen ? 'Скрыть распознавание' : '▧ Распознать по фото'}
        </button>
      </div>
      {photoOpen && (
        <PhotoRecognitionPanel
          onClose={() => setPhotoOpen(false)}
          onPlace={entry => { onChoose(entry); setPhotoOpen(false); }}
          onCreateCabinet={createCabinetFromPhoto}
        />
      )}
      {cabinetOpen && (
        <CabinetConstructor
          key={cabinetVersion}
          initialModule={initialCabinet}
          onSave={onSaveCabinet}
          onPlace={module => { onChoose(cabinetCatalogEntry(module)); setCabinetOpen(false); }}
          onClose={() => setCabinetOpen(false)}
        />
      )}
      <div className="catalog-categories" role="group" aria-label="Категории каталога">
        {catalogCategories.map(item => (
          <button
            type="button"
            aria-pressed={category === item.id}
            className={category === item.id ? 'active' : ''}
            key={item.id}
            onClick={() => setCategory(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>
      <label className="catalog-search">
        <span>Поиск в категории</span>
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Название объекта" />
      </label>
      <div className="catalog-items">
        {entries.map(entry => (
          <article className="catalog-card" key={entry.id}>
            <button
              type="button"
              className={`catalog-item${activeEntryId === entry.id ? ' selected' : ''}`}
              aria-pressed={activeEntryId === entry.id}
              onClick={() => onChoose(entry)}
            >
              <span className="catalog-symbol" aria-hidden="true">{entry.kind === 'item' ? '▧' : entry.kind === 'electrical' ? '⚡' : entry.kind === 'water' ? '💧' : entry.kind === 'shaft' ? '▦' : '◉'}</span>
              <strong>{entry.label}</strong>
              <small>{description(entry)}</small>
            </button>
            {entry.kind === 'item' && entry.libraryId && (
              <button type="button" className="catalog-remove" onClick={() => onRemoveLibraryEntry(entry.libraryId!)}>Удалить из моих</button>
            )}
          </article>
        ))}
        {!entries.length && <p className="catalog-empty">В этой категории совпадений нет.</p>}
      </div>
      {unsupportedLibraryEntries > 0 && (
        <p className="catalog-warning" role="status">
          Не удалось показать пользовательских объектов: {unsupportedLibraryEntries}. Записи сохранены в проекте и доступны в JSON.
        </p>
      )}
      <p className="catalog-help">Выберите объект, затем щёлкните по плану. Q/E поворачивает мебель, Shift оставляет режим для серии размещений, Esc отменяет.</p>
    </section>
  );
}
