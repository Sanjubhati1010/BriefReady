/**
 * Pure, deterministic generators that turn validated Review items into:
 * 1) an editable Draft brief (strictly from "confirmed" items),
 * 2) an editable Deliverables checklist, and
 * 3) prioritised, polite Questions for the client.
 *
 * These functions never call an AI model and never invent requirements.
 */

export const BRIEF_SECTIONS = [
  'Project overview',
  'Deliverables',
  'Features',
  'Style',
  'Timeline',
  'Content provided by',
  'Budget',
  'Definition of done',
];

export const QUESTION_PRIORITIES = {
  1: 'Scope and deliverables',
  2: 'Timeline',
  3: 'Content and who provides it',
  4: 'Budget',
  5: 'Style and references',
};

// Maps an item's topic string to one of the 8 Draft brief sections.
function mapTopicToBriefSection(topic = '') {
  const lower = topic.toLowerCase();

  if (/(timeline|deadline|schedule|launch|turnaround|speed)/.test(lower)) {
    return 'Timeline';
  }
  if (/(budget|price|pricing|cost|rate|payment)/.test(lower)) {
    return 'Budget';
  }
  if (/(content|copy|supplier|footage|asset|material|text|photo|image)/.test(lower)) {
    return 'Content provided by';
  }
  if (/(style|design|tone|look|brand|visual|reference|aesthetic)/.test(lower)) {
    return 'Style';
  }
  if (/(definition of done|handover|acceptance|hosting|deploy|revision|done)/.test(lower)) {
    return 'Definition of done';
  }
  if (/(feature|function|integration|login|form|payment gateway|usability)/.test(lower)) {
    return 'Features';
  }
  if (/(deliverable|page|sitemap|output|format|screen|video|logo|article)/.test(lower)) {
    return 'Deliverables';
  }
  return 'Project overview';
}

// Checks whether a topic belongs in the Deliverables checklist.
function isDeliverableOrFeatureTopic(topic = '') {
  const lower = topic.toLowerCase();
  return /(deliverable|page|sitemap|feature|function|output|format|screen|scope|definition of done|done|handover|usability)/.test(
    lower
  );
}

// Maps an unclear or missing item's topic to priority 1..5.
function getQuestionPriority(topic = '') {
  const lower = topic.toLowerCase();

  // (2) Timeline
  if (/(timeline|deadline|schedule|launch|turnaround|speed)/.test(lower)) {
    return 2;
  }
  // (3) Content and who provides it
  if (/(content|copy|supplier|footage|asset|material|text|photo|image)/.test(lower)) {
    return 3;
  }
  // (4) Budget
  if (/(budget|price|pricing|cost|rate|payment)/.test(lower)) {
    return 4;
  }
  // (5) Style and references
  if (/(style|design|tone|look|brand|visual|reference|aesthetic)/.test(lower)) {
    return 5;
  }
  // (1) Scope and deliverables (default for pages, features, deliverables, done, etc.)
  return 1;
}

// Formats a single polite, simple-English question without inventing details.
function formatQuestionText(item, priority) {
  const topicLower = (item.topic || 'this detail').toLowerCase();

  // If the client used a specific vague phrase, ask about that exact phrase.
  if (item.quote) {
    if (priority === 2) {
      return `You mentioned "${item.quote}" — could you please share the exact deadline or target date you have in mind?`;
    }
    if (priority === 3) {
      return `You mentioned "${item.quote}" — could you please clarify what content or materials you will provide?`;
    }
    if (priority === 4) {
      return `You mentioned "${item.quote}" — could you please share the budget range you have in mind?`;
    }
    if (priority === 5) {
      return `You mentioned "${item.quote}" — could you please share 2 or 3 style examples or references you like?`;
    }
    return `You mentioned "${item.quote}" for ${topicLower} — could you please clarify what specific deliverables or features you expect?`;
  }

  // Otherwise, ask directly about the missing detail in simple English.
  if (priority === 2) {
    return 'Could you please share your preferred timeline or target launch date?';
  }
  if (priority === 3) {
    return 'Could you please let me know who will provide the text, images, or other project content?';
  }
  if (priority === 4) {
    return 'Could you please share your budget range for this project?';
  }
  if (priority === 5) {
    return 'Could you please share any style preferences, brand guidelines, or reference examples?';
  }
  if (/(page|sitemap)/.test(topicLower)) {
    return 'Could you please let me know which pages or sections need to be included?';
  }
  if (/(feature|function)/.test(topicLower)) {
    return 'Could you please list the main features or actions you need included?';
  }
  if (/(done|handover|hosting|deploy)/.test(topicLower)) {
    return 'Could you please confirm what needs to be delivered and handed over for the project to count as complete?';
  }
  return `Could you please clarify the requirements for ${topicLower}?`;
}

