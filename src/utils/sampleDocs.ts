import { buildPdfFromImages } from './pdfEngine';
import type { DocRecord } from '../types/kagoj';

type SampleTheme = 'physics' | 'idcard' | 'assignment' | 'whiteboard';

export function renderSampleNoteDataUrl(theme: SampleTheme, pageNum = 1): string {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Paper background
  ctx.fillStyle = theme === 'whiteboard' ? '#F1F5F8' : '#FAF6EA';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle margin / ruled lines for handwritten note feel
  if (theme === 'physics' || theme === 'assignment') {
    ctx.strokeStyle = 'rgba(92, 200, 255, 0.25)';
    ctx.lineWidth = 2;
    for (let y = 170; y < 1160; y += 54) {
      ctx.beginPath();
      ctx.moveTo(60, y);
      ctx.lineTo(840, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 95, 162, 0.35)';
    ctx.beginPath();
    ctx.moveTo(125, 40);
    ctx.lineTo(125, 1200);
    ctx.stroke();
  }

  // Ink header bar
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 42px sans-serif';
  if (theme === 'physics') {
    ctx.fillText(`PHY-102 · Wave Optics (Page ${pageNum})`, 148, 120);
    ctx.fillStyle = '#5CC8FF';
    ctx.fillRect(148, 145, 320, 12);
    ctx.fillStyle = '#18181B';
    ctx.font = '28px sans-serif';
    const lines = [
      '1. Huygens Principle: Every point on a wavefront',
      '   acts as a source of secondary wavelets.',
      '2. Path difference: delta = d * sin(theta)',
      '3. Constructive interference: delta = n * lambda',
      '4. Fringe width: beta = (lambda * D) / d',
      '5. Double-slit experiment setup & derivation:',
    ];
    lines.forEach((line, idx) => ctx.fillText(line, 148, 220 + idx * 54));

    // Diagram block
    ctx.fillStyle = '#5CC8FF';
    ctx.fillRect(150, 590, 590, 240);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 6;
    ctx.strokeRect(150, 590, 590, 240);
    ctx.beginPath();
    for (let x = 180; x <= 710; x += 6) {
      const y = 710 + Math.sin((x - 180) * 0.045) * 65;
      if (x === 180) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = '#111111';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Exam tip: Convert mm -> m before plugging into beta!', 148, 920);
  } else if (theme === 'idcard') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(80, 200, 740, 470);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 8;
    ctx.strokeRect(80, 200, 740, 470);

    ctx.fillStyle = '#FF9A4D';
    ctx.fillRect(84, 204, 732, 92);
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('DHAKA UNIVERSITY · STUDENT ID', 130, 262);

    ctx.fillStyle = '#B8A4FF';
    ctx.fillRect(130, 340, 170, 210);
    ctx.strokeRect(130, 340, 170, 210);
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('PHOTO', 174, 455);

    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('Name: Rafiqul Islam', 340, 385);
    ctx.font = '26px sans-serif';
    ctx.fillText('Dept: Computer Science (CSE)', 340, 440);
    ctx.fillText('Session: 2023–24 · Batch 29', 340, 495);
    ctx.fillText('Roll: 2023-612-048', 340, 550);
  } else if (theme === 'assignment') {
    ctx.fillText(`CSE-220 · Assignment ${pageNum}`, 148, 120);
    ctx.fillStyle = '#C6FF3D';
    ctx.fillRect(148, 145, 360, 14);
    ctx.fillStyle = '#111111';
    ctx.font = '27px sans-serif';
    const rows = [
      `Problem ${pageNum}: Prove by induction that 2^n > n^2 for n >= 5.`,
      'Base case (n = 5): 2^5 = 32 > 25 = 5^2. Holds true.',
      'Inductive step: Assume 2^k > k^2 for some k >= 5.',
      'Then 2^(k+1) = 2 * 2^k > 2k^2 = k^2 + k^2.',
      'Since k >= 5, k^2 >= 5k > 2k + 1 => 2k^2 > (k+1)^2.',
      'Q.E.D. (Verified for submission)',
    ];
    rows.forEach((r, idx) => ctx.fillText(r, 148, 222 + idx * 54));

    ctx.fillStyle = '#C6FF3D';
    ctx.fillRect(150, 620, 590, 170);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 6;
    ctx.strokeRect(150, 620, 590, 170);
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('Result: O(V + E) Graph Traversal Verified', 180, 716);
  } else {
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(`Lecture Whiteboard · Ch ${pageNum}`, 90, 120);
    ctx.fillStyle = '#FF5FA2';
    ctx.fillRect(90, 146, 360, 12);
    ctx.fillStyle = '#111111';
    ctx.font = '28px sans-serif';
    ctx.fillText('• Pointers store memory addresses (&x, *ptr)', 90, 230);
    ctx.fillText('• Dynamic array growth = amortized O(1)', 90, 290);
    ctx.fillText('• Stack LIFO vs Queue FIFO', 90, 350);
    ctx.fillStyle = '#B8A4FF';
    ctx.fillRect(90, 430, 700, 260);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 5;
    ctx.strokeRect(90, 430, 700, 260);
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('[ Memory Diagram ]  Heap  <--->  Stack', 150, 570);
  }

  // Corner page badge
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`kagoj scan · p.${pageNum}`, 660, 1180);

  return canvas.toDataURL('image/jpeg', 0.85);
}

