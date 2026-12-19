import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  classifyPhoto,
  createPhotoCatalogEntry,
  extractPhotoFeatures,
  getPhotoProfile,
  photoObjectKinds,
  photoObjectLabels,
  type PhotoFeatures,
  type PhotoFilter,
  type PhotoObjectKind,
} from '../domain/photo-recognition';
import type { CatalogEntry } from '../domain/catalog';

type Props = {
  onClose: () => void;
  onPlace: (entry: CatalogEntry) => void;
  onCreateCabinet: (entry: Extract<CatalogEntry, { kind: 'item' }>, features: PhotoFeatures) => void;
};

type PhotoAnalysis = {
  source: string;
  fileName: string;
  width: number;
  height: number;
  features: PhotoFeatures;
};

const filters: Array<{ value: PhotoFilter; label: string }> = [
  { value: 'auto', label: 'Все типы' },
  { value: 'furn', label: 'Мебель' },
  { value: 'tech', label: 'Техника' },
  { value: 'bath', label: 'Сантехника' },
  { value: 'deco', label: 'Декор' },
];

const cabinetKinds = new Set<PhotoObjectKind>(['commode', 'wardrobe', 'cab', 'night', 'shelf', 'console']);

export default function PhotoRecognitionPanel({ onClose, onPlace, onCreateCabinet }: Props) {
  const [analysis, setAnalysis] = useState<PhotoAnalysis | null>(null);
  const [filter, setFilter] = useState<PhotoFilter>('auto');
  const [selectedKind, setSelectedKind] = useState<PhotoObjectKind | null>(null);
  const [heightOverride, setHeightOverride] = useState<number | null>(null);
  const [depthOverride, setDepthOverride] = useState<number | null>(null);
  const [label, setLabel] = useState<string | null>(null);
  const [colorOverride, setColorOverride] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const imageUrl = useRef<string | null>(null);
  const requestId = useRef(0);
  const suggestions = useMemo(
    () => analysis ? classifyPhoto(analysis.features, filter) : [],
    [analysis, filter],
  );
  const kind = selectedKind ?? suggestions[0]?.kind ?? null;
  const profile = kind ? getPhotoProfile(kind) : null;
  const height = profile ? heightOverride ?? Math.max(0.2, Math.min(2.6, profile.height)) : 0;
  const depth = profile ? depthOverride ?? profile.depth : 0;
  const color = colorOverride ?? analysis?.features.pal[0]?.c ?? '#B07C46';
  const catalogEntry = analysis && kind && profile
    ? createPhotoCatalogEntry(kind, analysis.features, height, depth, label ?? profile.label, color)
    : null;

  useEffect(() => () => {
    requestId.current++;
    if (imageUrl.current) URL.revokeObjectURL(imageUrl.current);
  }, []);

  const loadPhoto = useCallback(async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Выберите файл изображения.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('Изображение превышает ограничение 15 МБ.');
      return;
    }
    const currentRequest = ++requestId.current;
    setBusy(true);
    setError('');
    setSelectedKind(null);
    setHeightOverride(null);
    setDepthOverride(null);
    setLabel(null);
    setColorOverride(null);
    setFilter('auto');
    const source = URL.createObjectURL(file);
    if (imageUrl.current) URL.revokeObjectURL(imageUrl.current);
    imageUrl.current = source;
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('Не удалось декодировать изображение.'));
        image.src = source;
      });
      if (currentRequest !== requestId.current) return;
      if (image.naturalWidth < 1 || image.naturalHeight < 1) throw new Error('В изображении отсутствуют пиксельные данные.');
      const scale = Math.min(240 / image.naturalWidth, 240 / image.naturalHeight, 1);
      const width = Math.max(8, Math.round(image.naturalWidth * scale));
      const height = Math.max(8, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Браузер не предоставил 2D-контекст для анализа изображения.');
      context.drawImage(image, 0, 0, width, height);
      const pixels = context.getImageData(0, 0, width, height).data;
      const features = extractPhotoFeatures(width, height, pixels);
      setAnalysis({ source, fileName: file.name, width, height, features });
    } catch (reason) {
      if (currentRequest === requestId.current) {
        setAnalysis(null);
        setError(reason instanceof Error ? reason.message : 'Не удалось обработать изображение.');
      }
    } finally {
      if (currentRequest === requestId.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    const pasteImage = (event: ClipboardEvent) => {
      const clipboard = event.clipboardData;
      const file = clipboard
        ? Array.from(clipboard.items)
          .filter(item => item.type.startsWith('image/'))
          .map(item => item.getAsFile())
          .find((item): item is File => item !== null) ?? Array.from(clipboard.files).find(item => item.type.startsWith('image/'))
        : undefined;
      if (file) {
        event.preventDefault();
        void loadPhoto(file);
      }
    };
    document.addEventListener('paste', pasteImage);
    return () => document.removeEventListener('paste', pasteImage);
  }, [loadPhoto]);

  function chooseKind(value: string) {
    setSelectedKind(value as PhotoObjectKind);
    setHeightOverride(null);
    setDepthOverride(null);
    setColorOverride(null);
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    void loadPhoto(event.dataTransfer.files[0]);
  }

  return (
    <section
      className="photo-recognition"
      aria-label="Распознавание объекта по фотографии"
      onDragOver={event => event.preventDefault()}
      onDrop={handleDrop}
    >
      <header className="photo-header">
        <div><strong>РАСПОЗНАВАНИЕ ПО ФОТО</strong><small>Локальный анализ изображения · 40 типов v43</small></div>
        <button type="button" aria-label="Закрыть распознавание" onClick={onClose}>×</button>
      </header>
      <div className="photo-upload-row">
        <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}>
          {busy ? 'Анализ…' : 'Выбрать фото'}
        </button>
        <span>Перетащите изображение сюда или вставьте его из буфера обмена (Ctrl+V).</span>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          aria-label="Выбрать изображение объекта"
          onChange={event => { void loadPhoto(event.target.files?.[0]); event.target.value = ''; }}
        />
      </div>
      {error && <p className="photo-error" role="alert">{error}</p>}
      {analysis && (
        <div className="photo-workspace">
          <div className="photo-image-column">
            <div className="photo-image-frame">
              <img src={analysis.source} alt={`Исходное изображение: ${analysis.fileName}`} />
              <svg viewBox={`0 0 ${analysis.width} ${analysis.height}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
                <rect
                  x={analysis.features.bounds.x + 0.5}
                  y={analysis.features.bounds.y + 0.5}
                  width={Math.max(0, analysis.features.bounds.width - 1)}
                  height={Math.max(0, analysis.features.bounds.height - 1)}
                  fill="none"
                  stroke="#A6FF3D"
                  strokeWidth="1.5"
                />
                {analysis.features.horizontalPeaks.map(value => (
                  <line key={`h-${value}`} x1={analysis.features.bounds.x} y1={value} x2={analysis.features.bounds.x + analysis.features.bounds.width} y2={value} stroke="#ff3d8a" strokeWidth="0.7" />
                ))}
                {analysis.features.verticalPeaks.map(value => (
                  <line key={`v-${value}`} x1={value} y1={analysis.features.bounds.y} x2={value} y2={analysis.features.bounds.y + analysis.features.bounds.height} stroke="#20e3d6" strokeWidth="0.7" />
                ))}
                {analysis.features.ring > 0.45 && (
                  <ellipse
                    cx={analysis.features.bounds.x + analysis.features.bounds.width / 2}
                    cy={analysis.features.bounds.y + analysis.features.bounds.height / 2}
                    rx={analysis.features.ringRadius}
                    ry={analysis.features.ringRadius * 0.95}
                    fill="none"
                    stroke="#ffc53d"
                    strokeWidth="1.5"
                  />
                )}
              </svg>
            </div>
            <div className="photo-diagnostics">
              <strong>{analysis.fileName}</strong>
              <span>Пропорции {analysis.features.ar.toFixed(2)}:1</span>
              <span>Заполнение {Math.round(analysis.features.fill * 100)}%</span>
              <span>Детализация {Math.round(analysis.features.edge * 100)}%</span>
            </div>
            <div className="photo-palette" aria-label="Цвета на фото">
              {analysis.features.pal.map(sample => (
                <button
                  type="button"
                  key={sample.c}
                  aria-label={`Выбрать цвет ${sample.c}`}
                  aria-pressed={color === sample.c}
                  title={`${sample.c} · ${sample.n} пикс.`}
                  style={{ backgroundColor: sample.c }}
                  onClick={() => setColorOverride(sample.c)}
                />
              ))}
            </div>
          </div>
          <div className="photo-controls">
            <label className="photo-field">
              <span>Искать среди</span>
              <select value={filter} onChange={event => { setFilter(event.target.value as PhotoFilter); setSelectedKind(null); }}>
                {filters.map(item => <option value={item.value} key={item.value}>{item.label}</option>)}
              </select>
            </label>
            <div className="photo-suggestions">
              <strong>Рекомендации</strong>
              {suggestions.slice(0, 3).map((suggestion, index) => (
                <button
                  type="button"
                  key={suggestion.kind}
                  className={kind === suggestion.kind ? 'active' : ''}
                  onClick={() => chooseKind(suggestion.kind)}
                >
                  <span>{index + 1}. {photoObjectLabels[suggestion.kind]}</span>
                  <small>{Math.round(suggestion.confidence * 100)}% · {suggestion.reasons.slice(0, 2).join(', ') || 'сходство признаков'}</small>
                </button>
              ))}
            </div>
            {/* Честная подпись (§5.8, §13.6): локальная эвристика, не нейросеть */}
            <p className="photo-disclaimer">Локальный анализ изображения, не нейросеть.</p>
            <label className="photo-field">
              <span>Тип объекта</span>
              <select value={kind ?? ''} onChange={event => chooseKind(event.target.value)}>
                {photoObjectKinds.map(value => <option value={value} key={value}>{photoObjectLabels[value]}</option>)}
              </select>
            </label>
            {profile && catalogEntry && (
              <>
                <label className="photo-field">
                  <span>Название</span>
                  <input value={label ?? profile.label} onChange={event => setLabel(event.target.value)} maxLength={80} />
                </label>
                <label className="photo-range">
                  <span>Высота <b>{Math.round(height * 100)} см</b></span>
                  <input type="range" min="10" max="260" value={Math.round(height * 100)} onChange={event => setHeightOverride(Number(event.target.value) / 100)} />
                </label>
                <label className="photo-range">
                  <span>Глубина <b>{Math.round(depth * 100)} см</b></span>
                  <input type="range" min="5" max="120" value={Math.round(Math.max(0.05, Math.min(1.2, depth)) * 100)} onChange={event => setDepthOverride(Number(event.target.value) / 100)} />
                </label>
                <div className="photo-dimensions">
                  <span>Ширина по пропорциям</span>
                  <strong>{Math.round(catalogEntry.width * 100)} × {Math.round(depth * 100)} × {Math.round(height * 100)} см</strong>
                </div>
                <div className="photo-actions">
                  {cabinetKinds.has(kind) && (
                    <button type="button" onClick={() => onCreateCabinet(catalogEntry, analysis.features)}>Доработать в конструкторе</button>
                  )}
                  <button type="button" className="primary" onClick={() => onPlace(catalogEntry)}>Добавить на план</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {!analysis && !error && <p className="photo-empty">Выберите фотографию предмета. Обработка выполняется в браузере; изображение не отправляется на сервер.</p>}
    </section>
  );
}