/**
 * 1) Builds the editable Draft brief text strictly from "confirmed" items.
 *    Every section without confirmed items is set to "To be confirmed".
 */
export function buildDraftBrief(items) {
  const safeItems = Array.isArray(items) ? items : [];
  const grouped = Object.fromEntries(BRIEF_SECTIONS.map((name) => [name, []]));

  for (const item of safeItems) {
    if (item?.category !== 'confirmed') {
      continue;
    }
    const sectionName = mapTopicToBriefSection(item.topic);
    grouped[sectionName].push(`- ${item.summary}`);
  }

  return BRIEF_SECTIONS.map((sectionName) => {
    const lines = grouped[sectionName];
    const body = lines.length > 0 ? lines.join('\n') : 'To be confirmed';
    return `${sectionName}\n${body}`;
  }).join('\n\n');
}

/**
 * 2) Builds editable Deliverables checklist items from validated review points.
 *    Confirmed deliverables/features become normal lines; unresolved ones are
 *    explicitly marked "To be confirmed".
 */
export function buildDeliverablesChecklist(items) {
  const safeItems = Array.isArray(items) ? items : [];
  const checklist = [];

  safeItems.forEach((item, index) => {
    if (!item || !isDeliverableOrFeatureTopic(item.topic)) {
      return;
    }

    if (item.category === 'confirmed') {
      checklist.push({
        id: `chk-${item.id || index + 1}`,
        text: item.summary,
        checked: false,
        status: 'confirmed',
      });
    } else {
      checklist.push({
        id: `chk-${item.id || index + 1}`,
        text: `${item.topic}: To be confirmed`,
        checked: false,
        status: 'tbc',
      });
    }
  });

  if (checklist.length === 0) {
    checklist.push({
      id: 'chk-default',
      text: 'Deliverables: To be confirmed',
      checked: false,
      status: 'tbc',
    });
  }

  return checklist;
}

/**
 * 3) Builds prioritised, simple-English questions for each "unclear" or
 *    "missing" item in priority order 1..5.
 */
export function buildClientQuestions(items) {
  const safeItems = Array.isArray(items) ? items : [];
  const questions = [];

  safeItems.forEach((item, index) => {
    if (!item || (item.category !== 'unclear' && item.category !== 'missing')) {
      return;
    }

    const priority = getQuestionPriority(item.topic);
    questions.push({
      id: `q-${item.id || index + 1}`,
      priority,
      priorityLabel: QUESTION_PRIORITIES[priority],
      topic: item.topic,
      text: formatQuestionText(item, priority),
      order: index,
    });
  });

  // Sort by priority 1 -> 5 while preserving original order within the same priority.
  questions.sort((a, b) => a.priority - b.priority || a.order - b.order);

  return questions.map(({ order: _order, ...question }) => question);
}

/**
 * Formats the editable question list into clean plain text for clipboard copying.
 */
export function formatQuestionsForCopy(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return '';
  }

  return questions
    .map(
      (q, index) =>
        `${index + 1}. [Priority ${q.priority} - ${q.priorityLabel}] ${q.text}`
    )
    .join('\n');
}
