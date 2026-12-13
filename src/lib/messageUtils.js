/**
 * Pure, deterministic builders for client-ready follow-up messages (WhatsApp / Email),
 * post-merge scope confirmation messages, and safe wa.me / mailto: links.
 *
 * Never calls an AI model, never leaks AI internal analysis sentences,
 * never uses third-person ("The client wants..."), and keeps one consistent
 * language per message (English, Hinglish, or Hindi).
 */

import { getQuestionKind } from './briefGenerators.js';

const DEVANAGARI_PATTERN = /[\u0900-\u097F]/;

const HINGLISH_HINT_PATTERN =
  /\b(mujhe|chahiye|banani|bana\s+do|kar\s+do|kar\s+de|likh\s+do|hamare|hamari|apne|ke\s+liye|mein|hai|hain|nahi|nhi|jaldi|tez|mast|achha|achhi|acchi|accha|badhiya|zyada|thoda|kya|kab|kaise|kitna|aur|ek|pe|tum\s+dekh\s+lo|hisab\s+se|badha\s+do)\b/i;

const DEFAULT_MAX_URL_LENGTH = 1900;
const TRUNCATION_SUFFIX = '\n\n[Truncated for link length — use Copy message for full text]';

const TOPIC_LABELS_BY_LANGUAGE = {
  english: {
    deliverable: 'Deliverable',
    deliverables: 'Deliverables',
    'project overview': 'Project',
    timeline: 'Deadline',
    deadline: 'Deadline',
    schedule: 'Deadline',
    launch: 'Deadline',
    speed: 'Performance',
    performance: 'Performance',
    budget: 'Budget',
    features: 'Features',
    pages: 'Pages',
    style: 'Style',
    'style & scope': 'Style',
    content: 'Content',
    'content supplier': 'Content',
    'content provided by': 'Content',
    'definition of done': 'Definition of done',
    goals: 'Goals',
    usability: 'Usability',
    'decision criteria': 'Preferences',
    audience: 'Audience',
    scope: 'Scope',
  },
  hinglish: {
    deliverable: 'Deliverable',
    deliverables: 'Deliverables',
    'project overview': 'Project',
    timeline: 'Deadline',
    deadline: 'Deadline',
    schedule: 'Deadline',
    launch: 'Deadline',
    speed: 'Speed / Performance',
    performance: 'Performance',
    budget: 'Budget',
    features: 'Features',
    pages: 'Pages',
    style: 'Style',
    'style & scope': 'Style',
    content: 'Content',
    'content supplier': 'Content',
    'content provided by': 'Content',
    'definition of done': 'Completion criteria',
    goals: 'Goals',
    usability: 'Usability',
    'decision criteria': 'Pasand / Preferences',
    audience: 'Audience',
    scope: 'Scope',
  },
  hindi: {
    deliverable: 'डिलिवरेबल',
    deliverables: 'डिलिवरेबल्स',
    'project overview': 'प्रोजेक्ट',
    timeline: 'डेडलाइन',
    deadline: 'डेडलाइन',
    schedule: 'डेडलाइन',
    launch: 'डेडलाइन',
    speed: 'परफ़ॉर्मेंस',
    performance: 'परफ़ॉर्मेंस',
    budget: 'बजट',
    features: 'फ़ीचर्स',
    pages: 'पेज',
    style: 'स्टाइल',
    'style & scope': 'स्टाइल',
    content: 'कंटेंट',
    'content supplier': 'कंटेंट',
    'content provided by': 'कंटेंट',
    'definition of done': 'काम पूरा होने की शर्त',
    goals: 'लक्ष्य',
    usability: 'उपयोग में आसानी',
    'decision criteria': 'प्राथमिकताएँ',
    audience: 'ऑडियंस',
    scope: 'स्कोप',
  },
};

const OPEN_ITEM_DESCRIPTIONS = {
  english: {
    style: '2 or 3 examples you like',
    content: 'who will provide text and images',
    budget: 'budget range',
    timeline: 'target date or timeline',
    performance: 'expected load speed or target date',
    deliverables: 'exact items to be built',
    pages: 'list of pages or sections',
    features: 'specific features needed',
    definition_of_done: 'completion and handover criteria',
    goals: 'specific measurable target',
    usability: 'key user flows needed',
    decision_criteria: 'preferences or examples you like',
    project_overview: 'main goal and overview',
    scope: 'specific scope details',
  },
  hinglish: {
    style: 'pasand ke 2 ya 3 examples',
    content: 'text aur images kaun dega',
    budget: 'budget range',
    timeline: 'target date ya timeline',
    performance: 'page load speed ya ready hone ki date',
    deliverables: 'kya-kya banana hai',
    pages: 'kaun-kaun se pages ya sections chahiye',
    features: 'kaun-kaun se features chahiye',
    definition_of_done: 'kaam poora hone ki shart',
    goals: 'specific measurable target',
    usability: 'main user flow aur aasan upyog',
    decision_criteria: 'aapki pasand ya examples',
    project_overview: 'mukhya goal aur kaam ka overview',
    scope: 'exact requirements',
  },
  hindi: {
    style: 'पसंद के 2 या 3 उदाहरण',
    content: 'टेक्स्ट और फ़ोटो कौन देगा',
    budget: 'अनुमानित बजट रेंज',
    timeline: 'लक्ष्य तारीख या समय-सीमा',
    performance: 'पेज लोड स्पीड या तैयार होने की तारीख',
    deliverables: 'क्या-क्या बनाना है',
    pages: 'कौन-कौन से पेज या सेक्शन चाहिए',
    features: 'कौन-कौन से फ़ीचर्स चाहिए',
    definition_of_done: 'हैंडओवर और काम पूरा होने की शर्त',
    goals: 'सटीक मापने योग्य लक्ष्य',
    usability: 'मुख्य यूज़र फ़्लो और ज़रूरतें',
    decision_criteria: 'आपकी पसंद या उदाहरण',
    project_overview: 'मुख्य उद्देश्य और काम का सारांश',
    scope: 'सटीक आवश्यकताएँ',
  },
};

