/**
 * Pure, deterministic generators that turn validated Review items into:
 * 1) an editable Draft brief (strictly from "confirmed" items),
 * 2) an editable Deliverables checklist, and
 * 3) prioritised, polite Questions for the client.
 *
 * These functions never call an AI model and never invent requirements.
 */

import { ENGLISH_VAGUE_TERM_RULES } from './vagueTermsEnglish.js';
import { HINGLISH_VAGUE_TERM_RULES } from './vagueTermsHinglish.js';
import { DEVANAGARI_VAGUE_TERM_RULES } from './vagueTermsDevanagari.js';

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

const ALL_VAGUE_RULES = [
  ...ENGLISH_VAGUE_TERM_RULES,
  ...HINGLISH_VAGUE_TERM_RULES,
  ...DEVANAGARI_VAGUE_TERM_RULES,
];

function collectTermsForTopic(predicate) {
  const set = new Set();
  for (const rule of ALL_VAGUE_RULES) {
    if (!predicate(rule.topic || '')) continue;
    for (const term of rule.terms) {
      set.add(term.normalize('NFC').trim().toLowerCase());
    }
  }
  return set;
}

const STYLE_VAGUE_QUOTE_SET = collectTermsForTopic((topic) =>
  topic.toLowerCase().includes('style')
);
const PERFORMANCE_VAGUE_QUOTE_SET = collectTermsForTopic((topic) =>
  topic.toLowerCase().includes('timeline')
);
// Ensure speed/performance terms are always recognized even if quoted alone.
for (const term of ['fast', 'quick', 'quickly', 'tez', 'tezi se', 'jaldi', 'तेज़', 'तेज', 'जल्दी']) {
  PERFORMANCE_VAGUE_QUOTE_SET.add(term.normalize('NFC').toLowerCase());
}

const PERFORMANCE_TOPIC_REGEX =
  /(timeline|deadline|schedule|launch|turnaround|speed|performance|fast|loading|response|latency|urgency)/i;
const STYLE_TOPIC_REGEX =
  /(style|design|tone|look|feel|brand|visual|reference|aesthetic|appearance|theme|vibe|quality|branding)/i;

function normalizeQuoteKey(quote) {
  return typeof quote === 'string'
    ? quote.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ')
    : '';
}

function isPerformanceOrSpeedQuote(quote) {
  const key = normalizeQuoteKey(quote);
  if (!key) return false;
  if (PERFORMANCE_VAGUE_QUOTE_SET.has(key)) return true;
  return /\b(fast|quick|quickly|tez|jaldi|fatafat|turant|asap|urgent|soon)\b|(?:तेज़|तेज|जल्दी|फटाफट|तुरंत)/iu.test(
    key
  );
}

function isStyleQuote(quote) {
  const key = normalizeQuoteKey(quote);
  if (!key) return false;
  if (STYLE_VAGUE_QUOTE_SET.has(key)) return true;
  return /\b(modern|mast|achha|achhi|acchi|accha|badhiya|clean|professional|attractive|creative|unique|premium)\b|(?:अच्छा|अच्छी|बढ़िया|मस्त|मॉडर्न|प्रोफेशनल|आकर्षक|सुंदर|शानदार|सिंपल)/iu.test(
    key
  );
}

export const QUESTION_PRIORITIES = {
  1: 'Scope and deliverables',
  2: 'Timeline',
  3: 'Content and who provides it',
  4: 'Budget',
  5: 'Style and references',
  6: 'Definition of done',
};

