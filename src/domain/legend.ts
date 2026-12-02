export type LegendEntry = { color: string; label: string };

export const systemLegend: LegendEntry[] = [
  { color: '#5d8fff', label: 'Розетки 220 В' },
  { color: '#ffca64', label: 'Освещение' },
  { color: '#ff9e3d', label: 'Силовые 380 В' },
  { color: '#20e3d6', label: 'Слаботочка' },
  { color: '#56c9d8', label: 'Вода ХВ/ГВ' },
  { color: '#8793a4', label: 'Канализация' },
  { color: '#a4d17c', label: 'Вентиляция' },
  { color: '#d7854c', label: 'Магистрали' },
  { color: '#ff3d8a', label: 'Конфликт / нет питания' },
];

const byLabel = (label: string): LegendEntry => {
  const entry = systemLegend.find(candidate => candidate.label === label);
  if (!entry) throw new RangeError(`Неизвестная система легенды: ${label}`);
  return entry;
};

export function printSheetLegend(system: 'elec' | 'water' | 'vent' | 'lighting' | 'sockets'): LegendEntry[] {
  const trunk = byLabel('Магистрали');
  const conflict = byLabel('Конфликт / нет питания');
  const rows: LegendEntry[] = [
    { color: '#8fa0bd', label: system === 'elec' ? 'Стены и проёмы' : 'Стены, проёмы, мебель' },
  ];
  if (system === 'elec') {
    rows.push(
      { color: '#ffac57', label: 'Электрощит' },
      { color: '#a777ff', label: 'Распределительные коробки' },
      byLabel('Розетки 220 В'),
      byLabel('Освещение'),
      byLabel('Силовые 380 В'),
      byLabel('Слаботочка'),
      { ...trunk, label: 'Магистрали ЭМ (пучки)' },
    );
  } else if (system === 'water') {
    rows.push(
      byLabel('Вода ХВ/ГВ'),
      byLabel('Канализация'),
      { ...trunk, label: 'Магистрали ВК' },
    );
  } else if (system === 'vent') {
    rows.push(
      byLabel('Вентиляция'),
      { ...trunk, label: 'Магистрали ОВ' },
    );
  } else if (system === 'lighting') {
    rows.push(
      byLabel('Освещение'),
      { color: '#ff5d7a', label: 'Группа выключатель → светильники (пунктир)' },
    );
  } else {
    rows.push(
      byLabel('Розетки 220 В'),
      byLabel('Силовые 380 В'),
      byLabel('Слаботочка'),
      { color: '#8290a5', label: 'Рамки и посты (блоки механизмов)' },
    );
  }
  rows.push(conflict);
  return rows;
}