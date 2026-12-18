// src/components/PrintableEngineeringSheet.tsx — файл целиком, downloadSvg присутствует и подключена к кнопке
import { useRef, useState } from 'react';
import { printSheetLegend, type PrintSheetData } from '../domain/print-sheets';

type Props = {
  data: PrintSheetData;
  planSvg: string;
  onClose: () => void;
};

export default function PrintableEngineeringSheet({ data, planSvg, onClose }: Props) {
  const sheetRef = useRef<HTMLElement>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  async function downloadPdf() {
    const sheet = sheetRef.current;
    if (!sheet || exporting) return;

    setExporting(true);
    setExportError(null);
    setExportMessage(null);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ]);
      const canvas = await html2canvas(sheet, {
        backgroundColor: '#ffffff',
        scale: 1.5,
        logging: false,
        windowHeight: Math.max(window.innerHeight, sheet.scrollHeight),
        windowWidth: Math.max(window.innerWidth, sheet.scrollWidth),
      });
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3', compress: true });
      const margin = 9;
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const contentWidth = pageWidth - margin * 2;
      const contentHeight = pageHeight - margin * 2;
      const sliceHeight = Math.floor(canvas.width * contentHeight / contentWidth);
      const pageCanvas = document.createElement('canvas');
      const context = pageCanvas.getContext('2d');
      if (!context) throw new Error('Не удалось подготовить страницу PDF.');
      pageCanvas.width = canvas.width;

      const safeName = data.projectName
        .replace(/[<>:"/|?*]/g, '_')
        .split('')
        .filter(character => character.charCodeAt(0) >= 32)
        .join('')
        .trim() || 'hemplan';
      for (let top = 0, page = 0; top < canvas.height; page += 1) {
        const height = Math.min(sliceHeight, canvas.height - top);
        pageCanvas.height = height;
        context.clearRect(0, 0, pageCanvas.width, pageCanvas.height);
        context.drawImage(canvas, 0, top, canvas.width, height, 0, 0, canvas.width, height);
        if (page > 0) pdf.addPage('a3', 'landscape');
        pdf.addImage(
          pageCanvas.toDataURL('image/png'),
          'PNG',
          margin,
          margin,
          contentWidth,
          height * contentWidth / canvas.width,
          undefined,
          'FAST',
        );
        top += height;
      }
      pdf.save(`${safeName}-${data.system}.pdf`);
      setExportMessage('PDF создан и отправлен в загрузки браузера.');
    } catch (reason) {
      setExportError(reason instanceof Error ? reason.message : 'Не удалось создать PDF-файл.');
    } finally {
      setExporting(false);
    }
  }

  function downloadSvg() {
    const standalone = planSvg.includes('xmlns')
      ? planSvg
      : planSvg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${standalone}`], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const safeName = data.projectName.replace(/[<>:"/\\|?*]/g, '_').trim() || 'hemplan';
    anchor.href = url;
    anchor.download = `${safeName}-${data.system}.svg`;
    anchor.click();
    URL.revokeObjectURL(url);
    setExportError(null);
    setExportMessage('SVG создан и отправлен в загрузки браузера.');
  }

  return (
    <div className="engineering-sheet-dialog shell-glass-3" role="dialog" aria-modal="true" aria-label={data.title}>
      <div className="engineering-sheet-toolbar">
        <strong>Предпросмотр инженерного листа</strong>
        <div>
          <button type="button" onClick={() => window.print()}>Печать</button>
          <button type="button" onClick={downloadPdf} disabled={exporting}>
            {exporting ? 'Создаётся PDF…' : 'Скачать PDF'}
          </button>
          <button type="button" onClick={downloadSvg}>Скачать SVG</button>
          <button type="button" onClick={onClose} aria-label="Закрыть лист">Закрыть</button>
        </div>
      </div>
      {exportError && <p className="engineering-export-error" role="alert">Ошибка создания PDF: {exportError}</p>}
      {exportMessage && <p className="engineering-export-success" role="status">{exportMessage}</p>}
      <div className="engineering-sheet-scroll">
        <article className="engineering-print-sheet" ref={sheetRef}>
          <header className="sheet-heading">
            <div>
              <strong>ЭЛЕКТРОПЛАН · ИНЖЕНЕРНАЯ ДОКУМЕНТАЦИЯ</strong>
              <h1>{data.title}</h1>
              <p>{data.projectName} · {data.floorName} · этаж {data.floorLevel} · отметка {data.elevation.toFixed(2)} м · {data.generatedAt}</p>
            </div>
            <div className="sheet-system-code">{data.system.toUpperCase()}</div>
          </header>
          <div className="sheet-plan-layout">
            <section className="sheet-plan-block">
              <h2>План этажа · показана выбранная система</h2>
              <div className="sheet-plan" dangerouslySetInnerHTML={{ __html: planSvg }} />
              <p className="sheet-scale-note">Размеры стен и помещений приведены на плане. Масштаб подогнан под лист.</p>
            </section>
            <aside className="sheet-data-block">
              <h2>Основные показатели</h2>
              <dl className="sheet-metrics">
                {data.metrics.map(metric => (
                  <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>
                ))}
              </dl>
              <h2>Высоты и уровни трасс</h2>
              <table className="sheet-table sheet-height-table">
                <thead><tr><th>Наименование</th><th>Высота / уровень</th><th>Кол.</th></tr></thead>
                <tbody>{data.heights.map((row, index) => (
                  <tr key={`${row.name}-${index}`}><td>{row.name}</td><td>{row.level}</td><td>{row.quantity}</td></tr>
                ))}</tbody>
              </table>
              <h2>Условные обозначения</h2>
              <ul className="sheet-legend">
                {printSheetLegend(data.system).map(entry => (
                  <li key={entry.label}><i className="legend-mark" style={{ borderTopColor: entry.color }} />{entry.label}</li>
                ))}
              </ul>
            </aside>
          </div>
          {data.tables.map(table => (
            <section className="sheet-report-block" key={table.title}>
              <h2>{table.title}</h2>
              <table className="sheet-table">
                <thead><tr>{table.headers.map(header => <th key={header}>{header}</th>)}</tr></thead>
                <tbody>{table.rows.length
                  ? table.rows.map((row, index) => <tr key={`${table.title}-${index}`}>{row.map((cell, cellIndex) => <td key={`${cellIndex}-${cell}`}>{cell}</td>)}</tr>)
                  : <tr><td colSpan={table.headers.length}>Данные для этой ведомости отсутствуют.</td></tr>}
                </tbody>
              </table>
            </section>
          ))}
          <section className="sheet-report-block">
            <h2>Примечания</h2>
            <ol className="sheet-notes">
              {data.notes.map(note => <li key={note}>{note}</li>)}
            </ol>
          </section>
          <footer className="sheet-stamp">
            <div><span>Проект</span><strong>{data.projectName}</strong></div>
            <div><span>Раздел</span><strong>{{ elec: 'ЭМ', water: 'ВК', vent: 'ОВ', lighting: 'Освещение', sockets: 'Розетки' }[data.system]}</strong></div>
            <div><span>Этаж / отметка</span><strong>{data.floorLevel} / {data.elevation.toFixed(2)} м</strong></div>
            <div><span>Разработал</span><strong>________________</strong></div>
            <div><span>Проверил</span><strong>________________</strong></div>
            <div><span>Дата выпуска</span><strong>{data.generatedAt}</strong></div>
          </footer>
          <p className="sheet-disclaimer">Предварительный проектный лист. Расчёты и решения подлежат проверке проектировщиком перед монтажом.</p>
        </article>
      </div>
    </div>
  );
}
