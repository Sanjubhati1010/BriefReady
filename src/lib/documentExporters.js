import {
  buildExportDocumentData,
  downloadBlobFile,
} from './exportUtils.js';

const DOCX_FONT = 'Noto Sans Devanagari';

function createPdfElement(tag, styleText, textContent = '') {
  const el = document.createElement(tag);
  if (styleText) {
    el.style.cssText = styleText;
  }
  if (textContent) {
    el.textContent = textContent;
  }
  return el;
}

/**
 * Generates and downloads a formatted Word (.docx) document entirely in the browser.
 * Uses keepNext on every heading so headings are never split from their content.
 */
export async function exportBriefAsDocx(exportInput) {
  const data = buildExportDocumentData(exportInput);
  if (data.isEmpty) {
    throw new Error('Nothing to download yet. Analyse a client request first.');
  }

  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx');

  const children = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      keepNext: true,
      spacing: { after: 80 },
      children: [new TextRun({ text: data.title, font: DOCX_FONT, bold: true })],
    }),
    new Paragraph({
      spacing: { after: 240 },
      children: [
        new TextRun({
          text: `Date: ${data.date}`,
          font: DOCX_FONT,
          color: '334155',
          size: 20,
        }),
      ],
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      keepNext: true,
      spacing: { before: 200, after: 120 },
      children: [new TextRun({ text: 'Draft brief', font: DOCX_FONT, bold: true })],
    }),
  ];

  for (const section of data.briefSections) {
    if (section.heading) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          keepNext: true,
          spacing: { before: 140, after: 60 },
          children: [new TextRun({ text: section.heading, font: DOCX_FONT, bold: true })],
        })
      );
    }
    section.lines.forEach((line, idx) => {
      const isLast = idx === section.lines.length - 1;
      children.push(
        new Paragraph({
          keepNext: !isLast,
          keepLines: true,
          spacing: { after: isLast ? 100 : 40 },
          children: [new TextRun({ text: line, font: DOCX_FONT, size: 22 })],
        })
      );
    });
  }

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      keepNext: true,
      spacing: { before: 240, after: 120 },
      children: [
        new TextRun({ text: 'Deliverables checklist', font: DOCX_FONT, bold: true }),
      ],
    })
  );

  for (const item of data.checklist) {
    children.push(
      new Paragraph({
        keepLines: true,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: `☐  ${item.text}`,
            font: DOCX_FONT,
            size: 22,
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      keepNext: true,
      spacing: { before: 240, after: 120 },
      children: [
        new TextRun({ text: 'Questions for the client', font: DOCX_FONT, bold: true }),
      ],
    })
  );

  if (data.questions.length === 0) {
    children.push(
      new Paragraph({
        keepLines: true,
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: 'No open questions — all key details are confirmed.',
            font: DOCX_FONT,
            size: 22,
          }),
        ],
      })
    );
  } else {
    for (const q of data.questions) {
      children.push(
        new Paragraph({
          keepLines: true,
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: `${q.number}. [Priority ${q.priority} - ${q.priorityLabel}] `,
              font: DOCX_FONT,
              bold: true,
              size: 22,
            }),
            new TextRun({
              text: q.text,
              font: DOCX_FONT,
              size: 22,
            }),
          ],
        })
      );
    }
  }

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      keepNext: true,
      spacing: { before: 240, after: 120 },
      children: [
        new TextRun({ text: 'Original request', font: DOCX_FONT, bold: true }),
      ],
    })
  );

  for (const line of data.originalRequest.split(/\r?\n/)) {
    children.push(
      new Paragraph({
        keepLines: true,
        spacing: { after: 60 },
        children: [new TextRun({ text: line || ' ', font: DOCX_FONT, size: 21 })],
      })
    );
  }

  if (data.clientReply) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        keepNext: true,
        spacing: { before: 240, after: 120 },
        children: [
          new TextRun({ text: 'Merged client reply', font: DOCX_FONT, bold: true }),
        ],
      })
    );
    for (const line of data.clientReply.split(/\r?\n/)) {
      children.push(
        new Paragraph({
          keepLines: true,
          spacing: { after: 60 },
          children: [new TextRun({ text: line || ' ', font: DOCX_FONT, size: 21 })],
        })
      );
    }
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: DOCX_FONT,
            size: 22,
            color: '0f172a',
          },
        },
      },
    },
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  downloadBlobFile(`${data.fileBaseName}.docx`, blob);
}

