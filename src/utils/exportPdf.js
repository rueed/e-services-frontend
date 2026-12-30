// "Export PDF": builds a clean A4 page off-screen, takes a picture of it with
// html2canvas and saves it as a .pdf file with jsPDF (a real download, no print window).
// The browser draws the text first, so Arabic and English both come out right.
// Both libraries are loaded only when the button is clicked, to keep the app small.

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const STYLES = `
  .pdf-doc, .pdf-doc * { box-sizing: border-box; }
  .pdf-doc { width: 794px; padding: 40px; background: #fff; font-family: 'Segoe UI', system-ui, -apple-system, Arial, sans-serif; color: #0c1c3a; }
  .pdf-doc .head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #062e66; padding-bottom: 14px; margin-bottom: 20px; }
  .pdf-doc .brand { font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #062e66; }
  .pdf-doc h1 { margin: 4px 0 0; font-size: 26px; }
  .pdf-doc .meta { text-align: right; font-size: 12px; color: #23344f; line-height: 1.7; }
  .pdf-doc .status { display: inline-block; height: 18px; line-height: 18px; padding: 0 10px; margin: 3px 0; vertical-align: middle; border-radius: 999px; background: #062e66; color: #fff; font-size: 11px; font-weight: 700; }
  .pdf-doc .obj { border: 1px solid #dbe4f0; border-left: 4px solid #062e66; border-radius: 8px; padding: 14px 16px; margin-bottom: 12px; }
  .pdf-doc .obj h2 { margin: 0 0 6px; font-size: 16px; }
  .pdf-doc .num { display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 50%; background: #e8eef7; color: #062e66; font-size: 12px; margin-right: 6px; }
  .pdf-doc .desc { margin: 0 0 8px; font-size: 13px; color: #23344f; white-space: pre-line; }
  .pdf-doc .dates { font-size: 12px; color: #5b6b84; }
  .pdf-doc .weight { color: #23344f; }
  .pdf-doc .weight b { color: #062e66; }
  .pdf-doc .rating { margin-top: 8px; font-size: 12px; }
  .pdf-doc .rating b { color: #062e66; }
  .pdf-doc .foot { margin-top: 24px; font-size: 11px; color: #8a9ab3; text-align: center; }
`;

// draws the HTML off-screen and saves it as an A4 PDF (more pages if it is long)
async function savePdf(fileName, body) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  const holder = document.createElement('div');
  holder.style.position = 'fixed';
  holder.style.left = '-10000px';
  holder.style.top = '0';
  holder.innerHTML = `<style>${STYLES}</style><div class="pdf-doc" dir="auto">${body}</div>`;
  document.body.appendChild(holder);
  // html2canvas finds where text sits with a hidden <img> in this page. Tailwind's base CSS
  // makes every img a block, which throws that off: all text came out a few pixels too low
  // (the status pill's text was cut off and the name above ran into it). Undo it while drawing.
  const baselineFix = document.createElement('style');
  baselineFix.textContent = 'img { display: inline !important; vertical-align: baseline !important; }';
  document.head.appendChild(baselineFix);

  try {
    const canvas = await html2canvas(holder.querySelector('.pdf-doc'), { scale: 2, backgroundColor: '#ffffff' });
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imageHeight = (canvas.height * pageWidth) / canvas.width;
    const image = canvas.toDataURL('image/png');

    // one long picture, shifted up by one page height for every extra page
    let y = 0;
    pdf.addImage(image, 'PNG', 0, y, pageWidth, imageHeight);
    while (imageHeight + y > pageHeight + 1) {
      y -= pageHeight;
      pdf.addPage();
      pdf.addImage(image, 'PNG', 0, y, pageWidth, imageHeight);
    }
    pdf.save(fileName);
  } finally {
    baselineFix.remove();
    holder.remove();
  }
}

// objectives = the API objects; options = { employeeName, status, formatDate, ratingLabel }
export function exportObjectivesPdf(objectives, { employeeName, status, formatDate, durationText, ratingLabel }) {
  const cards = objectives
    .map((o, i) => {
      const start = String(o.startDate || '').slice(0, 10);
      const end = String(o.endDate || '').slice(0, 10);
      const duration = durationText(start, end);
      // the same "Weight N%" as on the Objectives page cards, only when one is set
      const weight = o.weight != null ? ` &nbsp;·&nbsp; <span class="weight">Weight <b>${escapeHtml(o.weight)}%</b></span>` : '';
      const ratings = [
        o.selfRating != null ? `Self-rating: <b>${o.selfRating}/5</b> (${escapeHtml(ratingLabel(o.selfRating))})` : '',
        o.managerRating != null ? `Manager's rating: <b>${o.managerRating}/5</b> (${escapeHtml(ratingLabel(o.managerRating))})` : '',
      ].filter(Boolean).join(' &nbsp;·&nbsp; ');
      return `
        <div class="obj">
          <h2><span class="num">${i + 1}</span>${escapeHtml(o.title)}</h2>
          ${o.description ? `<p class="desc">${escapeHtml(o.description)}</p>` : ''}
          <div class="dates">${escapeHtml(formatDate(start))} → ${escapeHtml(formatDate(end))}${duration ? ` &nbsp;·&nbsp; ${escapeHtml(duration)}` : ''}${weight}</div>
          ${ratings ? `<div class="rating">${ratings}</div>` : ''}
        </div>`;
    })
    .join('');

  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  // which set this is: "2026 · Version 2" (all objectives in the list share it)
  const version = objectives.reduce((max, o) => Math.max(max, o.version ?? 0), 0);
  const yearName = objectives.find((o) => o.yearName)?.yearName;
  const versionLine = version ? [yearName, `Version ${version}`].filter(Boolean).join(' · ') : '';
  const body = `
    <div class="head">
      <div>
        <div class="brand">E-Services · Performance</div>
        <h1>My Objectives</h1>
      </div>
      <div class="meta">
        <div><b>${escapeHtml(employeeName)}</b></div>
        <div>${objectives.length} objective(s) ${status ? `&nbsp;<span class="status">${escapeHtml(status)}</span>` : ''}</div>
        ${versionLine ? `<div>${escapeHtml(versionLine)}</div>` : ''}
        <div>Exported on ${today}</div>
      </div>
    </div>
    ${cards || '<p>No objectives yet.</p>'}
    <div class="foot">Generated from E-Services Performance</div>`;

  const safeName = (employeeName || 'my').trim().replace(/\s+/g, '-');
  return savePdf(`objectives-${safeName}-${new Date().toISOString().slice(0, 10)}.pdf`, body);
}
