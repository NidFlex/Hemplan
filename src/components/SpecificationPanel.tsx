import { specificationToCsv, type SpecificationRow } from '../domain/commercial';

type Props = {
  projectName: string;
  rows: SpecificationRow[];
};

function downloadCsv(projectName: string, rows: SpecificationRow[]) {
  const blob = new Blob([specificationToCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const fileName = projectName.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'electroplan';
  anchor.href = url;
  anchor.download = `${fileName}-specification.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 400);
}

export default function SpecificationPanel({ projectName, rows }: Props) {
  return (
    <section className="rooms-panel commercial-panel" aria-labelledby="specification-title">
      <div className="panel-title">
        <span id="specification-title">СПЕЦИФИКАЦИЯ ОБОРУДОВАНИЯ И МАТЕРИАЛОВ</span>
        <span>ГОСТ 21.613 · {rows.length} позиций</span>
      </div>
      <div className="commercial-actions">
        <p>Позиции собраны из текущего проекта и расчётов ЭМ, ВК, ОВ.</p>
        <button type="button" onClick={() => downloadCsv(projectName, rows)}>Скачать CSV ↓</button>
      </div>
      <div className="electrical-table-wrap">
        <table className="electrical-table specification-table">
          <thead><tr><th>Поз.</th><th>Обозначение</th><th>Наименование</th><th>Марка</th><th>Артикул</th><th>Кол.</th><th>Ед.</th><th>Примечание</th></tr></thead>
          <tbody>
            {rows.map(row => (
              <tr key={`${row.position}-${row.designation}`}>
                <td>{row.position}</td>
                <td>{row.designation}</td>
                <td>{row.name}</td>
                <td>{row.brand}</td>
                <td>{row.article}</td>
                <td>{row.quantity}</td>
                <td>{row.unit}</td>
                <td>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="empty-rooms">Для этого проекта спецификация пуста.</p>}
      </div>
      <p className="electrical-disclaimer">Предварительная комплектовочная ведомость. Марки и артикулы требуют проверки по фактической комплектации и региональным условиям поставки.</p>
    </section>
  );
}