const SECTION_DEFAULT_QUESTIONS = {
  'Project overview': {
    priority: 1,
    topic: 'Project overview',
    text: 'Could you please share a brief overview of what you want built and its main goal?',
  },
  Deliverables: {
    priority: 1,
    topic: 'Deliverables',
    text: 'What exact deliverables or pages should be included in the project?',
  },
  Features: {
    priority: 1,
    topic: 'Features',
    text: 'Which features or functionality should be included?',
  },
  Timeline: {
    priority: 2,
    topic: 'Timeline',
    text: 'Could you please share your preferred timeline or target launch date?',
  },
  'Content provided by': {
    priority: 3,
    topic: 'Content provided by',
    text: 'Could you please let me know who will provide the text, images, or other project content?',
  },
  Budget: {
    priority: 4,
    topic: 'Budget',
    text: 'Could you please share your budget range for this project?',
  },
  Style: {
    priority: 5,
    topic: 'Style',
    text: 'Could you please share 2 or 3 style examples, brand guidelines, or references you like?',
  },
  'Definition of done': {
    priority: 6,
    topic: 'Definition of done',
    text: 'How will we both agree that the project is finished and ready for handover?',
  },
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

// Groups confirmed item summaries into the 8 Draft brief sections.
// "Project overview" is filled from confirmed Deliverable items when no separate overview item exists.
function groupConfirmedBySection(items) {
  const safeItems = Array.isArray(items) ? items : [];
  const grouped = Object.fromEntries(BRIEF_SECTIONS.map((name) => [name, []]));
  const confirmedDeliverables = [];

  for (const item of safeItems) {
    if (item?.category !== 'confirmed') {
      continue;
    }
    const sectionName = mapTopicToBriefSection(item.topic);
    grouped[sectionName].push(`- ${item.summary}`);

    if ((item.topic || '').toLowerCase().includes('deliverable')) {
      confirmedDeliverables.push(`- ${item.summary}`);
    }
  }

  if (grouped['Project overview'].length === 0 && confirmedDeliverables.length > 0) {
    grouped['Project overview'].push(...confirmedDeliverables);
  }

  return grouped;
}

// Checks whether a topic belongs in the Deliverables checklist.
function isDeliverableOrFeatureTopic(topic = '') {
  const lower = topic.toLowerCase();
  return /(deliverable|page|sitemap|feature|function|output|format|screen|scope|definition of done|done|handover|usability)/.test(
    lower
  );
}

// Maps an unclear or missing item's topic (and quote when present) to priority 1..6.
export function getQuestionPriority(topic = '', quote = null) {
  const lower = String(topic || '').toLowerCase();

  // (2) Timeline & Performance / speed expectations
  if (PERFORMANCE_TOPIC_REGEX.test(lower)) {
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
  if (STYLE_TOPIC_REGEX.test(lower)) {
    return 5;
  }
  // (6) Definition of done (after style)
  if (/(definition of done|handover|acceptance|hosting|deploy|revision|done)/.test(lower)) {
    return 6;
  }
  // Fallback using quoted vague word when topic is generic (e.g. "General")
  if (isPerformanceOrSpeedQuote(quote)) {
    return 2;
  }
  if (isStyleQuote(quote)) {
    return 5;
  }
  // (1) Scope, deliverables, pages, and features first
  return 1;
}

const SECTION_HINDI_DEFAULT_QUESTIONS = {
  'Project overview': 'कृपया बताएं कि आप क्या बनवाना चाहते हैं और इसका मुख्य उद्देश्य क्या है?',
  Deliverables: 'कृपया बताएं कि इस प्रोजेक्ट में कौन-कौन से सटीक पेज या डिलिवरेबल्स शामिल करने हैं?',
  Features: 'कृपया बताएं कि इसमें कौन-कौन से मुख्य फ़ीचर्स या सुविधाएँ होनी चाहिए?',
  Timeline: 'कृपया बताएं कि आप यह प्रोजेक्ट किस तारीख या समय-सीमा तक तैयार चाहते हैं?',
  'Content provided by': 'कृपया बताएं कि टेक्स्ट, फ़ोटो या अन्य सामग्री कौन उपलब्ध कराएगा?',
  Budget: 'कृपया इस प्रोजेक्ट के लिए अपना अनुमानित बजट बताएं?',
  Style: 'क्या आप 2 या 3 स्टाइल उदाहरण, ब्रांड गाइडलाइंस या रेफरेंस शेयर कर सकते हैं जो आपको पसंद हों?',
  'Definition of done': 'हम दोनों यह कैसे तय करेंगे कि प्रोजेक्ट पूरा हो गया है और हैंडओवर के लिए तैयार है?',
};

// Formats a single polite question matching the item's topic and language ('english' | 'hindi').
export function formatQuestionText(item = {}, priority = 1, language = 'english') {
  const topicLower = String(item.topic || 'this detail').toLowerCase();
  const quote = typeof item.quote === 'string' && item.quote.trim() ? item.quote.trim() : null;
  const isHindi = language === 'hindi';

  const isPerformanceItem =
    priority === 2 ||
    isPerformanceOrSpeedQuote(quote) ||
    /(performance|speed|fast|loading|response|latency)/i.test(topicLower);

  const isStyleItem =
    !isPerformanceItem &&
    (priority === 5 || isStyleQuote(quote) || STYLE_TOPIC_REGEX.test(topicLower));

  if (quote) {
    if (isPerformanceItem) {
      if (isPerformanceOrSpeedQuote(quote) || /(performance|speed|fast|loading|response)/i.test(topicLower)) {
        return isHindi
          ? `आपने "${quote}" लिखा है — आपके अनुसार इसका क्या मतलब है (उदाहरण के लिए, पेज कितनी तेज़ी से लोड होने चाहिए या प्रोजेक्ट किस तारीख तक तैयार चाहिए)?`
          : `You mentioned "${quote}" — what does "${quote}" mean for you here (for example, how fast should pages load or by what date should it be ready)?`;
      }
      return isHindi
        ? `आपने "${quote}" लिखा है — कृपया बताएं कि आप किस सटीक तारीख या समय-सीमा तक डिलीवरी चाहते हैं?`
        : `You mentioned "${quote}" — could you please share the exact deadline or target date you have in mind?`;
    }

    if (isStyleItem) {
      return isHindi
        ? `आपने "${quote}" लिखा है — क्या आप 2 या 3 उदाहरण या रेफरेंस शेयर कर सकते हैं जो आपको पसंद हों?`
        : `You mentioned "${quote}" — could you please share 2 or 3 style examples or references you like?`;
    }

    if (priority === 3) {
      return isHindi
        ? `आपने "${quote}" लिखा है — कृपया स्पष्ट करें कि आप कौन-सी सामग्री या टेक्स्ट/फ़ोटो खुद उपलब्ध कराएंगे?`
        : `You mentioned "${quote}" — could you please clarify what content or materials you will provide?`;
    }

    if (priority === 4) {
      return isHindi
        ? `आपने "${quote}" लिखा है — कृपया बताएं कि आपका अनुमानित बजट कितना है?`
        : `You mentioned "${quote}" — could you please share the budget range you have in mind?`;
    }

    if (priority === 6) {
      return isHindi
        ? `आपने "${quote}" लिखा है — हम दोनों यह कैसे तय करेंगे कि प्रोजेक्ट पूरा हो गया है और हैंडओवर के लिए तैयार है?`
        : `You mentioned "${quote}" — how will we both agree that the project is finished and ready for handover?`;
    }

    if (/(decision|criteria)/.test(topicLower)) {
      return isHindi
        ? `आपने "${quote}" लिखा है — क्या आप अपनी कोई खास पसंद या ज़रूरी शर्तें बता सकते हैं ताकि मुझे अंदाज़ा न लगाना पड़े?`
        : `You mentioned "${quote}" — could you please share your specific preferences or must-haves so I do not have to guess?`;
    }

    if (/(goal|outcome)/.test(topicLower)) {
      return isHindi
        ? `आपने "${quote}" लिखा है — आपके हिसाब से कौन-से ठोस परिणाम या लक्ष्य मिलने पर यह काम सफल माना जाएगा?`
        : `You mentioned "${quote}" — what specific outcome or target numbers would make this successful for you?`;
    }

    if (/(usability)/.test(topicLower)) {
      return isHindi
        ? `आपने "${quote}" लिखा है — यूज़र्स के लिए सबसे ज़रूरी आसान काम या फ्लो कौन-से होने चाहिए?`
        : `You mentioned "${quote}" — which key user actions or ease-of-use expectations matter most to you?`;
    }

    return isHindi
      ? `आपने "${quote}" लिखा है — कृपया इसके लिए सटीक आवश्यकताएँ और सीमाएँ स्पष्ट कर दें?`
      : `You mentioned "${quote}" for ${topicLower} — could you please share the exact scope or concrete requirements you expect?`;
  }

  // Missing detail with no quoted phrase
  if (isPerformanceItem) {
    if (/(performance|speed|loading|response|latency)/i.test(topicLower)) {
      return isHindi
        ? 'आपको किस तरह की परफॉर्मेंस या स्पीड चाहिए (उदाहरण के लिए, पेज कितनी तेज़ी से लोड होने चाहिए)?'
        : 'What performance expectations do you have (for example, how fast should pages load or respond)?';
    }
    return isHindi
      ? SECTION_HINDI_DEFAULT_QUESTIONS.Timeline
      : SECTION_DEFAULT_QUESTIONS.Timeline.text;
  }

  if (isStyleItem) {
    return isHindi
      ? SECTION_HINDI_DEFAULT_QUESTIONS.Style
      : SECTION_DEFAULT_QUESTIONS.Style.text;
  }

  if (priority === 3) {
    return isHindi
      ? SECTION_HINDI_DEFAULT_QUESTIONS['Content provided by']
      : SECTION_DEFAULT_QUESTIONS['Content provided by'].text;
  }
  if (priority === 4) {
    return isHindi
      ? SECTION_HINDI_DEFAULT_QUESTIONS.Budget
      : SECTION_DEFAULT_QUESTIONS.Budget.text;
  }
  if (priority === 6) {
    return isHindi
      ? SECTION_HINDI_DEFAULT_QUESTIONS['Definition of done']
      : SECTION_DEFAULT_QUESTIONS['Definition of done'].text;
  }
  if (/(page|sitemap)/.test(topicLower)) {
    return isHindi
      ? 'कृपया बताएं कि इसमें कौन-कौन से पेज या सेक्शन शामिल करने हैं?'
      : 'Could you please let me know which pages or sections need to be included?';
  }
  if (/(feature|function)/.test(topicLower)) {
    return isHindi
      ? SECTION_HINDI_DEFAULT_QUESTIONS.Features
      : SECTION_DEFAULT_QUESTIONS.Features.text;
  }
  if (/(overview)/.test(topicLower)) {
    return isHindi
      ? SECTION_HINDI_DEFAULT_QUESTIONS['Project overview']
      : SECTION_DEFAULT_QUESTIONS['Project overview'].text;
  }
  if (/(deliverable)/.test(topicLower)) {
    return isHindi
      ? SECTION_HINDI_DEFAULT_QUESTIONS.Deliverables
      : SECTION_DEFAULT_QUESTIONS.Deliverables.text;
  }

  return isHindi
    ? `कृपया "${item.topic || 'इस विषय'}" से जुड़ी आवश्यकताएँ स्पष्ट कर दें?`
    : `Could you please clarify the requirements for ${topicLower}?`;
}

/**
 * 1) Builds the editable Draft brief text strictly from "confirmed" items.
 *    "Project overview" is filled from confirmed Deliverable items when present.
 *    Every section without confirmed items is set to "To be confirmed".
 */
export function buildDraftBrief(items) {
  const grouped = groupConfirmedBySection(items);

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
 *    "missing" item AND ensures every Draft brief section that still says
 *    "To be confirmed" has a matching question in priority order 1..6.
 */
export function buildClientQuestions(items) {
  const safeItems = Array.isArray(items) ? items : [];
  const questions = [];
  const coveredSections = new Set();

  safeItems.forEach((item, index) => {
    if (!item || (item.category !== 'unclear' && item.category !== 'missing')) {
      return;
    }

    const priority = getQuestionPriority(item.topic, item.quote);
    const briefSection = mapTopicToBriefSection(item.topic);
    coveredSections.add(briefSection);

    questions.push({
      id: `q-${item.id || index + 1}`,
      priority,
      priorityLabel: QUESTION_PRIORITIES[priority],
      topic: item.topic,
      quote: item.quote ?? null,
      text: formatQuestionText(item, priority),
      order: index,
    });
  });

  // Ensure every "To be confirmed" draft brief section has at least one question.
  const groupedConfirmed = groupConfirmedBySection(safeItems);
  let extraOrder = safeItems.length;

  for (const sectionName of BRIEF_SECTIONS) {
    const isTbc = groupedConfirmed[sectionName].length === 0;
    if (!isTbc || coveredSections.has(sectionName)) {
      continue;
    }

    const template = SECTION_DEFAULT_QUESTIONS[sectionName];
    questions.push({
      id: `q-section-${sectionName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      priority: template.priority,
      priorityLabel: QUESTION_PRIORITIES[template.priority],
      topic: template.topic,
      quote: null,
      text: template.text,
      order: extraOrder,
    });
    extraOrder += 1;
  }

  // Sort by priority 1 -> 6 while preserving original order within the same priority.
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
