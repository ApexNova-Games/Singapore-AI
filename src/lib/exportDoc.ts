import { jsPDF } from 'jspdf';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  ShadingType,
  BorderStyle,
} from 'docx';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { escapeCsvCell, extractMarkdownTables, sanitizeFilename } from './coreUtils';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportTextFile(content: string, title: string, ext: 'md' | 'txt' | 'html' | 'svg' | 'json') {
  const mimeMap: Record<typeof ext, string> = {
    md: 'text/markdown;charset=utf-8',
    txt: 'text/plain;charset=utf-8',
    html: 'text/html;charset=utf-8',
    svg: 'image/svg+xml;charset=utf-8',
    json: 'application/json;charset=utf-8',
  };
  triggerDownload(new Blob([content], { type: mimeMap[ext] }), `${sanitizeFilename(title)}.${ext}`);
}

type DocBlock =
  | { kind: 'h1'; text: string }
  | { kind: 'h2'; text: string }
  | { kind: 'h3'; text: string }
  | { kind: 'bullet'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'code'; lang: string; lines: string[] }
  | { kind: 'table'; rows: string[][] }
  | { kind: 'hr' }
  | { kind: 'p'; text: string };

function parseMarkdownBlocks(markdown: string): DocBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: DocBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      blocks.push({ kind: 'code', lang, lines: codeLines });
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const rLine = lines[i].trim();
        if (!/^\|?[\s:-]+\|[\s:|-]*$/.test(rLine)) {
          const cells = rLine
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim());
          rows.push(cells);
        }
        i++;
      }
      if (rows.length > 0) blocks.push({ kind: 'table', rows });
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push({ kind: 'hr' });
      i++;
      continue;
    }
    if (trimmed.startsWith('### ')) {
      blocks.push({ kind: 'h3', text: trimmed.slice(4) });
      i++;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      blocks.push({ kind: 'h2', text: trimmed.slice(3) });
      i++;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      blocks.push({ kind: 'h1', text: trimmed.slice(2) });
      i++;
      continue;
    }
    if (trimmed.startsWith('> ')) {
      blocks.push({ kind: 'quote', text: trimmed.slice(2) });
      i++;
      continue;
    }
    if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      blocks.push({ kind: 'bullet', text: trimmed.replace(/^([-*+]|\d+\.)\s+/, '') });
      i++;
      continue;
    }

    blocks.push({ kind: 'p', text: trimmed });
    i++;
  }

  return blocks;
}

function stripInlineMd(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)');
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

/**
 * Generates a crisp, Unicode-safe (Hindi, Mandarin, Malay, Tamil, English) A4 PDF
 * with branded cover banner, styled headings, bordered tables, code blocks, callouts, and footers.
 */