/**
 * Generates and downloads a formatted A4 PDF entirely in the browser.
 * Embeds @fontsource/noto-sans-devanagari and renders atomic heading+content blocks
 * via the browser's OpenType shaper + html2canvas + jsPDF so Devanagari renders
 * accurately and headings are never split from their content across page breaks.
 */
export async function exportBriefAsPdf(exportInput) {
  const data = buildExportDocumentData(exportInput);
  if (data.isEmpty) {
    throw new Error('Nothing to download yet. Analyse a client request first.');
  }

  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);

  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  const fontStack =
    '"Noto Sans Devanagari", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const h1Style =
    'margin:0 0 8px;font-size:17px;font-weight:700;color:#0f172a;border-bottom:1.5px solid #cbd5e1;padding-bottom:4px;';
  const h2Style = 'margin:0 0 4px;font-size:14px;font-weight:700;color:#1e293b;';
  const bodyStyle =
    'margin:0 0 4px;font-size:13px;line-height:1.55;color:#0f172a;white-space:pre-wrap;';

  const host = createPdfElement(
    'div',
    `position:fixed;left:-99999px;top:0;width:720px;background:#ffffff;color:#0f172a;font-family:${fontStack};padding:12px 16px;box-sizing:border-box;`
  );

  const blocks = [];
  const addBlock = (el) => {
    el.style.paddingBottom = '10px';
    host.appendChild(el);
    blocks.push(el);
  };

  // Title + Date block
  const headerBlock = createPdfElement('div', 'margin-bottom:8px;');
  headerBlock.appendChild(
    createPdfElement('h1', 'margin:0 0 4px;font-size:22px;font-weight:700;color:#0f172a;', data.title)
  );
  headerBlock.appendChild(
    createPdfElement('p', 'margin:0;font-size:12px;color:#475569;', `Date: ${data.date}`)
  );
  addBlock(headerBlock);

  // Draft brief: keep "Draft brief" heading together with first section so heading is never orphaned
  const [firstBriefSection, ...restBriefSections] = data.briefSections;
  const briefIntroBlock = createPdfElement('div', '');
  briefIntroBlock.appendChild(createPdfElement('h2', h1Style, 'Draft brief'));
  if (firstBriefSection) {
    if (firstBriefSection.heading) {
      briefIntroBlock.appendChild(
        createPdfElement('h3', h2Style, firstBriefSection.heading)
      );
    }
    firstBriefSection.lines.forEach((line) => {
      briefIntroBlock.appendChild(createPdfElement('p', bodyStyle, line));
    });
  }
  addBlock(briefIntroBlock);

  for (const section of restBriefSections) {
    const secBlock = createPdfElement('div', '');
    if (section.heading) {
      secBlock.appendChild(createPdfElement('h3', h2Style, section.heading));
    }
    section.lines.forEach((line) => {
      secBlock.appendChild(createPdfElement('p', bodyStyle, line));
    });
    addBlock(secBlock);
  }

  // Deliverables checklist: keep heading + first item together
  const [firstCheck, ...restChecks] = data.checklist;
  const checkHeadBlock = createPdfElement('div', 'margin-top:6px;');
  checkHeadBlock.appendChild(createPdfElement('h2', h1Style, 'Deliverables checklist'));
  if (firstCheck) {
    checkHeadBlock.appendChild(createPdfElement('p', bodyStyle, `☐  ${firstCheck.text}`));
  }
  addBlock(checkHeadBlock);

  for (const item of restChecks) {
    const itemBlock = createPdfElement('div', '');
    itemBlock.appendChild(createPdfElement('p', bodyStyle, `☐  ${item.text}`));
    addBlock(itemBlock);
  }

  // Questions for the client: keep heading + first question together
  const qHeadBlock = createPdfElement('div', 'margin-top:6px;');
  qHeadBlock.appendChild(createPdfElement('h2', h1Style, 'Questions for the client'));
  if (data.questions.length === 0) {
    qHeadBlock.appendChild(
      createPdfElement('p', bodyStyle, 'No open questions — all key details are confirmed.')
    );
    addBlock(qHeadBlock);
  } else {
    const [firstQ, ...restQs] = data.questions;
    qHeadBlock.appendChild(
      createPdfElement(
        'p',
        bodyStyle,
        `${firstQ.number}. [Priority ${firstQ.priority} - ${firstQ.priorityLabel}] ${firstQ.text}`
      )
    );
    addBlock(qHeadBlock);

    for (const q of restQs) {
      const qBlock = createPdfElement('div', '');
      qBlock.appendChild(
        createPdfElement(
          'p',
          bodyStyle,
          `${q.number}. [Priority ${q.priority} - ${q.priorityLabel}] ${q.text}`
        )
      );
      addBlock(qBlock);
    }
  }

  // Original request (keep heading + content together unless split across lines)
  const origBlock = createPdfElement('div', 'margin-top:6px;');
  origBlock.appendChild(createPdfElement('h2', h1Style, 'Original request'));
  origBlock.appendChild(createPdfElement('p', bodyStyle, data.originalRequest));
  addBlock(origBlock);

  if (data.clientReply) {
    const replyBlock = createPdfElement('div', 'margin-top:6px;');
    replyBlock.appendChild(createPdfElement('h2', h1Style, 'Merged client reply'));
    replyBlock.appendChild(createPdfElement('p', bodyStyle, data.clientReply));
    addBlock(replyBlock);
  }

  document.body.appendChild(host);

  try {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 36;
    const contentWidth = pageWidth - margin * 2;
    const maxContentHeight = pageHeight - margin * 2;
    let cursorY = margin;

    for (const block of blocks) {
      const canvas = await html2canvas(block, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
      });

      const scaleFactor = contentWidth / canvas.width;
      const blockHeightPt = canvas.height * scaleFactor;

      if (blockHeightPt <= maxContentHeight) {
        if (cursorY + blockHeightPt > pageHeight - margin && cursorY > margin) {
          pdf.addPage();
          cursorY = margin;
        }
        const imgData = canvas.toDataURL('image/png');
        pdf.addImage(imgData, 'PNG', margin, cursorY, contentWidth, blockHeightPt);
        cursorY += blockHeightPt;
      } else {
        // Slice oversized single block cleanly across page heights if needed
        let offsetPx = 0;
        const maxSlicePx = Math.floor(maxContentHeight / scaleFactor);
        while (offsetPx < canvas.height) {
          if (cursorY > margin) {
            pdf.addPage();
            cursorY = margin;
          }
          const sliceHeightPx = Math.min(maxSlicePx, canvas.height - offsetPx);
          const sliceCanvas = document.createElement('canvas');
          sliceCanvas.width = canvas.width;
          sliceCanvas.height = sliceHeightPx;
          const ctx = sliceCanvas.getContext('2d');
          ctx.drawImage(
            canvas,
            0,
            offsetPx,
            canvas.width,
            sliceHeightPx,
            0,
            0,
            canvas.width,
            sliceHeightPx
          );
          const sliceHeightPt = sliceHeightPx * scaleFactor;
          pdf.addImage(
            sliceCanvas.toDataURL('image/png'),
            'PNG',
            margin,
            cursorY,
            contentWidth,
            sliceHeightPt
          );
          cursorY += sliceHeightPt;
          offsetPx += sliceHeightPx;
        }
      }
    }

    pdf.save(`${data.fileBaseName}.pdf`);
  } finally {
    document.body.removeChild(host);
  }
}
