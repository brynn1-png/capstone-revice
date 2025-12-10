/*
 * Section Bar Chart Module
 * Provides simple vertical bar chart that visualizes counts per section (grade)
 * Attach functions to window.SectionBarChart for non-module consumers
 */

// ========================================
// Timezone Conversion Helpers (UTC +0 to UTC +8 / Asia/Manila)
// ========================================

/**
 * Convert UTC timestamp to Philippines timezone string (Asia/Manila - UTC +8)
 * @param {Date|string} utcDate - UTC timestamp
 * @returns {string} Formatted datetime string in Philippines timezone
 */
function convertToPhilippineTime(utcDate) {
  try {
    return new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(new Date(utcDate));
  } catch (err) {
    console.warn('Error converting to Philippine time:', err);
    return new Date(utcDate).toString();
  }
}

/**
 * Get a Date object adjusted to Philippines timezone (UTC +8)
 * @param {Date|string} utcDate - UTC timestamp
 * @returns {Date} Date object adjusted by +8 hours
 */
function getPhilippineDate(utcDate) {
  try {
    const utcTime = new Date(utcDate);
    return new Date(utcTime.getTime() + (8 * 60 * 60 * 1000));
  } catch (err) {
    console.warn('Error getting Philippine date:', err);
    return new Date(utcDate);
  }
}

/**
 * Format a UTC timestamp to Philippines timezone with custom format
 * @param {Date|string} utcDate - UTC timestamp
 * @param {string} format - Format string (e.g., 'YYYY-MM-DD HH:mm:ss')
 * @returns {string} Formatted datetime
 */
function formatPhilippineDateTime(utcDate, format = 'YYYY-MM-DD HH:mm:ss') {
  const ph = getPhilippineDate(utcDate);
  const year = ph.getUTCFullYear();
  const month = String(ph.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ph.getUTCDate()).padStart(2, '0');
  const hours = String(ph.getUTCHours()).padStart(2, '0');
  const minutes = String(ph.getUTCMinutes()).padStart(2, '0');
  const seconds = String(ph.getUTCSeconds()).padStart(2, '0');
  
  return format
    .replace('YYYY', year)
    .replace('MM', month)
    .replace('DD', day)
    .replace('HH', hours)
    .replace('mm', minutes)
    .replace('ss', seconds);
}

// helper: group attendance by grade/section, counting unique students
function computeCounts(attendanceArray = []) {
  const uniqueStudents = {};
  if (typeof window !== 'undefined' && window.DEBUG_BARGRAPH) {
    try { console.debug('computeCounts called with', (attendanceArray || []).length, 'records'); } catch(e){}
  }
  console.log('DEBUG: computeCounts input records:', attendanceArray);
  attendanceArray.forEach(record => {
    // prefer 'grade' but fallback to 'section' and normalize to friendly label
    const raw = (record.grade || record.section || 'Unknown').toString().trim();
    const rawLower = raw.toLowerCase();
    let section;
    // numeric grade: '3' -> 'Grade 3'
    if (/^\d+$/.test(raw)) {
      section = 'Grade ' + Number(raw);
    } else if (/^grade\s*\d+$/i.test(raw)) {
      section = 'Grade ' + raw.match(/\d+/)[0];
    } else if (/junior\s*kinder|jr\.?\s*kinder/i.test(raw)) {
      section = 'Junior Kinder';
    } else if (/^kinder$/i.test(raw)) {
      section = 'Kinder';
    } else {
      // Default to Title Case for clarity
      section = raw.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    }
    // Consider 'present' status only (case-insensitive), and accept 'scanned'.
    // Allow variations like 'present (manual)', 'PRESENT', etc. Trim whitespace for safety.
    const status = (record.status || record.attendance || '').toString().toLowerCase().trim();
      let isPresent = false;
      // If there's an explicit boolean field `present`, use it.
      if (typeof record.present === 'boolean') {
        isPresent = record.present;
      }
      // If status string exists, inspect for known values
      if (!isPresent && status) {
        const normalized = status.trim().toLowerCase();
        // Accept substrings 'present' and 'scanned', or truthy numeric/boolean strings
        if (normalized.includes('present') || normalized.includes('scanned') || ['1', 'true', 't'].includes(normalized)) {
          isPresent = true;
        }
      }
      // If still not present and no explicit status, treat a record as present if it has a timestamp
      if (!isPresent && !status) {
        isPresent = Boolean(record.scanned_at || record.timestamp);
    }
    if (!isPresent) return; // count only present scans

    // Use student_id or fallback to rfid_tag or student_name for uniqueness
    const studentId = record.student_id || record.rfid_tag || record.student_name;
    if (!studentId) return; // skip if no unique identifier

    if (!uniqueStudents[section]) {
      uniqueStudents[section] = new Set();
    }
    uniqueStudents[section].add(studentId);
  });
  // Convert to array with unique counts
  const array = Object.keys(uniqueStudents).map(section => ({ section, count: uniqueStudents[section].size }));
  console.log('DEBUG: uniqueStudents map:', uniqueStudents);
  console.log('DEBUG: computeCounts result', array);
  if (typeof window !== 'undefined' && window.DEBUG_BARGRAPH) {
    try { console.debug('computeCounts result', array); } catch(e){}
  }
  // sort by count desc then name
  array.sort((a, b) => b.count - a.count || a.section.localeCompare(b.section));
  return array;
}

