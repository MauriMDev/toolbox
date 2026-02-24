#!/usr/bin/env node
/**
 * Renderizador de Reportes Semanales - Herramienta standalone
 *
 * Uso:
 *   node render-report.js --repo <path> --output <dir> --from 2026-02-23 --to 2026-02-27 --week-number 3 --content /tmp/report-content.json
 *
 * Argumentos requeridos:
 *   --repo <path>    Ruta absoluta al repositorio git
 *   --output <dir>   Directorio donde guardar el PDF generado
 *   --content <file> Ruta al JSON de contenido generado por Claude Code
 *
 * El archivo JSON debe seguir el schema generado por el slash command /reporte-semanal.
 */

const { execSync } = require('child_process');
const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

// Semana 1 del proyecto = 9 de Febrero 2026
const PROJECT_START = new Date('2026-02-09');

// === FECHAS ===
function getWeekRange(offsetWeeks = 0) {
  const now = new Date();
  const day = now.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday - offsetWeeks * 7);
  monday.setHours(0, 0, 0, 0);
  const friday = new Date(monday);
  friday.setDate(monday.getDate() + 4);
  friday.setHours(23, 59, 59, 999);
  return { monday, friday };
}

function toYMD(date) {
  return date.toISOString().split('T')[0];
}

const MONTHS_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const MONTHS_SHORT = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function getProjectWeekNumber(monday) {
  const diffMs = monday - PROJECT_START;
  const diffWeeks = Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000));
  return Math.max(1, diffWeeks + 1);
}

// === GIT ===
function getCommitsInRange(repoPath, fromDate, toDate) {
  try {
    const from = toYMD(fromDate);
    const to = toYMD(toDate);
    const cmd = `git -C "${repoPath}" log --after="${from} 00:00:00" --before="${to} 23:59:59" --format="%H|%ad|%s" --date=format:"%Y-%m-%d" --reverse`;
    const output = execSync(cmd, { encoding: 'utf-8' }).trim();
    if (!output) return [];
    return output.split('\n').filter(Boolean).map(line => {
      const [hash, date, ...subjectParts] = line.split('|');
      return { hash, date, subject: subjectParts.join('|') };
    });
  } catch (e) {
    console.error('Error leyendo commits:', e.message);
    return [];
  }
}

function getWeekStats(repoPath, fromDate, toDate) {
  try {
    const from = toYMD(fromDate);
    const to = toYMD(toDate);
    const cmd = `git -C "${repoPath}" log --after="${from} 00:00:00" --before="${to} 23:59:59" --numstat --format=""`;
    const output = execSync(cmd, { encoding: 'utf-8' }).trim();
    let added = 0, deleted = 0;
    const files = new Set();
    output.split('\n').filter(Boolean).forEach(line => {
      const parts = line.split('\t');
      if (parts.length === 3 && parts[0] !== '-') {
        added += parseInt(parts[0]) || 0;
        deleted += parseInt(parts[1]) || 0;
        files.add(parts[2]);
      }
    });
    return { added, deleted, files: files.size };
  } catch (e) {
    return { added: 0, deleted: 0, files: 0 };
  }
}

