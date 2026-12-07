export type CoverPageTemplateId = 'classic' | 'modern' | 'minimal';

export interface CoverPageData {
  template: CoverPageTemplateId;
  universityName: string;
  department: string;
  courseCode: string;
  courseTitle: string;
  assignmentTopic: string;
  submittedByName: string;
  studentId: string;
  batch: string;
  submittedToName: string;
  designation: string;
  submissionDate: string;
  accentColor: string;
}

function getUniversityInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 2 && !/^(of|and|for|the|at|in)$/i.test(w));
  if (words.length === 0) return 'UNI';
  return words
    .slice(0, 4)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  const words = cleaned.split(/\s+/);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawAcademicCrest(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  accent: string,
  initials: string
): void {
  ctx.save();
  // Outer shield/seal
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = radius * 0.08;
  ctx.strokeStyle = accent;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.84, 0, Math.PI * 2);
  ctx.lineWidth = radius * 0.03;
  ctx.strokeStyle = '#111827';
  ctx.stroke();

  // Monogram initials
  ctx.fillStyle = accent;
  ctx.font = `800 ${Math.round(radius * 0.48)}px system-ui, "Noto Sans Bengali", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, cx, cy + radius * 0.03);
  ctx.restore();
}

/**
 * Renders an academic A4 university assignment cover page onto any HTMLCanvasElement.
 * Supports crisp English & Bengali Unicode typography.
 */
export function renderCoverPageToCanvas(
  canvas: HTMLCanvasElement,
  data: CoverPageData,
  width = 1240
): void {
  const height = Math.round(width * (841.89 / 595.28));
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const s = width / 1000;
  const accent = data.accentColor || '#1D4ED8';
  const initials = getUniversityInitials(data.universityName || 'University');

  // Crisp A4 white paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  if (data.template === 'classic') {
    // Double Academic Border
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4 * s;
    ctx.strokeRect(42 * s, 42 * s, width - 84 * s, height - 84 * s);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.8 * s;
    ctx.strokeRect(54 * s, 54 * s, width - 108 * s, height - 108 * s);
  } else if (data.template === 'modern') {
    // Top colored academic banner
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, width, 240 * s);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 240 * s, width, 8 * s);
  } else {
    // Minimal Editorial Top Rule
    ctx.fillStyle = accent;
    ctx.fillRect(72 * s, 68 * s, width - 144 * s, 8 * s);
  }

  // Header Section
  const isModern = data.template === 'modern';
  ctx.textAlign = 'center';
  ctx.fillStyle = isModern ? '#FFFFFF' : '#111827';
  ctx.font = `800 ${Math.round(32 * s)}px system-ui, "Noto Sans Bengali", sans-serif`;
  const uniLines = wrapCanvasText(
    ctx,
    data.universityName || 'University / College Name',
    width - 180 * s
  );
  let cursorY = isModern ? 98 * s : 132 * s;
  for (const line of uniLines.slice(0, 2)) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += 40 * s;
  }

  if (data.department.trim()) {
    ctx.fillStyle = isModern ? 'rgba(255,255,255,0.9)' : '#4B5563';
    ctx.font = `600 ${Math.round(20 * s)}px system-ui, "Noto Sans Bengali", sans-serif`;
    ctx.fillText(data.department.trim(), width / 2, cursorY + 4 * s, width - 180 * s);
  }

  // Academic Crest Emblem
  const crestY = isModern ? 315 * s : 295 * s;
  drawAcademicCrest(ctx, width / 2, crestY, 58 * s, accent, initials);

  // "ASSIGNMENT" Title Pill / Heading
  const labelY = crestY + 115 * s;
  ctx.fillStyle = accent;
  ctx.font = `800 ${Math.round(22 * s)}px system-ui, "Noto Sans Bengali", sans-serif`;
  ctx.fillText('ASSIGNMENT REPORT', width / 2, labelY);

  // Course Code & Course Title
  let bodyY = labelY + 54 * s;
  if (data.courseCode.trim() || data.courseTitle.trim()) {
    const courseHeading = [data.courseCode.trim(), data.courseTitle.trim()]
      .filter(Boolean)
      .join('  ·  ');
    ctx.fillStyle = '#111827';
    ctx.font = `700 ${Math.round(24 * s)}px system-ui, "Noto Sans Bengali", sans-serif`;
    const cLines = wrapCanvasText(ctx, courseHeading, width - 190 * s);
    for (const line of cLines.slice(0, 2)) {
      ctx.fillText(line, width / 2, bodyY);
      bodyY += 34 * s;
    }
  }

  // Assignment Topic Highlight Box
  bodyY += 26 * s;
  const topicBoxX = 88 * s;
  const topicBoxW = width - 176 * s;
  ctx.font = `800 ${Math.round(28 * s)}px system-ui, "Noto Sans Bengali", sans-serif`;
  const topicLines = wrapCanvasText(
    ctx,
    data.assignmentTopic || 'Assignment Topic',
    topicBoxW - 64 * s
  );
  const topicBoxH = Math.max(120 * s, (68 + topicLines.length * 40) * s);

  ctx.save();
  ctx.fillStyle = data.template === 'minimal' ? '#F8FAFC' : `${accent}12`;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5 * s;
  ctx.fillRect(topicBoxX, bodyY, topicBoxW, topicBoxH);
  ctx.strokeRect(topicBoxX, bodyY, topicBoxW, topicBoxH);

  ctx.fillStyle = accent;
  ctx.font = `700 ${Math.round(15 * s)}px system-ui, sans-serif`;
  ctx.fillText('TOPIC / TITLE', width / 2, bodyY + 34 * s);

  ctx.fillStyle = '#111827';
  ctx.font = `800 ${Math.round(28 * s)}px system-ui, "Noto Sans Bengali", sans-serif`;
  let ty = bodyY + 76 * s;
  for (const tLine of topicLines.slice(0, 4)) {
    ctx.fillText(tLine, width / 2, ty);
    ty += 38 * s;
  }
  ctx.restore();

  // Two-Column Submission Cards: Submitted To | Submitted By
  const colsTop = Math.max(bodyY + topicBoxH + 58 * s, height - 470 * s);
  const colW = (width - 196 * s) / 2;
  const leftX = 82 * s;
  const rightX = leftX + colW + 32 * s;
  const cardH = 260 * s;

  const drawPersonCard = (
    x: number,
    heading: string,
    rows: Array<{ label: string; value: string }>
  ) => {
    ctx.save();
    ctx.fillStyle = '#F9FAFB';
    ctx.strokeStyle = '#D1D5DB';
    ctx.lineWidth = 2 * s;
    ctx.fillRect(x, colsTop, colW, cardH);
    ctx.strokeRect(x, colsTop, colW, cardH);

    // Top bar on card
    ctx.fillStyle = accent;
    ctx.fillRect(x, colsTop, colW, 44 * s);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.font = `800 ${Math.round(17 * s)}px system-ui, "Noto Sans Bengali", sans-serif`;
    ctx.fillText(heading, x + 20 * s, colsTop + 28 * s);

    let ry = colsTop + 82 * s;
    for (const row of rows) {
      if (!row.value.trim()) continue;
      ctx.fillStyle = '#6B7280';
      ctx.font = `700 ${Math.round(14 * s)}px system-ui, "Noto Sans Bengali", sans-serif`;
      ctx.fillText(row.label, x + 20 * s, ry);

      ctx.fillStyle = '#111827';
      ctx.font = `700 ${Math.round(19 * s)}px system-ui, "Noto Sans Bengali", sans-serif`;
      ctx.fillText(row.value.trim(), x + 20 * s, ry + 24 * s, colW - 40 * s);
      ry += 56 * s;
    }
    ctx.restore();
  };

  drawPersonCard(leftX, 'SUBMITTED TO', [
    { label: 'Instructor / Teacher', value: data.submittedToName || 'Course Instructor' },
    { label: 'Designation', value: data.designation || 'Lecturer / Professor' },
    { label: 'Department', value: data.department },
  ]);

  drawPersonCard(rightX, 'SUBMITTED BY', [
    { label: 'Student Name', value: data.submittedByName || 'Student Name' },
    { label: 'Student ID / Roll', value: data.studentId || 'ID Number' },
    { label: 'Batch / Session', value: data.batch || 'Batch' },
  ]);

  // Footer Date of Submission
  const footerY = height - 96 * s;
  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.font = `700 ${Math.round(19 * s)}px system-ui, "Noto Sans Bengali", sans-serif`;
  ctx.fillText(
    `Date of Submission: ${data.submissionDate || new Date().toLocaleDateString()}`,
    width / 2,
    footerY
  );
}

/**
 * Exports a print-resolution (1654px wide, ~200 DPI A4) JPEG Data URL for embedding into PDF.
 */
export function renderCoverPageDataUrl(data: CoverPageData, width = 1654): string {
  const canvas = document.createElement('canvas');
  try {
    renderCoverPageToCanvas(canvas, data, width);
    return canvas.toDataURL('image/jpeg', 0.80);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