/**
 * Detects whether the client's request is Devanagari Hindi ('hindi'),
 * Roman-script Hinglish ('hinglish'), or English ('english').
 */
export function detectRequestLanguage(text = '') {
  if (typeof text !== 'string' || !text.trim()) {
    return 'english';
  }
  if (DEVANAGARI_PATTERN.test(text)) {
    return 'hindi';
  }
  return HINGLISH_HINT_PATTERN.test(text) ? 'hinglish' : 'english';
}

function normalizeLanguage(language) {
  if (language === 'hindi' || language === 'hinglish') {
    return language;
  }
  return 'english';
}

function capitalizeFirst(value) {
  if (!value) return '';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function stripLeadingArticle(value) {
  return value.replace(/^(?:a|an)\s+/i, '');
}

/**
 * Maps a raw review topic string to a concise, localized label.
 */
export function getLocalizedTopicLabel(topic = '', language = 'english') {
  const lang = normalizeLanguage(language);
  const raw = String(topic || '').trim();
  const key = raw.toLowerCase();
  const table = TOPIC_LABELS_BY_LANGUAGE[lang];

  if (table[key]) {
    return table[key];
  }
  if (/(timeline|deadline|schedule|launch|turnaround)/.test(key)) {
    return table.timeline;
  }
  if (/(performance|speed|loading|latency)/.test(key)) {
    return table.performance;
  }
  if (/(content|copy|supplier|footage|asset|material|text|photo|image)/.test(key)) {
    return table.content;
  }
  if (/(budget|price|pricing|cost|rate|payment)/.test(key)) {
    return table.budget;
  }
  if (/(style|design|tone|look|brand|visual|aesthetic|appearance)/.test(key) && !key.includes('deliverable')) {
    return table.style;
  }
  if (/(page|sitemap)/.test(key)) {
    return table.pages;
  }
  if (/(feature|function)/.test(key)) {
    return table.features;
  }
  if (/deliverable/.test(key)) {
    return table.deliverable;
  }
  if (/(definition of done|handover|acceptance|done)/.test(key)) {
    return table['definition of done'];
  }
  return raw || table.scope;
}

/**
 * Rewrites third-person model summaries (e.g. "The client wants a website.")
 * into second person ("You asked for a website") or neutral phrasing ("Website"),
 * while keeping normal phrases like "Client portal login" untouched.
 */
export function formatSummaryForClient(
  rawSummary = '',
  { language = 'english', style = 'second-person' } = {}
) {
  let text = String(rawSummary || '').trim().replace(/[।.]+$/, '');
  if (!text) return '';

  // Devanagari Hindi third-person phrasing
  text = text
    .replace(/^(?:क्लाइंट|ग्राहक|यूज़र)\s+को\s+/u, 'आपको ')
    .replace(/^(?:क्लाइंट|ग्राहक|यूज़र)\s+ने\s+/u, 'आपने ')
    .replace(/^(?:क्लाइंट|ग्राहक|यूज़र)\s+के\s+/u, 'आपके ')
    .replace(/^(?:क्लाइंट|ग्राहक|यूज़र)\s+की\s+/u, 'आपकी ')
    .replace(/^(?:क्लाइंट|ग्राहक|यूज़र)\s+का\s+/u, 'आपका ')
    .replace(/^(?:क्लाइंट|ग्राहक|यूज़र)\s+/u, 'आप ');

  // Hinglish third-person phrasing
  text = text
    .replace(/^(?:the\s+)?client\s+ko\s+/i, 'Aapko ')
    .replace(/^(?:the\s+)?client\s+ne\s+/i, 'Aapne ')
    .replace(/^(?:the\s+)?client\s+ke\s+/i, 'Aapke ')
    .replace(/^(?:the\s+)?client\s+ki\s+/i, 'Aapki ')
    .replace(/^(?:the\s+)?client\s+ka\s+/i, 'Aapka ')
    .replace(/^(?:the\s+)?client\s+(?:chahta|chahti|chahte)\s+(?:hai|hain)\s*/i, 'Aap chahte hain ');

  const wantAskInfinitive =
    /^(?:the\s+)?(?:client|customer|user)\s+(?:wants|would\s+like|needs|requires|is\s+asking|asked|requested)\s+to\s+(.+)$/i;
  const wantAskNoun =
    /^(?:the\s+)?(?:client|customer|user)\s+(?:wants|would\s+like|needs|requires|is\s+asking\s+for|asked\s+for|requested)\s+(.+)$/i;
  const lookingForMatch =
    /^(?:the\s+)?(?:client|customer|user)\s+(?:is\s+)?looking\s+(?:for|to)\s+(.+)$/i;

  if (style === 'neutral' || language === 'hinglish' || language === 'hindi') {
    if (wantAskInfinitive.test(text)) {
      text = capitalizeFirst(text.replace(wantAskInfinitive, '$1'));
    } else if (wantAskNoun.test(text)) {
      const inner = text.replace(wantAskNoun, '$1');
      text = capitalizeFirst(stripLeadingArticle(inner));
    } else if (/^(?:the\s+)?(?:client|customer|user)\s+is\s+looking\s+for\s+(.+)$/i.test(text)) {
      const inner = text.replace(
        /^(?:the\s+)?(?:client|customer|user)\s+is\s+looking\s+for\s+(.+)$/i,
        '$1'
      );
      text = capitalizeFirst(stripLeadingArticle(inner));
    } else if (lookingForMatch.test(text)) {
      text = capitalizeFirst(text.replace(lookingForMatch, '$1'));
    } else {
      text = text.replace(
        /^(?:the\s+)?(?:client|customer|user)\s+(?:mentioned|stated|specified|confirmed|shared|provided|prefers|expects|has|will|did\s+not|didn't)\s+(?:that\s+)?/i,
        ''
      );
      text = capitalizeFirst(stripLeadingArticle(text));
    }
  } else {
    if (wantAskInfinitive.test(text)) {
      text = text.replace(wantAskInfinitive, 'You asked to $1');
    } else if (wantAskNoun.test(text)) {
      text = text.replace(wantAskNoun, 'You asked for $1');
    } else if (/^(?:the\s+)?(?:client|customer|user)\s+is\s+looking\s+for\s+(.+)$/i.test(text)) {
      text = text.replace(
        /^(?:the\s+)?(?:client|customer|user)\s+is\s+looking\s+for\s+(.+)$/i,
        'You asked for $1'
      );
    } else if (lookingForMatch.test(text)) {
      text = text.replace(lookingForMatch, 'You asked to $1');
    } else {
      text = text
        .replace(/^(?:the\s+)?(?:client|customer|user)\s+prefers\b/i, 'You prefer')
        .replace(/^(?:the\s+)?(?:client|customer|user)\s+expects\b/i, 'You expect')
        .replace(/^(?:the\s+)?(?:client|customer|user)\s+has\b/i, 'You have')
        .replace(/^(?:the\s+)?(?:client|customer|user)\s+is\b/i, 'You are')
        .replace(/^(?:the\s+)?(?:client|customer|user)\s+does\s+not\b/i, 'You do not')
        .replace(/^(?:the\s+)?(?:client|customer|user)\s+doesn't\b/i, "You don't")
        .replace(/^(?:the\s+)?(?:client|customer|user)\s+has\s+not\b/i, 'You have not')
        .replace(/^(?:the\s+)?(?:client|customer|user)\s+hasn't\b/i, "You haven't")
        .replace(/^(?:the\s+)?(?:client|customer|user)\s+did\s+not\b/i, 'You did not')
        .replace(/^(?:the\s+)?(?:client|customer|user)\s+didn't\b/i, "You didn't")
        .replace(
          /^(?:the\s+)?(?:client|customer|user)\s+(mentioned|stated|specified|confirmed|shared|provided|will|can|could|already)\b/i,
          'You $1'
        );
    }
  }

  // Catch mid-sentence or possessive third-person client references
  text = text
    .replace(/^(?:the\s+)?client['’]s\b/i, language === 'hinglish' ? 'Aapka' : 'Your')
    .replace(/\b(?:the\s+)?client['’]s\b/gi, language === 'hinglish' ? 'aapka' : 'your')
    .replace(/\b(for|by|with|to|from)\s+(?:the\s+)?client\b/gi, '$1 you')
    .replace(/\bthe\s+client\b/gi, 'you');

  return text.trim();
}

/**
 * Extracts a clean value for a confirmed item, preferring the client's exact
 * quote (preserving names, numbers, and script) and stripping internal AI wrappers.
 */
function extractConfirmedValue(item) {
  const quote = typeof item?.quote === 'string' ? item.quote.trim() : '';
  if (quote) {
    return quote.replace(/[।.]+$/, '');
  }

  let value = formatSummaryForClient(item?.summary || '', {
    language: 'hinglish',
    style: 'neutral',
  });
  value = value
    .replace(
      /^(?:confirmed(?:\s+as|\s+that)?|explicitly\s+(?:stated|requested)|mentioned(?:\s+in\s+request)?)\s*[:,-]?\s*/i,
      ''
    )
    .replace(
      /^(?:deadline|launch\s+target|target\s+launch\s+date|timeline|budget|style|pages|features|deliverables?|content)\s+(?:is|are)(?:\s+confirmed\s+as)?\s+/i,
      ''
    )
    .trim();

  return value;
}

function formatConfirmedLine(item, language) {
  const label = getLocalizedTopicLabel(item.topic, language);
  const value = extractConfirmedValue(item);
  if (!value) return '';
  return `${label}: ${value}`;
}

/**
 * Builds a concise, neutral label + what is needed for an open item,
 * never including AI internal analysis judgments like "subjective" or "not clear".
 */
function formatOpenItemLine(item, language) {
  const lang = normalizeLanguage(language);
  const label = getLocalizedTopicLabel(item.topic, lang);
  const kind = getQuestionKind(
    item,
    typeof item.priority === 'number' ? item.priority : undefined
  );
  const descriptions = OPEN_ITEM_DESCRIPTIONS[lang];
  const need = descriptions[kind] || descriptions.scope;
  return `${label}: ${need}`;
}

function getConfirmedItems(items = []) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item?.category === 'confirmed' && (item.summary || item.quote))
    .map((item) => ({
      topic: item.topic || 'Detail',
      summary: (item.summary || item.quote || '').trim(),
      quote: typeof item.quote === 'string' ? item.quote.trim() : '',
    }));
}

function getOpenItems(items = []) {
  if (!Array.isArray(items)) return [];
  return items
    .filter(
      (item) =>
        (item?.category === 'unclear' || item?.category === 'missing') &&
        (item.summary || item.quote || item.topic)
    )
    .map((item) => ({
      topic: item.topic || 'Detail',
      summary: (item.summary || '').trim(),
      quote: typeof item.quote === 'string' ? item.quote.trim() : '',
    }));
}

function getDefaultEmailSubject({ confirmed, hasOpenQuestions, language }) {
  const lang = normalizeLanguage(language);
  const deliverable = confirmed.find((c) =>
    c.topic.toLowerCase().includes('deliverable')
  );
  const hint = deliverable ? extractConfirmedValue(deliverable) : '';

  if (lang === 'hindi') {
    if (hasOpenQuestions) {
      return hint
        ? `प्रोजेक्ट के बारे में कुछ सवाल: ${hint}`
        : 'आपके प्रोजेक्ट के बारे में कुछ सवाल';
    }
    return hint
      ? `कन्फर्म किया गया स्कोप: ${hint}`
      : 'कन्फर्म किए गए प्रोजेक्ट विवरण';
  }

  if (lang === 'hinglish') {
    if (hasOpenQuestions) {
      return hint
        ? `Project ke baare mein kuch sawaal: ${hint}`
        : 'Project ke baare mein kuch sawaal';
    }
    return hint ? `Project scope confirm: ${hint}` : 'Project scope confirm ho gaya';
  }

  if (hasOpenQuestions) {
    return hint ? `Quick questions: ${hint}` : 'Quick questions about your project';
  }
  return hint ? `Confirmed scope: ${hint}` : 'Confirmed project scope';
}

function formatQuestionByKindAndLanguage(kind, quote, topic, language) {
  const lang = normalizeLanguage(language);

  if (lang === 'hindi') {
    if (quote) {
      switch (kind) {
        case 'performance':
          return `आपने "${quote}" लिखा है — आपके लिए "${quote}" का क्या मतलब है (जैसे पेज कितनी तेज़ी से लोड होने चाहिए या किस तारीख तक तैयार चाहिए)?`;
        case 'style':
          return `आपने "${quote}" लिखा है — क्या आप अपनी पसंद के स्टाइल के 2 या 3 उदाहरण या रेफरेंस शेयर कर सकते हैं?`;
        case 'timeline':
          return `आपने "${quote}" लिखा है — कृपया बताएं कि आपकी सटीक समय-सीमा या लक्ष्य तारीख क्या है?`;
        case 'content':
          return `आपने "${quote}" लिखा है — कृपया स्पष्ट करें कि टेक्स्ट, फ़ोटो या अन्य सामग्री कौन उपलब्ध कराएगा?`;
        case 'budget':
          return `आपने "${quote}" लिखा है — कृपया इस प्रोजेक्ट के लिए अपना अनुमानित बजट रेंज बताएं।`;
        case 'definition_of_done':
          return `आपने "${quote}" लिखा है — हम दोनों यह कैसे तय करेंगे कि प्रोजेक्ट पूरा हो गया है और हैंडओवर के लिए तैयार है?`;
        case 'goals':
          return `आपने "${quote}" लिखा है — आप कौन-सा मापने योग्य लक्ष्य या नतीजा चाहते हैं?`;
        case 'usability':
          return `आपने "${quote}" लिखा है — उपयोग में आसानी के लिए आपकी मुख्य उम्मीदें क्या हैं?`;
        case 'decision_criteria':
          return `आपने "${quote}" लिखा है — कृपया कुछ पसंद या उदाहरण साझा करें ताकि काम आपकी उम्मीद के मुताबिक बने।`;
        default:
          return `आपने "${quote}" लिखा है — कृपया इस बारे में अपनी सटीक आवश्यकताएँ स्पष्ट करें।`;
      }
    }

    switch (kind) {
      case 'performance':
        return 'परफ़ॉर्मेंस के लिए आपकी क्या उम्मीद है (जैसे पेज कितनी तेज़ी से लोड होने चाहिए या किस तारीख तक तैयार चाहिए)?';
      case 'style':
        return 'क्या आप अपनी पसंद के स्टाइल, ब्रांड गाइडलाइन या 2-3 रेफरेंस उदाहरण शेयर कर सकते हैं?';
      case 'timeline':
        return 'कृपया अपनी पसंदीदा समय-सीमा या लॉन्च की तारीख बताएं।';
      case 'content':
        return 'कृपया बताएं कि प्रोजेक्ट का टेक्स्ट, फ़ोटो और अन्य सामग्री कौन उपलब्ध कराएगा?';
      case 'budget':
        return 'कृपया इस प्रोजेक्ट के लिए अपना बजट रेंज बताएं।';
      case 'definition_of_done':
        return 'हम दोनों यह कैसे तय करेंगे कि प्रोजेक्ट पूरा हो गया है और हैंडओवर के लिए तैयार है?';
      case 'goals':
        return 'आप इस प्रोजेक्ट से कौन-सा मापने योग्य लक्ष्य या नतीजा चाहते हैं?';
      case 'usability':
        return 'उपयोग में आसानी और यूज़र फ़्लो के लिए आपकी मुख्य आवश्यकताएँ क्या हैं?';
      case 'decision_criteria':
        return 'डिज़ाइन और तकनीकी निर्णयों के लिए आपकी क्या प्राथमिकताएँ या उदाहरण हैं?';
      case 'pages':
        return 'कृपया बताएं कि इसमें कौन-कौन से पेज या सेक्शन शामिल करने हैं?';
      case 'features':
        return 'इसमें कौन-कौन से फ़ीचर्स या सुविधाएँ शामिल होनी चाहिए?';
      case 'deliverables':
        return 'इस प्रोजेक्ट में कौन-कौन से सटीक डिलिवरेबल्स या पेज शामिल होने चाहिए?';
      case 'project_overview':
        return 'कृपया संक्षेप में बताएं कि आप क्या बनवाना चाहते हैं और इसका मुख्य उद्देश्य क्या है?';
      default:
        return `कृपया ${getLocalizedTopicLabel(topic, 'hindi')} के बारे में अपनी आवश्यकताएँ स्पष्ट करें।`;
    }
  }

  if (lang === 'hinglish') {
    if (quote) {
      switch (kind) {
        case 'performance':
          return `Aapne "${quote}" likha hai — iska exact matlab kya hai (jaise pages kitni speed se load hone chahiye ya kis date tak ready chahiye)?`;
        case 'style':
          return `Aapne "${quote}" likha hai — kya aap apni pasand ke style ke 2 ya 3 examples ya references share kar sakte hain?`;
        case 'timeline':
          return `Aapne "${quote}" likha hai — kripya batayein ki exact deadline ya target date kya hai?`;
        case 'content':
          return `Aapne "${quote}" likha hai — kripya batayein ki text, photos aur baaki content kaun dega?`;
        case 'budget':
          return `Aapne "${quote}" likha hai — kripya is project ke liye apna budget range batayein.`;
        case 'definition_of_done':
          return `Aapne "${quote}" likha hai — hum dono kaise decide karenge ki project complete aur handover ke liye ready hai?`;
        case 'goals':
          return `Aapne "${quote}" likha hai — aap kaun-sa specific target ya result chahte hain?`;
        case 'usability':
          return `Aapne "${quote}" likha hai — ease of use aur user flow ke liye aapki main expectations kya hain?`;
        case 'decision_criteria':
          return `Aapne "${quote}" likha hai — kripya kuch examples ya pasand share karein taaki decisions sahi direction mein hon.`;
        default:
          return `Aapne "${quote}" likha hai — kripya is baare mein apni exact requirements clear kar dein.`;
      }
    }

    switch (kind) {
      case 'performance':
        return 'Performance ke liye kya expectation hai (jaise pages kitni speed se load hone chahiye ya kis date tak ready chahiye)?';
      case 'style':
        return 'Kya aap apni pasand ke style, brand guidelines, ya 2-3 reference examples share kar sakte hain?';
      case 'timeline':
        return 'Kripya apni preferred timeline ya target launch date batayein.';
      case 'content':
        return 'Kripya batayein ki project ka text, photos aur baaki content kaun dega?';
      case 'budget':
        return 'Kripya is project ke liye apna budget range batayein.';
      case 'definition_of_done':
        return 'Hum dono kaise decide karenge ki project complete aur handover ke liye ready hai?';
      case 'goals':
        return 'Aap is project se kaun-sa specific target ya result chahte hain?';
      case 'usability':
        return 'Ease of use aur user flow ke liye aapki main requirements kya hain?';
      case 'decision_criteria':
        return 'Design aur technical decisions ke liye kripya kuch examples ya pasand share karein.';
      case 'pages':
        return 'Kripya batayein ki ismein kaun-kaun se pages ya sections shaamil karne hain?';
      case 'features':
        return 'Ismein kaun-kaun se features ya functionality honi chahiye?';
      case 'deliverables':
        return 'Is project mein kaun-kaun se exact deliverables ya pages shaamil honge?';
      case 'project_overview':
        return 'Kripya short mein batayein ki aapko kya banwana hai aur iska main goal kya hai?';
      default:
        return `Kripya ${getLocalizedTopicLabel(topic, 'hinglish')} ke baare mein apni requirements clear kar dein.`;
    }
  }

  return '';
}

function renderQuestionForLanguage(question, language) {
  const rawText = String(question?.text || '').trim();
  if (!rawText) return '';

  const lang = normalizeLanguage(language);
  if (lang === 'english') {
    return rawText;
  }

  // Respect manual user edits when defaultText exists and no longer matches.
  if (question.defaultText && rawText !== question.defaultText.trim()) {
    return rawText;
  }

  if (question.questionKind) {
    return formatQuestionByKindAndLanguage(
      question.questionKind,
      question.quote,
      question.topic,
      lang
    );
  }

  // Handle manually supplied auto-generated English templates.
  const quoteMatch = rawText.match(/^You mentioned "([^"]+)"\s+—/i);
  const quote = question.quote || (quoteMatch ? quoteMatch[1] : null);
  const kind = getQuestionKind(
    { topic: question.topic || '', quote },
    typeof question.priority === 'number' ? question.priority : 1
  );

  const looksLikeAutoEnglishTemplate =
    Boolean(quoteMatch) ||
    /^(Could you please|What exact deliverables|Which features|What performance|What speed|How will we both agree|What specific measurable|What specific usability)/i.test(
      rawText
    );

  if (looksLikeAutoEnglishTemplate) {
    return formatQuestionByKindAndLanguage(kind, quote, question.topic, lang);
  }

  return rawText;
}

/**
 * Builds an editable client-ready message for WhatsApp or Email using only
 * clean topic-labeled confirmed items and topic-matched questions in one consistent language.
 *
 * Returns `{ subject, body, fullText, hasOpenQuestions }`.
 */
export function buildClientMessage({
  items = [],
  questions = [],
  channel = 'whatsapp',
  tone = 'friendly',
  language = 'english',
}) {
  const lang = normalizeLanguage(language);
  const confirmed = getConfirmedItems(items);
  const safeQuestions = Array.isArray(questions)
    ? questions.filter((q) => q && typeof q.text === 'string' && q.text.trim())
    : [];
  const hasOpenQuestions = safeQuestions.length > 0;
  const isEmail = channel === 'email';
  const isFriendly = tone !== 'professional';

  const subject = getDefaultEmailSubject({
    confirmed,
    hasOpenQuestions,
    language: lang,
  });

  const confirmedLines = confirmed
    .map((c) => formatConfirmedLine(c, lang))
    .filter(Boolean)
    .map((line) => `- ${line}`);

  const lines = [];

  // Greeting
  if (isEmail) {
    if (lang === 'hindi') {
      lines.push(isFriendly ? 'नमस्ते,' : 'नमस्कार,');
    } else if (lang === 'hinglish') {
      lines.push(isFriendly ? 'Namaste,' : 'Namaskar,');
    } else {
      lines.push(isFriendly ? 'Hi there,' : 'Hello,');
    }
    lines.push('');
  }

  if (!hasOpenQuestions) {
    if (lang === 'hindi') {
      lines.push(
        isFriendly
          ? 'नमस्ते! आपके प्रोजेक्ट के सभी ज़रूरी बिंदु तय हो गए हैं — धन्यवाद!'
          : 'नमस्कार, आपके प्रोजेक्ट के सभी मुख्य विवरण कन्फर्म हो चुके हैं।'
      );
      if (confirmedLines.length > 0) {
        lines.push('');
        lines.push('अभी तक तय विवरण:');
        lines.push(...confirmedLines);
      }
      lines.push('');
      lines.push(
        isFriendly
          ? 'अब कोई खुला सवाल नहीं बचा है। कृपया बताएं क्या हम इसी तय स्कोप के साथ आगे बढ़ सकते हैं!'
          : 'अब कोई शेष प्रश्न नहीं है। कृपया पुष्टि करें कि क्या हम आगे बढ़ सकते हैं।'
      );
    } else if (lang === 'hinglish') {
      lines.push(
        isFriendly
          ? 'Namaste! Aapke project ke saare zaroori points confirm ho gaye hain — shukriya!'
          : 'Namaskar, aapke project ke sabhi zaroori points confirm ho chuke hain.'
      );
      if (confirmedLines.length > 0) {
        lines.push('');
        lines.push('Abhi tak confirm:');
        lines.push(...confirmedLines);
      }
      lines.push('');
      lines.push(
        isFriendly
          ? 'Abhi koi sawaal baaki nahi hai. Kripya bataiye agar hum isi scope ke saath aage badh sakte hain!'
          : 'Abhi koi sawaal baaki nahi hai. Kripya confirm karein ki hum aage badh sakte hain.'
      );
    } else {
      lines.push(
        isFriendly
          ? 'Thanks for sharing the details! Everything needed for the project scope is confirmed.'
          : 'Thank you for sharing the project details. All key requirements are confirmed.'
      );
      if (confirmedLines.length > 0) {
        lines.push('');
        lines.push('Confirmed so far:');
        lines.push(...confirmedLines);
      }
      lines.push('');
      lines.push(
        isFriendly
          ? 'There are no open questions left. Please let me know if you are happy to proceed!'
          : 'There are no remaining open questions. Please confirm if we may proceed.'
      );
    }
  } else {
    // Intro line
    if (lang === 'hindi') {
      if (isEmail) {
        lines.push(
          isFriendly
            ? 'आपकी प्रोजेक्ट रिक्वेस्ट के लिए धन्यवाद! सही स्कोप और समय-सीमा तय करने के लिए कृपया ये कुछ बातें स्पष्ट कर दीजिए:'
            : 'आपकी प्रोजेक्ट रिक्वेस्ट साझा करने के लिए धन्यवाद। सटीक स्कोप और अनुमान तैयार करने से पहले कृपया निम्नलिखित बिंदु स्पष्ट करें:'
        );
      } else {
        lines.push(
          isFriendly
            ? 'नमस्ते! आपकी प्रोजेक्ट रिक्वेस्ट मिली, धन्यवाद! सही प्लान बनाने के लिए कृपया ये कुछ सवाल स्पष्ट कर दीजिए:'
            : 'नमस्कार, आपकी प्रोजेक्ट रिक्वेस्ट के लिए धन्यवाद। स्कोप तय करने के लिए कृपया निम्नलिखित जानकारी स्पष्ट करें:'
        );
      }
    } else if (lang === 'hinglish') {
      if (isEmail) {
        lines.push(
          isFriendly
            ? 'Aapki project request ke liye shukriya! Sahi scope aur timeline tay karne ke liye kripya ye kuch points clear kar dijiye:'
            : 'Aapki project request share karne ke liye dhanyavaad. Sahi scope aur estimate dene ke liye kripya neeche diye points confirm karein:'
        );
      } else {
        lines.push(
          isFriendly
            ? 'Namaste! Aapki project request mili, shukriya! Sahi plan banane ke liye bas ye kuch sawaal clear kar dijiye:'
            : 'Namaskar, project request ke liye dhanyavaad. Scope tay karne ke liye kripya ye details confirm kar dein:'
        );
      }
    } else if (isEmail) {
      lines.push(
        isFriendly
          ? 'Thanks for reaching out about your project! To make sure we align on the exact scope, could you please share a few quick details?'
          : 'Thank you for sharing your project request. Before I prepare the final plan and quote, could you please clarify the following points?'
      );
    } else {
      lines.push(
        isFriendly
          ? 'Hi! Thanks for sharing your project request. Just a few quick questions so I can plan this properly:'
          : 'Hello, thank you for your project request. Please clarify the following details so I can finalize the scope:'
      );
    }

    if (confirmedLines.length > 0) {
      lines.push('');
      lines.push(
        lang === 'hindi'
          ? 'अभी तक तय विवरण:'
          : lang === 'hinglish'
            ? 'Abhi tak confirm:'
            : 'Confirmed so far:'
      );
      lines.push(...confirmedLines);
    }

    lines.push('');
    safeQuestions.forEach((question, index) => {
      lines.push(`${index + 1}. ${renderQuestionForLanguage(question, lang)}`);
    });

    lines.push('');
    if (lang === 'hindi') {
      lines.push(
        isFriendly
          ? 'जैसे ही आप ये जानकारी साझा करेंगे, मैं अपडेटेड ब्रीफ भेज दूंगा। धन्यवाद!'
          : 'आपके उत्तर मिलने के बाद मैं अपडेटेड ब्रीफ और समय-सीमा साझा करूंगा। धन्यवाद।'
      );
    } else if (lang === 'hinglish') {
      lines.push(
        isFriendly
          ? 'Jaise hi aap ye details share karenge, main updated brief bhej doonga. Shukriya!'
          : 'Aapke reply ke baad main updated brief aur timeline share kar doonga. Dhanyavaad!'
      );
    } else {
      lines.push(
        isFriendly
          ? 'Once you share these details, I will send over the final plan. Thanks!'
          : 'Once I receive your answers, I will share the updated brief and timeline. Thank you.'
      );
    }
  }

  if (isEmail) {
    lines.push('');
    if (lang === 'hindi') {
      lines.push(isFriendly ? 'सादर,\n[आपका नाम]' : 'भवदीय,\n[आपका नाम]');
    } else if (lang === 'hinglish') {
      lines.push(isFriendly ? 'Shukriya,\n[Aapka Naam]' : 'Saadar,\n[Aapka Naam]');
    } else {
      lines.push(isFriendly ? 'Best,\n[Your Name]' : 'Best regards,\n[Your Name]');
    }
  }

  const body = lines.join('\n');
  const fullText = isEmail ? `Subject: ${subject}\n\n${body}` : body;

  return {
    subject,
    body,
    fullText,
    hasOpenQuestions,
  };
}

/**
 * Builds the post-merge "Scope confirmation message" listing only confirmed
 * items (`Topic: value`) and remaining open items as short neutral labels with
 * what is needed, ending with a language-matched confirmation sign-off.
 */
export function buildScopeConfirmationMessage({
  items = [],
  questions = [],
  language = 'english',
  tone = 'friendly',
}) {
  const lang = normalizeLanguage(language);
  const confirmed = getConfirmedItems(items);
  const openItems = getOpenItems(items);
  const safeQuestions = Array.isArray(questions)
    ? questions.filter((q) => q && typeof q.topic === 'string' && q.topic.trim())
    : [];
  const isFriendly = tone !== 'professional';

  const lines = [];

  if (lang === 'hindi') {
    lines.push(
      isFriendly
        ? 'नमस्ते! आपके उत्तर के लिए धन्यवाद। अभी तक तय और बाकी बिंदुओं का सारांश नीचे है:'
        : 'नमस्कार, आपके उत्तर के बाद अपडेटेड स्कोप सारांश नीचे दिया गया है:'
    );
  } else if (lang === 'hinglish') {
    lines.push(
      isFriendly
        ? 'Namaste! Aapke reply ke liye shukriya. Abhi tak ka scope summary neeche hai:'
        : 'Namaskar, aapke reply ke baad updated scope summary neeche diya gaya hai:'
    );
  } else {
    lines.push(
      isFriendly
        ? 'Hi! Thanks for your reply. Here is a quick summary of where things stand:'
        : 'Hello, thank you for your reply. Here is the current scope summary:'
    );
  }

  lines.push('');
  lines.push(
    lang === 'hindi'
      ? 'कन्फर्म बिंदु:'
      : lang === 'hinglish'
        ? 'Abhi tak confirm:'
        : 'Confirmed:'
  );
  const confirmedLines = confirmed.map((item) => formatConfirmedLine(item, lang)).filter(Boolean);
  if (confirmedLines.length > 0) {
    confirmedLines.forEach((line) => {
      lines.push(`- ${line}`);
    });
  } else {
    lines.push(
      lang === 'hindi'
        ? '- अभी तक कोई बिंदु कन्फर्म नहीं हुआ है।'
        : lang === 'hinglish'
          ? '- Abhi tak koi point confirm nahi hua hai.'
          : '- Nothing confirmed yet.'
    );
  }

  lines.push('');
  lines.push(
    lang === 'hindi'
      ? 'अभी तय करना बाकी:'
      : lang === 'hinglish'
        ? 'Abhi baaki hai:'
        : 'Still open:'
  );

  const openSources = openItems.length > 0 ? openItems : safeQuestions;
  const seenOpenLines = new Set();
  const formattedOpenLines = [];
  for (const entry of openSources) {
    const formatted = formatOpenItemLine(entry, lang);
    if (formatted && !seenOpenLines.has(formatted)) {
      seenOpenLines.add(formatted);
      formattedOpenLines.push(`- ${formatted}`);
    }
  }

  if (formattedOpenLines.length > 0) {
    lines.push(...formattedOpenLines);
  } else {
    lines.push(
      lang === 'hindi'
        ? '- कोई बिंदु बाकी नहीं है — सभी मुख्य विवरण कन्फर्म हैं।'
        : lang === 'hinglish'
          ? '- Kuch baaki nahi hai — saari details confirm hain.'
          : '- None — all key details are confirmed.'
    );
  }

  lines.push('');
  if (lang === 'hindi') {
    lines.push('कृपया कन्फर्म करने के लिए OK लिखकर जवाब दें।');
  } else if (lang === 'hinglish') {
    lines.push('Confirm karne ke liye kripya OK reply karein');
  } else {
    lines.push('Please reply OK to confirm');
  }

  return lines.join('\n');
}

/**
 * Parses an edited Email message that may start with a "Subject: ..." line
 * into `{ subject, body }`.
 */
export function splitEmailSubjectAndBody(text = '', fallbackSubject = 'Project brief questions') {
  const normalized = String(text || '').replace(/\r\n/g, '\n');
  const match = normalized.match(/^Subject:\s*(.+?)(?:\n\n|\n|$)([\s\S]*)$/i);
  if (!match) {
    return {
      subject: fallbackSubject,
      body: normalized,
    };
  }
  return {
    subject: match[1].trim() || fallbackSubject,
    body: match[2].trimStart(),
  };
}

function safeSlice(text, end) {
  let safeEnd = Math.max(0, Math.min(text.length, end));
  if (safeEnd > 0) {
    const code = text.charCodeAt(safeEnd - 1);
    if (code >= 0xd800 && code <= 0xdbff) {
      safeEnd -= 1;
    }
  }
  return text.slice(0, safeEnd);
}

function encodeWithinUrlLimit(prefix, rawText, maxUrlLength = DEFAULT_MAX_URL_LENGTH) {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n');
  const fullEncoded = encodeURIComponent(normalized);
  if (prefix.length + fullEncoded.length <= maxUrlLength) {
    return {
      url: `${prefix}${fullEncoded}`,
      isTruncated: false,
    };
  }

  const encodedSuffix = encodeURIComponent(TRUNCATION_SUFFIX);
  const available = Math.max(0, maxUrlLength - prefix.length - encodedSuffix.length);

  // Binary search the longest slice of `normalized` whose URI-encoded form fits.
  let low = 0;
  let high = normalized.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const candidate = encodeURIComponent(safeSlice(normalized, mid));
    if (candidate.length <= available) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }

  let cut = safeSlice(normalized, low);
  const lastSpace = cut.lastIndexOf(' ');
  if (lastSpace > Math.floor(low * 0.6)) {
    cut = cut.slice(0, lastSpace);
  }

  return {
    url: `${prefix}${encodeURIComponent(cut.trimEnd())}${encodedSuffix}`,
    isTruncated: true,
  };
}

/**
 * Builds a WhatsApp wa.me link with no phone number so the user picks the contact.
 * Safely encodes special characters and truncates overly long messages for URL limits.
 */
export function buildWhatsAppLink(messageText, maxUrlLength = DEFAULT_MAX_URL_LENGTH) {
  return encodeWithinUrlLimit('https://wa.me/?text=', messageText, maxUrlLength);
}

/**
 * Builds a mailto: link using %20 space encoding (not +) for broad mail client support,
 * safely encoding special characters and bounding overly long bodies.
 */
export function buildMailtoLink(
  subject = '',
  body = '',
  maxUrlLength = DEFAULT_MAX_URL_LENGTH
) {
  const safeSubject = encodeURIComponent(String(subject || '').replace(/\r\n/g, ' ').trim());
  const prefix = `mailto:?subject=${safeSubject}&body=`;
  return encodeWithinUrlLimit(prefix, body, maxUrlLength);
}