export function exportToPDF(title: string, markdown: string) {
  const PAGE_W = 1240; // ~150 DPI A4 width for sharp typography
  const PAGE_H = 1754; // ~150 DPI A4 height
  const MARGIN = 88;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const FOOTER_Y = PAGE_H - 56;
  const FONT_STACK = '"Noto Sans Devanagari", "Noto Sans SC", "Noto Sans Tamil", "Inter", system-ui, sans-serif';
  const MONO_STACK = '"JetBrains Mono", ui-monospace, monospace';

  const pages: HTMLCanvasElement[] = [];

  const makePage = (isFirst: boolean): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; y: number } => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    if (isFirst) {
      // Branded executive header banner
      const hGrad = ctx.createLinearGradient(0, 0, PAGE_W, 200);
      hGrad.addColorStop(0, '#040814');
      hGrad.addColorStop(0.65, '#0c234d');
      hGrad.addColorStop(1, '#1d4ed8');
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, 0, PAGE_W, 200);

      // Accent stripe
      const stripe = ctx.createLinearGradient(0, 200, PAGE_W, 200);
      stripe.addColorStop(0, '#2e7bff');
      stripe.addColorStop(0.5, '#38bdf8');
      stripe.addColorStop(1, '#f43f5e');
      ctx.fillStyle = stripe;
      ctx.fillRect(0, 198, PAGE_W, 8);

      ctx.fillStyle = '#7dd3fc';
      ctx.font = `700 18px ${FONT_STACK}`;
      ctx.fillText('SINGAPORE AI  ·  APEXNOVA GAMES', MARGIN, 58);

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 40px ${FONT_STACK}`;
      const titleLines = wrapCanvasText(ctx, title, CONTENT_W).slice(0, 2);
      titleLines.forEach((tl, idx) => ctx.fillText(tl, MARGIN, 114 + idx * 46));

      ctx.fillStyle = '#cbd5e1';
      ctx.font = `500 19px ${FONT_STACK}`;
      ctx.fillText(`Intelligence Beyond Boundaries  ·  ${new Date().toLocaleDateString()}`, MARGIN, 174);
      pages.push(canvas);
      return { canvas, ctx, y: 262 };
    }

    // Subtle top rule on continuation pages
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(MARGIN, 52, CONTENT_W, 2);
    ctx.fillStyle = '#64748b';
    ctx.font = `600 17px ${FONT_STACK}`;
    ctx.fillText(title.slice(0, 64), MARGIN, 42);
    pages.push(canvas);
    return { canvas, ctx, y: 96 };
  };

  let cur = makePage(true);
  const ensureSpace = (needed: number) => {
    if (cur.y + needed > FOOTER_Y - 28) {
      cur = makePage(false);
    }
  };

  const blocks = parseMarkdownBlocks(markdown);

  for (const block of blocks) {
    const { ctx } = cur;
    if (block.kind === 'hr') {
      ensureSpace(30);
      cur.ctx.fillStyle = '#cbd5e1';
      cur.ctx.fillRect(MARGIN, cur.y + 8, CONTENT_W, 2);
      cur.y += 28;
    } else if (block.kind === 'h1') {
      ensureSpace(72);
      cur.y += 14;
      cur.ctx.font = `800 32px ${FONT_STACK}`;
      cur.ctx.fillStyle = '#0f172a';
      for (const line of wrapCanvasText(cur.ctx, stripInlineMd(block.text), CONTENT_W)) {
        cur.ctx.fillText(line, MARGIN, cur.y);
        cur.y += 42;
      }
      cur.ctx.fillStyle = '#2e7bff';
      cur.ctx.fillRect(MARGIN, cur.y - 28, 96, 4);
      cur.y += 10;
    } else if (block.kind === 'h2') {
      ensureSpace(58);
      cur.y += 12;
      cur.ctx.fillStyle = '#2e7bff';
      cur.ctx.fillRect(MARGIN, cur.y - 24, 6, 30);
      cur.ctx.font = `700 26px ${FONT_STACK}`;
      cur.ctx.fillStyle = '#0f172a';
      for (const line of wrapCanvasText(cur.ctx, stripInlineMd(block.text), CONTENT_W - 18)) {
        cur.ctx.fillText(line, MARGIN + 18, cur.y);
        cur.y += 35;
      }
      cur.y += 6;
    } else if (block.kind === 'h3') {
      ensureSpace(44);
      cur.y += 8;
      cur.ctx.font = `700 22px ${FONT_STACK}`;
      cur.ctx.fillStyle = '#1e3a8a';
      for (const line of wrapCanvasText(cur.ctx, stripInlineMd(block.text), CONTENT_W)) {
        cur.ctx.fillText(line, MARGIN, cur.y);
        cur.y += 30;
      }
      cur.y += 4;
    } else if (block.kind === 'quote') {
      cur.ctx.font = `500 20px ${FONT_STACK}`;
      const lines = wrapCanvasText(cur.ctx, stripInlineMd(block.text), CONTENT_W - 44);
      const boxH = lines.length * 30 + 24;
      ensureSpace(boxH + 14);
      cur.ctx.fillStyle = '#f1f5f9';
      cur.ctx.fillRect(MARGIN, cur.y - 22, CONTENT_W, boxH);
      cur.ctx.fillStyle = '#2e7bff';
      cur.ctx.fillRect(MARGIN, cur.y - 22, 6, boxH);
      cur.ctx.fillStyle = '#334155';
      lines.forEach((l, idx) => cur.ctx.fillText(l, MARGIN + 24, cur.y + 4 + idx * 30));
      cur.y += boxH + 12;
    } else if (block.kind === 'code') {
      const codeLines = block.lines.slice(0, 60);
      cur.ctx.font = `500 16px ${MONO_STACK}`;
      const boxH = Math.max(54, codeLines.length * 24 + 34);
      ensureSpace(Math.min(boxH, 260));
      cur.ctx.fillStyle = '#0f172a';
      cur.ctx.beginPath();
      cur.ctx.roundRect(MARGIN, cur.y - 18, CONTENT_W, boxH, 10);
      cur.ctx.fill();
      if (block.lang) {
        cur.ctx.fillStyle = '#38bdf8';
        cur.ctx.font = `700 14px ${MONO_STACK}`;
        cur.ctx.fillText(block.lang.toUpperCase(), MARGIN + 20, cur.y + 4);
      }
      cur.ctx.fillStyle = '#e2e8f0';
      cur.ctx.font = `400 16px ${MONO_STACK}`;
      codeLines.forEach((cl, idx) => {
        if (cur.y + 24 + idx * 24 > FOOTER_Y - 24) return;
        cur.ctx.fillText(cl.slice(0, 96), MARGIN + 20, cur.y + 28 + idx * 24);
      });
      cur.y += boxH + 14;
    } else if (block.kind === 'table') {
      const colCount = Math.max(1, ...block.rows.map((r) => r.length));
      const colW = CONTENT_W / colCount;
      const rowH = 44;
      ensureSpace(rowH * Math.min(3, block.rows.length) + 16);
      block.rows.forEach((row, rIdx) => {
        if (cur.y + rowH > FOOTER_Y - 24) {
          cur = makePage(false);
        }
        const isHead = rIdx === 0;
        cur.ctx.fillStyle = isHead ? '#0c234d' : rIdx % 2 === 0 ? '#f8fafc' : '#ffffff';
        cur.ctx.fillRect(MARGIN, cur.y - 22, CONTENT_W, rowH);
        cur.ctx.strokeStyle = '#cbd5e1';
        cur.ctx.lineWidth = 1;
        cur.ctx.strokeRect(MARGIN, cur.y - 22, CONTENT_W, rowH);

        cur.ctx.font = isHead ? `700 17px ${FONT_STACK}` : `400 17px ${FONT_STACK}`;
        cur.ctx.fillStyle = isHead ? '#ffffff' : '#1e293b';
        for (let cIdx = 0; cIdx < colCount; cIdx++) {
          const val = stripInlineMd(row[cIdx] || '');
          const cellX = MARGIN + cIdx * colW + 12;
          cur.ctx.fillText(val.slice(0, 42), cellX, cur.y + 6, colW - 22);
          if (cIdx > 0) {
            cur.ctx.beginPath();
            cur.ctx.moveTo(MARGIN + cIdx * colW, cur.y - 22);
            cur.ctx.lineTo(MARGIN + cIdx * colW, cur.y - 22 + rowH);
            cur.ctx.stroke();
          }
        }
        cur.y += rowH;
      });
      cur.y += 18;
    } else if (block.kind === 'bullet') {
      cur.ctx.font = `400 20px ${FONT_STACK}`;
      const lines = wrapCanvasText(cur.ctx, stripInlineMd(block.text), CONTENT_W - 34);
      ensureSpace(lines.length * 30 + 6);
      cur.ctx.fillStyle = '#2e7bff';
      cur.ctx.beginPath();
      cur.ctx.arc(MARGIN + 10, cur.y - 6, 4.5, 0, Math.PI * 2);
      cur.ctx.fill();
      cur.ctx.fillStyle = '#1e293b';
      lines.forEach((l, idx) => {
        cur.ctx.fillText(l, MARGIN + 28, cur.y);
        cur.y += 30;
      });
      cur.y += 4;
    } else {
      ctx.font = `400 20px ${FONT_STACK}`;
      const lines = wrapCanvasText(cur.ctx, stripInlineMd(block.text), CONTENT_W);
      for (const l of lines) {
        ensureSpace(32);
        cur.ctx.font = `400 20px ${FONT_STACK}`;
        cur.ctx.fillStyle = '#1e293b';
        cur.ctx.fillText(l, MARGIN, cur.y);
        cur.y += 31;
      }
      cur.y += 10;
    }
  }

  // Paint footers and assemble PDF
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pdfW = doc.internal.pageSize.getWidth();
  const pdfH = doc.internal.pageSize.getHeight();
  const totalPages = pages.length;

  pages.forEach((canvas, idx) => {
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#e2e8f0';
    c.fillRect(MARGIN, PAGE_H - 82, CONTENT_W, 1.5);
    c.fillStyle = '#64748b';
    c.font = `500 16px ${FONT_STACK}`;
    c.fillText('Generated by Singapore AI · ApexNova Games', MARGIN, FOOTER_Y);
    c.textAlign = 'right';
    c.fillText(`Page ${idx + 1} of ${totalPages}`, PAGE_W - MARGIN, FOOTER_Y);
    c.textAlign = 'left';

    if (idx > 0) doc.addPage();
    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    doc.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH);
  });

  doc.save(`${sanitizeFilename(title)}.pdf`);
}

function makeInlineRuns(text: string): TextRun[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.filter(Boolean).map((p) => {
    if (p.startsWith('**') && p.endsWith('**')) {
      return new TextRun({ text: p.slice(2, -2), bold: true, color: '0F172A' });
    }
    if (p.startsWith('`') && p.endsWith('`')) {
      return new TextRun({ text: p.slice(1, -1), font: 'Consolas', color: '1D4ED8' });
    }
    return new TextRun({ text: p, color: '1E293B' });
  });
}

export async function exportToDOCX(title: string, markdown: string) {
  const children: Array<Paragraph | Table> = [
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Generated by Singapore AI — Intelligence Beyond Boundaries (ApexNova Games) · ${new Date().toLocaleDateString()}`,
          italics: true,
          color: '64748B',
          size: 20,
        }),
      ],
      spacing: { after: 300 },
    }),
  ];

  const blocks = parseMarkdownBlocks(markdown);
  for (const block of blocks) {
    if (block.kind === 'h1') {
      children.push(new Paragraph({ text: stripInlineMd(block.text), heading: HeadingLevel.HEADING_1, spacing: { before: 240, after: 100 } }));
    } else if (block.kind === 'h2') {
      children.push(new Paragraph({ text: stripInlineMd(block.text), heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 } }));
    } else if (block.kind === 'h3') {
      children.push(new Paragraph({ text: stripInlineMd(block.text), heading: HeadingLevel.HEADING_3, spacing: { before: 160, after: 60 } }));
    } else if (block.kind === 'bullet') {
      children.push(new Paragraph({ children: makeInlineRuns(block.text), bullet: { level: 0 }, spacing: { after: 80 } }));
    } else if (block.kind === 'quote') {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: stripInlineMd(block.text), italics: true, color: '334155' })],
          shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
          border: { left: { style: BorderStyle.SINGLE, size: 16, color: '2E7BFF' } },
          indent: { left: 240 },
          spacing: { before: 80, after: 120 },
        }),
      );
    } else if (block.kind === 'code') {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: block.lines.join('\n'), font: 'Consolas', size: 18, color: 'E2E8F0' })],
          shading: { type: ShadingType.CLEAR, fill: '0F172A' },
          spacing: { before: 100, after: 140 },
        }),
      );
    } else if (block.kind === 'table') {
      const table = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: block.rows.map(
          (row, rIdx) =>
            new TableRow({
              children: row.map(
                (cell) =>
                  new TableCell({
                    shading: rIdx === 0
                      ? { type: ShadingType.CLEAR, fill: '0C234D' }
                      : rIdx % 2 === 0
                        ? { type: ShadingType.CLEAR, fill: 'F8FAFC' }
                        : undefined,
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: stripInlineMd(cell),
                            bold: rIdx === 0,
                            color: rIdx === 0 ? 'FFFFFF' : '1E293B',
                            size: 20,
                          }),
                        ],
                      }),
                    ],
                  }),
              ),
            }),
        ),
      });
      children.push(table);
      children.push(new Paragraph({ text: '', spacing: { after: 120 } }));
    } else if (block.kind === 'p') {
      children.push(new Paragraph({ children: makeInlineRuns(block.text), spacing: { after: 110 } }));
    }
  }

  const doc = new Document({ sections: [{ properties: {}, children }] });
  const blob = await Packer.toBlob(doc);
  triggerDownload(blob, `${sanitizeFilename(title)}.docx`);
}