/**
 * Generates a realistic camera capture framed on a wooden desk with mild uneven room lighting
 * so Auto-Crop & CamScanner filters visibly detect paper edges, crop the desk, and clean shadows.
 */
export function renderCameraCaptureSampleDataUrl(
  theme: SampleTheme,
  pageNum = 1
): string {
  const innerUrl = renderSampleNoteDataUrl(theme, pageNum);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1440;
  const ctx = canvas.getContext('2d');
  if (!ctx) return innerUrl;

  // Dark wooden study desk background
  const deskGrad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  deskGrad.addColorStop(0, '#3D2E24');
  deskGrad.addColorStop(1, '#261C15');
  ctx.fillStyle = deskGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle desk grain
  ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
  for (let y = 0; y < canvas.height; y += 28) {
    ctx.fillRect(0, y, canvas.width, 6);
  }

  // Draw the paper sheet inside desk margins (~10% top/bottom/sides)
  const docX = 108;
  const docY = 130;
  const docW = 864;
  const docH = 1180;

  // Paper drop shadow on desk
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(docX + 12, docY + 14, docW, docH);

  // Re-draw clean paper inside
  ctx.save();
  ctx.beginPath();
  ctx.rect(docX, docY, docW, docH);
  ctx.clip();

  // Warm shadowed lighting on top-left corner of khata
  ctx.fillStyle = theme === 'whiteboard' ? '#EEF3F7' : '#F3ECD8';
  ctx.fillRect(docX, docY, docW, docH);

  const shadowGrad = ctx.createRadialGradient(
    docX + 160,
    docY + 180,
    60,
    docX + 430,
    docY + 580,
    760
  );
  shadowGrad.addColorStop(0, 'rgba(130, 118, 96, 0.24)');
  shadowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(docX, docY, docW, docH);

  // Ruled lines & notes content
  if (theme === 'physics' || theme === 'assignment') {
    ctx.strokeStyle = 'rgba(70, 175, 235, 0.35)';
    ctx.lineWidth = 2;
    for (let y = docY + 150; y < docY + docH - 60; y += 52) {
      ctx.beginPath();
      ctx.moveTo(docX + 45, y);
      ctx.lineTo(docX + docW - 45, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(235, 80, 145, 0.45)';
    ctx.beginPath();
    ctx.moveTo(docX + 110, docY + 24);
    ctx.lineTo(docX + 110, docY + docH - 24);
    ctx.stroke();
  }

  ctx.fillStyle = '#181D2B';
  ctx.font = 'bold 38px sans-serif';
  if (theme === 'idcard') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(docX + 60, docY + 280, docW - 120, 440);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 7;
    ctx.strokeRect(docX + 60, docY + 280, docW - 120, 440);
    ctx.fillStyle = '#FF9A4D';
    ctx.fillRect(docX + 64, docY + 284, docW - 128, 86);
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText('DHAKA UNIVERSITY · STUDENT ID', docX + 98, docY + 338);
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('Name: Rafiqul Islam', docX + 100, docY + 460);
    ctx.font = '24px sans-serif';
    ctx.fillText('Dept: CSE · Roll: 2023-612-048', docX + 100, docY + 520);
  } else {
    ctx.fillText(
      theme === 'whiteboard'
        ? `Lecture Whiteboard · Ch ${pageNum}`
        : theme === 'assignment'
        ? `CSE-220 · Assignment ${pageNum}`
        : `PHY-102 · Wave Optics (Page ${pageNum})`,
      docX + 132,
      docY + 115
    );
    ctx.fillStyle = theme === 'whiteboard' ? '#FF5FA2' : '#5CC8FF';
    ctx.fillRect(docX + 132, docY + 136, 320, 12);

    ctx.fillStyle = '#1A2456'; // Realistic blue ballpoint pen ink
    ctx.font = '26px sans-serif';
    const lines = [
      '1. Huygens Principle: Secondary wavelets',
      '2. Path diff: delta = d * sin(theta)',
      '3. Constructive: delta = n * lambda',
      '4. Fringe width: beta = (lambda * D) / d',
      '5. Double-slit formula & exam checklist',
    ];
    lines.forEach((line, idx) => ctx.fillText(line, docX + 132, docY + 215 + idx * 52));

    ctx.fillStyle = '#FFE055';
    ctx.fillRect(docX + 132, docY + 505, 580, 160);
    ctx.strokeStyle = '#181D2B';
    ctx.lineWidth = 5;
    ctx.strokeRect(docX + 132, docY + 505, 580, 160);
    ctx.fillStyle = '#181D2B';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Highlighted Formula · Important for Final!', docX + 160, docY + 595);
  }

  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.88);
}