// === HTML TEMPLATE ===
function generateHTML(reportData, weekRange, stats, commits, weekNumber) {
  const { monday, friday } = weekRange;
  const monthName = capitalize(MONTHS_ES[friday.getMonth()]);
  const dateRangeText = `Semana del ${monday.getDate()} al ${friday.getDate()} de ${monthName} ${friday.getFullYear()}`;

  const now = new Date();
  const generatedDate = `${now.getDate()} de ${capitalize(MONTHS_ES[now.getMonth()])}, ${now.getFullYear()}`;
  const percentComplete = Math.round((weekNumber / 12) * 100);

  const daysHTML = reportData.dias.map(dia => `
    <h2>${dia.titulo}</h2>
    ${dia.secciones.map(sec => `
      <h3>${sec.titulo}</h3>
      ${sec.descripcion ? `<p class="section-desc">${sec.descripcion}</p>` : ''}
      <ul>
        ${sec.items.map(item => `<li>${item}</li>`).join('\n')}
      </ul>
    `).join('')}
  `).join('');

  const funcHTML = reportData.funcionalidades.map(f => `
    <tr>
      <td>${f.funcionalidad}</td>
      <td>${f.descripcion}</td>
      <td>${f.beneficio}</td>
    </tr>
  `).join('');

  const estadoHTML = reportData.estado_proyecto.map(e => `
    <tr>
      <td>${e.componente}</td>
      <td>${e.estado}</td>
    </tr>
  `).join('');

  const metricasData = [
    ['Commits realizados', commits.length.toString()],
    ['Archivos modificados', stats.files.toLocaleString('es-MX')],
    ['Líneas agregadas', stats.added.toLocaleString('es-MX')],
    ['Líneas eliminadas', stats.deleted.toLocaleString('es-MX')],
    ['Avance del proyecto', `~${percentComplete}% completado (Semana ${weekNumber} de 12)`],
  ];

  const metricasHTML = metricasData.map(([m, v]) => `
    <tr><td>${m}</td><td>${v}</td></tr>
  `).join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Reporte Semanal - AI Comunication</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
      font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
      font-size: 11pt;
      color: #333333;
      line-height: 1.6;
    }

    /* --- PORTADA --- */
    .cover-page {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      text-align: center;
      padding: 60px 40px;
      page-break-after: always;
    }

    .cover-spacer { flex: 1; }

    .cover-title {
      font-size: 30pt;
      font-weight: bold;
      color: #111111;
      margin-bottom: 18px;
      line-height: 1.2;
    }

    .cover-subtitle {
      font-size: 30pt;
      font-weight: bold;
      color: #111111;
      margin-bottom: 28px;
      line-height: 1.2;
    }

    .cover-date {
      font-size: 13pt;
      color: #999999;
      margin-bottom: 70px;
    }

    .cover-line {
      width: 65%;
      height: 2px;
      background-color: #1a56db;
      margin: 0 auto;
    }

    /* --- CONTENIDO --- */
    .content-page {
      padding: 10px 0;
    }

    h2 {
      color: #1a56db;
      font-size: 16pt;
      font-weight: bold;
      margin-top: 32px;
      margin-bottom: 14px;
      line-height: 1.3;
    }

    h2:first-child { margin-top: 0; }

    h3 {
      font-size: 12pt;
      font-weight: bold;
      color: #111111;
      margin-top: 18px;
      margin-bottom: 8px;
    }

    p {
      margin-bottom: 10px;
      text-align: justify;
    }

    p.section-desc {
      color: #444;
      margin-bottom: 6px;
    }

    ul {
      margin: 4px 0 12px 0;
      padding: 0;
      list-style: none;
    }

    ul li {
      padding-left: 16px;
      position: relative;
      margin-bottom: 5px;
      line-height: 1.5;
    }

    ul li::before {
      content: "•";
      position: absolute;
      left: 0;
      color: #333;
    }

    /* --- TABLAS --- */
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 14px 0 24px 0;
      font-size: 10.5pt;
    }

    thead tr { background-color: #1e3a8a; }

    thead th {
      color: white;
      padding: 10px 14px;
      text-align: left;
      font-weight: bold;
    }

    tbody tr:nth-child(odd) td  { background-color: #f5f3e8; }
    tbody tr:nth-child(even) td { background-color: #ffffff; }

    tbody td {
      padding: 9px 14px;
      color: #333;
      vertical-align: top;
    }

    /* --- FOOTER --- */
    .footer {
      border-top: 1px solid #cccccc;
      margin-top: 50px;
      padding-top: 14px;
      text-align: center;
      font-style: italic;
      color: #888888;
      font-size: 10pt;
    }

    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>

  <!-- PORTADA -->
  <div class="cover-page">
    <div class="cover-spacer"></div>
    <div class="cover-title">Reporte Semanal</div>
    <div class="cover-subtitle">AI Comunication</div>
    <div class="cover-date">${dateRangeText}</div>
    <div class="cover-spacer"></div>
    <div class="cover-line"></div>
  </div>

  <!-- CONTENIDO -->
  <div class="content-page">

    <h2>Resumen Ejecutivo</h2>
    <p>${reportData.resumen_ejecutivo}</p>

    ${daysHTML}

    <h2>Funcionalidades Principales Implementadas</h2>
    <table>
      <thead>
        <tr>
          <th>Funcionalidad</th>
          <th>Descripción</th>
          <th>Beneficio</th>
        </tr>
      </thead>
      <tbody>${funcHTML}</tbody>
    </table>

    <h2>Métricas de Progreso</h2>
    <table>
      <thead>
        <tr><th>Métrica</th><th>Valor</th></tr>
      </thead>
      <tbody>${metricasHTML}</tbody>
    </table>

    <h2>Estado Actual del Proyecto</h2>
    <table>
      <thead>
        <tr><th>Componente</th><th>Estado</th></tr>
      </thead>
      <tbody>${estadoHTML}</tbody>
    </table>

    <h2>Próximos Pasos Sugeridos</h2>
    <ul>
      ${reportData.proximos_pasos.map(p => `<li>${p}</li>`).join('\n')}
    </ul>

    <div class="footer">Documento generado el ${generatedDate}</div>

  </div>
</body>
</html>`;
}

// === PDF ===
async function generatePDF(html, outputPath) {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    await page.pdf({
      path: outputPath,
      format: 'A4',
      margin: { top: '25mm', bottom: '25mm', left: '20mm', right: '20mm' },
      printBackground: true,
    });
  } finally {
    await browser.close();
  }
}

// === NOMBRE DEL ARCHIVO ===
function getReportFilename(monday, friday) {
  const fromDay = String(monday.getDate()).padStart(2, '0');
  const toDay = String(friday.getDate()).padStart(2, '0');
  const month = MONTHS_SHORT[friday.getMonth()];
  const year = friday.getFullYear();
  return `Reporte_Semanal_${fromDay}-${toDay}_${month}_${year}.pdf`;
}

// === MAIN ===
async function main() {
  const args = process.argv.slice(2);
  let repoPath = null;
  let outputDir = null;
  let fromDate = null;
  let toDate = null;
  let weekNumber = null;
  let contentFile = null;
  let offsetWeeks = 0;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--repo' && args[i + 1]) {
      repoPath = args[i + 1];
      i++;
    } else if (args[i] === '--output' && args[i + 1]) {
      outputDir = args[i + 1];
      i++;
    } else if (args[i] === '--from' && args[i + 1]) {
      fromDate = new Date(args[i + 1]);
      i++;
    } else if (args[i] === '--to' && args[i + 1]) {
      toDate = new Date(args[i + 1]);
      i++;
    } else if (args[i] === '--week-number' && args[i + 1]) {
      weekNumber = parseInt(args[i + 1]);
      i++;
    } else if (args[i] === '--content' && args[i + 1]) {
      contentFile = args[i + 1];
      i++;
    } else if (args[i] === '--week' && args[i + 1]) {
      offsetWeeks = parseInt(args[i + 1]);
      i++;
    }
  }

  // Validar argumentos requeridos
  if (!repoPath) {
    console.error('\nError: Se requiere --repo <ruta-al-repositorio-git>');
    console.error('Ejemplo: node render-report.js --repo "D:\\proyects\\mi-proyecto" --output "D:\\reportes" --content /tmp/content.json\n');
    process.exit(1);
  }

  if (!outputDir) {
    console.error('\nError: Se requiere --output <directorio-de-salida>');
    console.error('Ejemplo: node render-report.js --repo "D:\\proyects\\mi-proyecto" --output "D:\\reportes" --content /tmp/content.json\n');
    process.exit(1);
  }

  if (!contentFile) {
    console.error('\nError: Se requiere --content <ruta-al-json>');
    console.error('Ejemplo: node render-report.js --repo "D:\\proyects\\mi-proyecto" --output "D:\\reportes" --content /tmp/content.json\n');
    process.exit(1);
  }

  if (!fs.existsSync(contentFile)) {
    console.error(`\nError: No se encontro el archivo de contenido: ${contentFile}\n`);
    process.exit(1);
  }

  // Determinar rango de fechas
  let weekRange;
  if (fromDate && toDate) {
    weekRange = { monday: fromDate, friday: toDate };
  } else {
    weekRange = getWeekRange(offsetWeeks);
  }

  const { monday, friday } = weekRange;

  if (!weekNumber) {
    weekNumber = getProjectWeekNumber(monday);
  }

  console.log('\nGenerando reporte semanal...');
  console.log(`Repo: ${repoPath}`);
  console.log(`Periodo: ${toYMD(monday)} -> ${toYMD(friday)}`);
  console.log(`Semana ${weekNumber} del proyecto\n`);

  // Crear carpeta de salida si no existe
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Leer stats de git para las metricas
  console.log('Leyendo estadisticas de git...');
  const commits = getCommitsInRange(repoPath, monday, friday);
  const stats = getWeekStats(repoPath, monday, friday);
  console.log(`  ${commits.length} commits encontrados`);
  console.log(`  ${stats.files} archivos modificados`);
  console.log(`  +${stats.added} / -${stats.deleted} lineas\n`);

  // Leer JSON de contenido generado por Claude Code
  console.log('Leyendo contenido del reporte...');
  const reportData = JSON.parse(fs.readFileSync(contentFile, 'utf-8'));
  console.log('  Contenido cargado\n');

  // Generar HTML
  console.log('Generando HTML...');
  const html = generateHTML(reportData, weekRange, stats, commits, weekNumber);
  console.log('  HTML generado\n');

  // Generar PDF
  const filename = getReportFilename(monday, friday);
  const outputPath = path.join(outputDir, filename);

  console.log('Convirtiendo a PDF...');
  await generatePDF(html, outputPath);

  console.log(`\nReporte generado: ${outputPath}\n`);
}

main().catch(err => {
  console.error('\nError:', err.message);
  process.exit(1);
});