export function exportToXLSX(title: string, markdown: string) {
  const wb = XLSX.utils.book_new();
  const tables = extractMarkdownTables(markdown);
  if (tables.length > 0) {
    tables.forEach((tbl, idx) => {
      const ws = XLSX.utils.aoa_to_sheet(tbl);
      XLSX.utils.book_append_sheet(wb, ws, `Table_${idx + 1}`);
    });
  } else {
    const rows = markdown.split('\n').map((line, i) => [i + 1, line]);
    const ws = XLSX.utils.aoa_to_sheet([['Line', 'Content'], ...rows]);
    XLSX.utils.book_append_sheet(wb, ws, 'Document');
  }
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerDownload(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${sanitizeFilename(title)}.xlsx`,
  );
}

export function exportToCSV(title: string, markdown: string) {
  const tables = extractMarkdownTables(markdown);
  const rows =
    tables.length > 0
      ? tables[0]
      : [['Line', 'Content'], ...markdown.split('\n').map((l, i) => [String(i + 1), l])];
  const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${sanitizeFilename(title)}.csv`);
}

export async function exportProjectZip(title: string, files: Record<string, string>) {
  const zip = new JSZip();
  for (const [name, content] of Object.entries(files)) {
    zip.file(name, content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `${sanitizeFilename(title)}.zip`);
}

export interface ExtractedCodeBlock {
  filename: string;
  language: string;
  code: string;
}

const LANG_EXT_MAP: Record<string, string> = {
  ts: 'ts',
  typescript: 'ts',
  tsx: 'tsx',
  js: 'js',
  javascript: 'js',
  jsx: 'jsx',
  html: 'html',
  css: 'css',
  json: 'json',
  python: 'py',
  py: 'py',
  sql: 'sql',
  bash: 'sh',
  sh: 'sh',
  svg: 'svg',
  md: 'md',
  markdown: 'md',
  xml: 'xml',
  yaml: 'yml',
  yml: 'yml',
};

export function extractCodeBlocks(markdown: string): ExtractedCodeBlock[] {
  const blocks: ExtractedCodeBlock[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  let index = 1;
  while ((match = regex.exec(markdown)) !== null) {
    const lang = (match[1] || 'txt').toLowerCase();
    const ext = LANG_EXT_MAP[lang] || 'txt';
    const code = match[2].trim();
    if (!code) continue;
    blocks.push({
      filename: `snippet-${index}.${ext}`,
      language: lang,
      code,
    });
    index += 1;
  }
  return blocks;
}

export function exportChatToPDF(
  title: string,
  messages: Array<{ role: string; content: string; model?: string; timestamp?: string }>,
) {
  const formatted = messages
    .map((m) => {
      const tag = m.role === 'user' ? '### YOU' : `### SINGAPORE AI${m.model ? ` (${m.model})` : ''}`;
      return `${tag}\n\n${m.content}`;
    })
    .join('\n\n---\n\n');
  exportToPDF(title, formatted || 'Empty conversation.');
}

export async function exportChatArchiveZip(
  title: string,
  messages: Array<{ role: string; content: string; model?: string; provider?: string; timestamp?: string }>,
) {
  const files: Record<string, string> = {};
  const markdownLines = [
    `# ${title}`,
    '',
    `> Exported from **Singapore AI** (Developed by **ApexNova Games**) · ${new Date().toISOString()}`,
    '',
  ];
  const allCode: ExtractedCodeBlock[] = [];

  messages.forEach((m, idx) => {
    const roleLabel = m.role === 'user' ? 'User' : `Singapore AI${m.model ? ` (${m.model})` : ''}`;
    markdownLines.push(`## ${idx + 1}. ${roleLabel}`, '');
    markdownLines.push(m.content, '', '---', '');
    const blocks = extractCodeBlocks(m.content);
    blocks.forEach((b, bIdx) => {
      const filePath = `code/msg-${idx + 1}-${bIdx + 1}-${b.filename}`;
      files[filePath] = b.code;
      allCode.push({ ...b, filename: filePath });
    });
  });

  files['chat.md'] = markdownLines.join('\n');
  files['chat.html'] = `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>${title.replace(/[<>&]/g, '')}</title><style>body{font-family:system-ui,sans-serif;background:#040814;color:#e2e8f0;max-width:860px;margin:0 auto;padding:32px;line-height:1.65}.msg{background:#0a1224;border:1px solid #1e293b;border-radius:12px;padding:16px;margin:14px 0}.user{border-color:#2e7bff}pre{background:#030712;padding:12px;border-radius:8px;overflow:auto}</style></head><body><h1>${title.replace(/[<>&]/g, '')}</h1><p style="color:#38bdf8">Singapore AI · ApexNova Games Export</p>${messages.map((m) => `<div class="msg ${m.role === 'user' ? 'user' : ''}"><strong>${m.role.toUpperCase()}</strong><pre style="white-space:pre-wrap">${m.content.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] || c))}</pre></div>`).join('')}</body></html>`;
  files['manifest.json'] = JSON.stringify(
    {
      title,
      exportedAt: new Date().toISOString(),
      source: 'Singapore AI (ApexNova Games)',
      messageCount: messages.length,
      extractedCodeFiles: allCode.map((c) => ({ file: c.filename, language: c.language })),
    },
    null,
    2,
  );

  await exportProjectZip(`${title}-archive`, files);
}