function buildBarChartMarkup(container, counts, options = {}) {
  container.innerHTML = '';
  // Accept null/undefined; if not array, treat as empty set — we'll still render
  // the axis and labels using the grade order so it always appears.
  if (!Array.isArray(counts)) counts = [];
  // Allow a maximum cap to be passed as an option (e.g. { max: 20 })
  const cap = Number(options.max) || 0;
  // Grade ordering: default to Junior Kinder, Kinder, Grade 1..6 if not explicitly provided.
  const DEFAULT_GRADE_ORDER = ['Junior Kinder', 'Kinder', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6'];
  const gradeOrder = Array.isArray(options.order) && options.order.length ? options.order : DEFAULT_GRADE_ORDER;
  // Build a map for counts and ensure grades for the provided gradeOrder exist
  const countsMap = counts.reduce((m, c) => {
    m[c.section] = (m[c.section] || 0) + Number(c.count || 0);
    return m;
  }, {});
  // Start with ordered grades
  const finalCounts = gradeOrder.map(g => ({ section: g, count: countsMap[g] || 0 }));
  // Append any additional sections not in the known grade order
  Object.keys(countsMap).forEach(s => {
    if (!gradeOrder.includes(s)) finalCounts.push({ section: s, count: countsMap[s] });
  });

  // Allow a maximum cap to be passed as an option (e.g. { max: 20 })
  const max = Math.max(...finalCounts.map(c => c.count), 1, cap);

  // Prepare counts as the final ordered set for rendering
  counts = finalCounts;

  // Sort by provided grade order if available. Unknown sections are pushed to the end.
  counts.sort((a, b) => {
    const ai = gradeOrder.indexOf(a.section);
    const bi = gradeOrder.indexOf(b.section);
    if (ai === -1 && bi === -1) return 0; // keep relative order
    if (ai === -1) return 1; // a after b
    if (bi === -1) return -1; // a before b
    return ai - bi;
  });
  const chart = document.createElement('div');
  chart.className = 'bar-chart';
  // If no students are present at all, show an empty state overlay with axis preserved
  let totalPresent = counts.reduce((s, c) => s + Number(c.count || 0), 0);
  // Fallback: if computeCounts returned zero totals, parse the attendance table DOM
  // and extract unique student counts from visible rows (helps when records are missing `status` or `grade` fields)
  if (totalPresent === 0 && typeof document !== 'undefined') {
    try {
      const rows = Array.from(document.querySelectorAll('#rfid-scans-tbody tr:not(.empty-state)'));
      if (rows && rows.length) {
        const uniquePerGrade = {};
        let fallbackTotal = 0;
        rows.forEach((r) => {
          // grade is 4th column (0-based index 3) in the rfid-scans-table used on this page
          const gradeCell = r.cells && r.cells[3] ? r.cells[3].textContent.trim() : '';
          const statusCell = r.cells && r.cells[4] ? r.cells[4].textContent.trim() : '';
          const rfidCell = r.cells && r.cells[1] ? r.cells[1].textContent.trim() : '';
          const nameCell = r.cells && r.cells[0] ? r.cells[0].textContent.trim() : '';
          const isPresentRow = statusCell.toLowerCase().includes('present') || statusCell.toLowerCase().includes('scanned');
          if (!isPresentRow) return;
          const normalizedGrade = (gradeCell || 'Unknown');
          const uniqueId = rfidCell || nameCell;
          if (!uniqueId) return; // skip if no identifier
          if (!uniquePerGrade[normalizedGrade]) uniquePerGrade[normalizedGrade] = new Set();
          uniquePerGrade[normalizedGrade].add(uniqueId);
        });
        // Build fallbackMap with unique counts
        const fallbackMap = {};
        Object.keys(uniquePerGrade).forEach(grade => {
          fallbackMap[grade] = uniquePerGrade[grade].size;
          fallbackTotal += fallbackMap[grade];
        });
        if (fallbackTotal > 0) {
          // rebuild finalCounts using the fallback map (map keys to standard names if possible)
          finalCounts.forEach(fc => { fc.count = fallbackMap[fc.section] || 0; });
          // append any new grades found in fallbackMap not in finalCounts
          Object.keys(fallbackMap).forEach(k => {
            if (!finalCounts.find(f => f.section === k)) finalCounts.push({ section: k, count: fallbackMap[k] });
          });
          counts = finalCounts;
          totalPresent = fallbackTotal;
        }
      }
    } catch (e) {
      // ignore fallback errors
    }
  }
  if (totalPresent === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No attendance yet';
    chart.appendChild(empty);
  }
  // Add a grid overlay for horizontal lines and y-axis labels
  const grid = document.createElement('div');
  grid.className = 'bar-chart-grid';
  chart.appendChild(grid);
  // Optional debug details (visible when options.debug or window.DEBUG_BARGRAPH)
  const showDebug = options.debug || (typeof window !== 'undefined' && window.DEBUG_BARGRAPH);
  if (showDebug) {
    const dbg = document.createElement('div');
    dbg.className = 'bar-chart-debug';
    dbg.style.padding = '8px 0 0 0';
    dbg.style.fontSize = '0.8rem';
    dbg.style.color = 'var(--text-muted)';
    dbg.style.textAlign = 'center';
    dbg.textContent = `Total present: ${totalPresent} — ${counts.map(c => `${c.section}:${c.count}`).join(', ')}`;
    chart.appendChild(dbg);
  }
  // for wide layout, put bars and axis into separate containers
  const barsContainer = document.createElement('div');
  barsContainer.className = 'bar-items';
  counts.forEach(item => {
    const itemEl = document.createElement('div');
    itemEl.className = 'bar-item';
    const barEl = document.createElement('div');
    const isZero = Number(item.count) === 0;
    barEl.className = 'bar' + (isZero ? ' bar-empty' : '');
    if (isZero) {
      barEl.setAttribute('aria-hidden', 'true');
    }
    // Initialize bar height to 0 so we can animate and later compute actual height
    // using the rendered container's height (ensures correct size even if the
    // container wasn't measured yet when DOM was being constructed).
    barEl.style.height = '0px';
    barEl.style.maxHeight = '100%';
    // Add aria
    barEl.setAttribute('role', 'img');
    barEl.setAttribute('aria-label', `${item.count} present in ${item.section}`);
    // Allow keyboard focus and tooltip for accessibility
    barEl.setAttribute('tabindex', '0');
    barEl.setAttribute('title', `${item.count} present in ${item.section}`);

    const countLabel = document.createElement('div');
    countLabel.className = 'count';
    countLabel.textContent = item.count;
    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = item.section;

    barEl.appendChild(countLabel);
    itemEl.appendChild(barEl);
    // Append inline label (used in compact view)
    itemEl.appendChild(label);
    barsContainer.appendChild(itemEl);
    // Add a small count label at the bottom for wide layout (optional)
    const cb = document.createElement('div');
    cb.className = 'count-bottom';
    cb.textContent = item.count;
    cb.style.marginTop = '6px';
    cb.style.fontSize = '0.85rem';
    cb.style.color = 'var(--text-muted)';
    itemEl.appendChild(cb);
    // Add a dataset attr for easier CSS targeting or testing
    barEl.dataset.count = String(Number(item.count));
  });
  chart.appendChild(barsContainer);
  // Add a y-axis label container inside the chart (left side)
  const yAxisContainer = document.createElement('div');
  yAxisContainer.className = 'bar-chart-yaxis';
  chart.appendChild(yAxisContainer);

  // Create axis (labels under bars) for the chart for better alignment with a full-width look
  // If page has a dedicated axis container next to the chart, populate it (for layout control)
  const axisContainer = document.getElementById((container.id || '') + '-axis') || chart.querySelector('.bar-chart-axis');
  if (axisContainer) {
    axisContainer.innerHTML = '';
    counts.forEach(item => {
      const axisLabel = document.createElement('div');
      axisLabel.className = 'axis-label';
      axisLabel.textContent = item.section;
      axisContainer.appendChild(axisLabel);
    });
  }

  container.appendChild(chart);

  // Recalculate bar heights after the chart is inserted into the DOM so we
  // can measure the actual barsContainer height and scale bars accordingly.
  setTimeout(() => {
    try {
      const actualContainerHeight = Math.max(24, barsContainer.clientHeight || 120);
      const barItems = barsContainer.querySelectorAll('.bar-item');
      barItems.forEach((itemEl, idx) => {
        const bar = itemEl.querySelector('.bar');
        if (!bar) return;
        const count = (counts[idx] && counts[idx].count) || 0;
        const pixelHeight = count === 0 ? 0 : Math.max(12, Math.round((count / max) * actualContainerHeight));
        bar.style.height = `${pixelHeight}px`;
      });
    } catch (e) {
      console.warn('Failed to set bar heights after render', e);
    }
  }, 50);

  // after the chart is appended, align axis label widths with the bar widths
  try {
    const axisContainer = document.getElementById((container.id || '') + '-axis') || chart.querySelector('.bar-chart-axis');
    if (axisContainer) {
      const axisLabels = axisContainer.querySelectorAll('.axis-label');
      const barItems = barsContainer.querySelectorAll('.bar-item');
        axisLabels.forEach((lbl, idx) => {
          const bar = barItems[idx];
          if (bar && bar.offsetWidth) {
            // Slightly smaller than bar to avoid overlap
            lbl.style.width = Math.max(44, bar.offsetWidth - 6) + 'px';
          }
        });
    }
      // Draw grid lines and y-axis ticks
      try {
        const gridEl = chart.querySelector('.bar-chart-grid');
        const yAxisEl = chart.querySelector('.bar-chart-yaxis');
        if (gridEl) gridEl.innerHTML = '';
        if (yAxisEl) yAxisEl.innerHTML = '';
        const ticks = 4; // 4 lines + 0
        for (let i = 0; i <= ticks; i++) {
          const value = Math.round(max * (i / ticks));
          const topPct = 100 - (i / ticks) * 100; // percentage from top
          // line
          const line = document.createElement('div');
          line.className = 'grid-line';
          line.style.top = `${topPct}%`;
          if (gridEl) gridEl.appendChild(line);
          // y-label (at left)
          const yLbl = document.createElement('div');
          yLbl.className = 'y-label';
          yLbl.textContent = value;
          yLbl.style.top = `${topPct}%`;
          if (yAxisEl) yAxisEl.appendChild(yLbl);
        }
      } catch (e) {
        console.warn('Failed to render grid lines / y-axis', e);
      }
  } catch (err) {
    console.warn('Error aligning axis labels with bars', err);
  }
}

function render(containerId, attendanceArray, options = {}) {
  const container = document.getElementById(containerId || 'section-bar-chart');
  if (!container) return;
  if (typeof window !== 'undefined' && window.DEBUG_BARGRAPH) {
    try { console.debug('SectionBarChart.render', containerId, 'attendanceArray items:', (attendanceArray || []).length, 'options:', options); } catch(e){}
  }
  const counts = computeCounts(attendanceArray || []);
  buildBarChartMarkup(container, counts, options);
}

// Attach to window for simple usage
if (typeof window !== 'undefined') {
  window.SectionBarChart = {
    render: (containerId, attendance, options) => render(containerId, attendance, options),
    computeCounts: (attendance) => computeCounts(attendance)
  };
}

export { render, computeCounts, setupAllBargraphs, setupBargraphCanvas };

// -------------------------------
// Helper for 'bargraph' canvas behavior (used by markup-based demos)
// -------------------------------
function niceCeilStep(value) {
  if (value <= 0) return 1;
  const exponent = Math.pow(10, Math.floor(Math.log10(value)));
  const normalized = value / exponent;
  let niceNormalized;
  if (normalized <= 1) niceNormalized = 1;
  else if (normalized <= 2) niceNormalized = 2;
  else if (normalized <= 5) niceNormalized = 5;
  else niceNormalized = 10;
  return niceNormalized * exponent;
}

function setupBargraphCanvas(canvas) {
  if (!canvas) return;
  const yAxis = canvas.querySelector('.bargraph-yaxis');
  const bars = Array.from(canvas.querySelectorAll('.bargraph-bar'));
  if (!yAxis || !bars.length) return;

  // Clear previous DOM
  yAxis.innerHTML = '';
  Array.from(canvas.querySelectorAll('.bargraph-gridline')).forEach(el => el.remove());

  const values = bars.map(b => Number(b.dataset.value || b.textContent || 0));
  const dataMaxAttr = Number(canvas.dataset.max || 0);
  const tickCount = Number(canvas.dataset.ticks) || 6;
  const observedMax = Math.max(...values, 1);
  const maxVal = dataMaxAttr > 0 && dataMaxAttr >= observedMax ? dataMaxAttr : observedMax;
  const roughStep = maxVal / (tickCount - 1);
  const step = niceCeilStep(roughStep);
  const maxTick = step * (tickCount - 1);

  const barsContainer = canvas.querySelector('.bargraph-bars');
  const xlabelsContainer = canvas.parentElement.querySelector('.bargraph-xlabels');
  // Use bounding boxes relative to the canvas for pixel-perfect alignment of gridlines
  const canvasRect = canvas.getBoundingClientRect();
  const barsRect = barsContainer ? barsContainer.getBoundingClientRect() : null;
  const barsLeft = barsRect ? Math.max(0, (barsRect.left - canvasRect.left)) : 64;
  const barsRight = barsRect ? Math.max(0, (canvasRect.right - barsRect.right)) : 16;

  for (let i = 0; i < tickCount; i++) {
    const value = maxTick - i * step;
    const top = (1 - value / maxTick) * 100; // percent from top
    const tickEl = document.createElement('div');
    tickEl.className = 'tick';
    tickEl.textContent = new Intl.NumberFormat().format(value);
    tickEl.style.position = 'absolute';
    tickEl.style.top = `${top}%`;
    tickEl.style.right = '6px';
    tickEl.style.transform = 'translateY(-50%)';
    yAxis.appendChild(tickEl);

    const grid = document.createElement('div');
    grid.className = 'bargraph-gridline';
    grid.setAttribute('aria-hidden', 'true');
    grid.style.top = `${top}%`;
    grid.style.left = `${barsLeft}px`;
    grid.style.right = `${barsRight}px`;
    canvas.appendChild(grid);
  }

  // align columns for bars and xlabels
      if (barsContainer && xlabelsContainer) {
        const cols = bars.length;
        // use minmax(0, 1fr) to avoid overflowing columns when content is larger than available space
        barsContainer.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
        xlabelsContainer.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
      }

  const availableHeight = barsContainer ? barsContainer.clientHeight : (canvas.clientHeight - 40);
  const insideThresholdPx = Math.round(availableHeight * 0.12);
  const nf = new Intl.NumberFormat();

  bars.forEach(bar => {
    const v = Number(bar.dataset.value || 0);
    const targetPx = Math.max(0, Math.min(availableHeight, (v / maxTick) * availableHeight));
    bar.style.height = '0px';
    bar.setAttribute('aria-valuenow', String(v));
    bar.setAttribute('title', `${v} present`);
    const insideLabel = bar.querySelector('.bargraph-inside-count');
    if (insideLabel) {
      insideLabel.textContent = nf.format(v);
      if (targetPx < insideThresholdPx) {
        insideLabel.classList.add('label-outside');
        insideLabel.classList.remove('label-inside');
      } else {
        insideLabel.classList.remove('label-outside');
        insideLabel.classList.add('label-inside');
      }
    }
    // toggle external count (either .bargraph-count in demo or .count in render())
    const externalCount = bar.parentElement.querySelector('.bargraph-count, .count');
    if (externalCount) {
      if (!insideLabel || (insideLabel && insideLabel.classList.contains('label-outside'))) {
        externalCount.classList.add('visible');
      } else {
        externalCount.classList.remove('visible');
      }
    }
    setTimeout(() => { bar.style.height = `${Math.round(targetPx)}px`; }, 80 + Math.random() * 160);
  });
}

function setupAllBargraphs(root = document) {
  const canvases = Array.from(root.querySelectorAll('.bargraph-canvas'));
  canvases.forEach(c => setupBargraphCanvas(c));
}

// expose for demos
if (typeof window !== 'undefined') {
  window.SectionBarChart = Object.assign(window.SectionBarChart || {}, {
    setupAllBargraphs: (root) => setupAllBargraphs(root),
    setupBargraphCanvas: (el) => setupBargraphCanvas(el)
  });
}

// Auto-init on DOM ready
window.addEventListener && window.addEventListener('DOMContentLoaded', () => setupAllBargraphs(document));
// Resize debounce
let __barGraphResizeTimer;
window.addEventListener && window.addEventListener('resize', () => {
  clearTimeout(__barGraphResizeTimer);
  __barGraphResizeTimer = setTimeout(() => setupAllBargraphs(document), 140);
});
