import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExportDocumentData,
  buildExportMarkdown,
  buildExportPlainText,
  formatExportDate,
  parseDraftBriefSections,
} from './exportUtils.js';

test('formatExportDate formats YYYY-MM-DD cleanly', () => {
  const fixed = new Date(2026, 11, 5); // 2026-12-05 local
  assert.equal(formatExportDate(fixed), '2026-12-05');
});

test('buildExportMarkdown includes brief, checklist, questions, date, and original request at the end', () => {
  const md = buildExportMarkdown({
    draftBriefText: 'Deliverables\n- Build a website.',
    checklistItems: [
      { id: '1', text: 'Build a website.', checked: true },
      { id: '2', text: 'Features: To be confirmed', checked: false },
    ],
    clientQuestions: [
      {
        id: 'q1',
        priority: 4,
        priorityLabel: 'Budget',
        text: 'Could you please share your budget range?',
      },
    ],
    originalRequest: 'Build a modern website quickly.',
    date: new Date(2026, 11, 5),
  });

  assert.match(md, /Date: 2026-12-05/);
  assert.match(md, /## Draft brief/);
  assert.match(md, /- \[x\] Build a website\./);
  assert.match(md, /- \[ \] Features: To be confirmed/);
  assert.match(md, /1\. \*\*Priority 4 \(Budget\):\*\* Could you please share your budget range\?/);
  assert.ok(md.endsWith('## Original request\n\nBuild a modern website quickly.'));
});

test('buildExportPlainText includes brief, checklist, questions, date, and original request', () => {
  const txt = buildExportPlainText({
    draftBriefText: 'Deliverables\n- Gym poster.',
    checklistItems: [{ id: '1', text: 'Gym poster.', checked: false }],
    clientQuestions: [],
    originalRequest: 'Ek mast sa gym ka poster bana do.',
    clientReply: 'A4 size, red and black.',
    date: new Date(2026, 11, 5),
  });

  assert.match(txt, /Date: 2026-12-05/);
  assert.match(txt, /\[ \] Gym poster\./);
  assert.match(txt, /No open questions\./);
  assert.match(txt, /--- ORIGINAL REQUEST ---\nEk mast sa gym ka poster bana do\./);
  assert.match(txt, /--- MERGED CLIENT REPLY ---\nA4 size, red and black\./);
});

test('parseDraftBriefSections preserves edited headings, bullets, and To be confirmed sections', () => {
  const editedBrief = [
    'Project overview',
    '- Edited custom overview line',
    '',
    'Style',
    'To be confirmed',
  ].join('\n');

  const sections = parseDraftBriefSections(editedBrief);
  assert.deepEqual(sections, [
    { heading: 'Project overview', lines: ['- Edited custom overview line'] },
    { heading: 'Style', lines: ['To be confirmed'] },
  ]);
});

test('buildExportDocumentData detects empty state when nothing has been analysed yet', () => {
  const emptyDoc = buildExportDocumentData({
    draftBriefText: '',
    checklistItems: [],
    clientQuestions: [],
    originalRequest: '   ',
    clientReply: '',
    date: new Date(2026, 11, 13),
  });

  assert.equal(emptyDoc.isEmpty, true);
  assert.equal(emptyDoc.fileBaseName, 'briefready-brief-2026-12-13');
});

test('buildExportDocumentData uses edited text, preserves Devanagari Hindi, sorts questions by priority, and includes reply', () => {
  const docData = buildExportDocumentData({
    draftBriefText: 'Project overview\n- Edited: मुझे एक 5-पेज वेबसाइट चाहिए।\n\nBudget\nTo be confirmed',
    checklistItems: [
      { id: '1', text: 'Edited deliverable: 5-पेज वेबसाइट', checked: true },
      { id: '2', text: 'Features: To be confirmed', checked: false },
    ],
    clientQuestions: [
      {
        id: 'q2',
        priority: 4,
        priorityLabel: 'Budget',
        text: 'Edited budget question?',
      },
      {
        id: 'q1',
        priority: 1,
        priorityLabel: 'Scope and deliverables',
        text: 'Edited features question?',
      },
    ],
    originalRequest: 'मुझे अपने बिजनेस के लिए ek modern website chahiye.',
    clientReply: 'Budget ₹30,000 aur launch 20 December.',
    date: new Date(2026, 11, 13),
  });

  assert.equal(docData.isEmpty, false);
  assert.equal(docData.title, 'BriefReady Project Brief');
  assert.equal(docData.date, '2026-12-13');
  assert.equal(docData.fileBaseName, 'briefready-brief-2026-12-13');
  assert.equal(docData.briefSections[0].lines[0], '- Edited: मुझे एक 5-पेज वेबसाइट चाहिए।');
  assert.equal(docData.briefSections[1].lines[0], 'To be confirmed');
  assert.deepEqual(docData.checklist, [
    { text: 'Edited deliverable: 5-पेज वेबसाइट' },
    { text: 'Features: To be confirmed' },
  ]);
  assert.deepEqual(
    docData.questions.map((q) => [q.number, q.priority, q.text]),
    [
      [1, 1, 'Edited features question?'],
      [2, 4, 'Edited budget question?'],
    ]
  );
  assert.equal(docData.originalRequest, 'मुझे अपने बिजनेस के लिए ek modern website chahiye.');
  assert.equal(docData.clientReply, 'Budget ₹30,000 aur launch 20 December.');
});

test('docx library packs a valid Word archive with Devanagari Hindi text', async () => {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import('docx');
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            keepNext: true,
            children: [new TextRun('BriefReady Project Brief')],
          }),
          new Paragraph({
            children: [new TextRun('☐  मुझे एक 5-पेज वेबसाइट चाहिए।')],
          }),
        ],
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 500);
  // DOCX files are ZIP archives starting with PK\x03\x04
  assert.equal(buffer.subarray(0, 2).toString('utf8'), 'PK');
});