export async function createSeedDocuments(): Promise<DocRecord[]> {
  const now = Date.now();

  const phys1 = renderSampleNoteDataUrl('physics', 1);
  const phys2 = renderSampleNoteDataUrl('physics', 2);
  const phys3 = renderSampleNoteDataUrl('physics', 3);
  const physPdf = await buildPdfFromImages([phys1, phys2, phys3], { title: 'Physics notes' });

  const id1 = renderSampleNoteDataUrl('idcard', 1);
  const idPdf = await buildPdfFromImages([id1], { title: 'ID card' });

  const ass1 = renderSampleNoteDataUrl('assignment', 1);
  const ass2 = renderSampleNoteDataUrl('assignment', 2);
  const assPdf = await buildPdfFromImages([ass1, ass2], { title: 'Assignment 3' });

  return [
    {
      id: 'seed-physics',
      title: 'Physics notes.pdf',
      createdAt: now - 1000 * 60 * 35,
      updatedAt: now - 1000 * 60 * 35,
      pageCount: 3,
      sizeBytes: physPdf.byteLength,
      accentColor: '#5CC8FF',
      isLocked: false,
      pageThumbnails: [phys1, phys2, phys3],
      pdfBytes: physPdf,
    },
    {
      id: 'seed-id-card',
      title: 'ID card.pdf',
      createdAt: now - 1000 * 60 * 60 * 5,
      updatedAt: now - 1000 * 60 * 60 * 5,
      pageCount: 1,
      sizeBytes: idPdf.byteLength,
      accentColor: '#FF9A4D',
      isLocked: false,
      pageThumbnails: [id1],
      pdfBytes: idPdf,
    },
    {
      id: 'seed-assignment-3',
      title: 'Assignment 3.pdf',
      createdAt: now - 1000 * 60 * 60 * 24,
      updatedAt: now - 1000 * 60 * 60 * 24,
      pageCount: 2,
      sizeBytes: assPdf.byteLength,
      accentColor: '#C6FF3D',
      isLocked: false,
      pageThumbnails: [ass1, ass2],
      pdfBytes: assPdf,
    },
  ];
}
