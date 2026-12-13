/**
 * Pure, deterministic builders for client-ready follow-up messages (WhatsApp / Email),
 * post-merge scope confirmation messages, and safe wa.me / mailto: links.
 *
 * Never calls an AI model and never lists unconfirmed items as agreed.
 */

import { formatQuestionText, getQuestionPriority } from './briefGenerators.js';

const DEVANAGARI_PATTERN = /[\u0900-\u097F]/;
const HINGLISH_HINT_PATTERN =
  /\b(mujhe|chahiye|banani|bana\s+do|kar\s+do|kar\s+de|likh\s+do|hamare|hamari|apne|ke\s+liye|mein|hai|hain|nahi|nhi|jaldi|tez|tezi|mast|achha|achhi|acchi|accha|badhiya|zyada|thoda|kya|kab|kaise|kitna|aur|ek|pe|tum\s+dekh\s+lo|hisab\s+se|badha\s+do)\b/i;

const DEFAULT_MAX_URL_LENGTH = 1900;
const TRUNCATION_SUFFIX = '\n\n[Truncated for link length — use Copy message for full text]';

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

function capitalizeFirst(value) {
  if (!value) return '';
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Strips or rewrites third-person client references (e.g. "The client wants...")
 * into either a neutral phrase ("Website") or second-person phrasing ("You asked for a website"),
 * because messages are sent directly TO the client.
 */
export function formatSummaryForClient(summary = '', language = 'english', mode = 'auto') {
  const cleaned = String(summary || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  const useNeutral = mode === 'neutral' || language !== 'english';
  let result = cleaned;

  if (useNeutral) {
    result = result
      .replace(
        /^(?:the\s+)?client\s+(?:wants|would\s+like|needs|requires|is\s+asking\s+for|is\s+looking\s+for|requested|asked\s+for)\s+to\s+/i,
        ''
      )
      .replace(
        /^(?:the\s+)?client\s+(?:wants|would\s+like|needs|requires|is\s+asking\s+for|is\s+looking\s+for|requested|asked\s+for)\s+(?:a\s+|an\s+)?/i,
        ''
      )
      .replace(
        /^(?:the\s+)?client\s+(?:mentioned|noted|specified|shared|confirmed|provided|prefers)\s+(?:a\s+|an\s+)?/i,
        ''
      )
      .replace(
        /^(?:the\s+)?client\s+(?:did\s+not|didn't|has\s+not|hasn't)\s+(?:mention|mentioned|specify|specified|provide|provided|share|shared)\s+(?:a\s+|an\s+|any\s+)?/i,
        'No '
      );

    if (result.startsWith('No ') && !/\bmentioned\b|\bprovided\b|\bspecified\b/i.test(result)) {
      result = `${result.replace(/\.$/, '')} mentioned yet.`;
    }
  } else {
    result = result
      .replace(
        /^(?:the\s+)?client\s+(?:wants|would\s+like|needs|requires|is\s+asking\s+for|is\s+looking\s+for|requested|asked\s+for)\s+to\s+/i,
        'You asked to '
      )
      .replace(
        /^(?:the\s+)?client\s+(?:wants|would\s+like|needs|requires|is\s+asking\s+for|is\s+looking\s+for|requested|asked\s+for)\s+/i,
        'You asked for '
      )
      .replace(
        /^(?:the\s+)?client\s+(mentioned|noted|specified|shared|confirmed|provided|prefers)\s+/i,
        (_m, verb) => `You ${verb} `
      )
      .replace(/^(?:the\s+)?client\s+(?:did\s+not|didn't)\s+/i, "You didn't ")
      .replace(/^(?:the\s+)?client\s+(?:has\s+not|hasn't)\s+/i, "You haven't ")
      .replace(/^(?:the\s+)?client\s+(has|will|can)\s+/i, (_m, aux) => `You ${aux} `)
      .replace(/^(?:the\s+)?client\s+is\s+/i, 'You are ');
  }

  result = result
    .replace(/^(?:the\s+)?client's\s+/i, 'Your ')
    .replace(/\bthe\s+client's\b/gi, 'your')
    .replace(/\bclient's\b/gi, 'your')
    .replace(/\bthe\s+client\b/gi, 'you')
    .replace(/\b(by|from|for|with|to)\s+client\b/gi, '$1 you')
    .replace(/^क्लाइंट\s+चाहते\s+हैं\s+(?:कि\s+)?/u, 'आप चाहते हैं ')
    .replace(/^क्लाइंट\s+को\s+/u, 'आपको ')
    .replace(/^क्लाइंट\s+ने\s+/u, 'आपने ')
    .replace(/क्लाइंट\s+के\s+/gu, 'आपके ')
    .replace(/क्लाइंट/gu, 'आप');

  return capitalizeFirst(result.trim());
}

function getConfirmedSummaries(items = [], language = 'english') {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item?.category === 'confirmed' && item.summary)
    .map((item) => ({
      topic: item.topic || 'Detail',
      summary: formatSummaryForClient(item.summary, language),
      neutralSummary: formatSummaryForClient(item.summary, language, 'neutral'),
    }));
}

function getOpenItems(items = [], language = 'english') {
  if (!Array.isArray(items)) return [];
  return items
    .filter(
      (item) =>
        (item?.category === 'unclear' || item?.category === 'missing') &&
        item.summary
    )
    .map((item) => ({
      topic: item.topic || 'Detail',
      summary: formatSummaryForClient(item.summary, language),
    }));
}

function getDefaultEmailSubject({ confirmed, hasOpenQuestions, language }) {
  const deliverable = confirmed.find((c) =>
    c.topic.toLowerCase().includes('deliverable')
  );
  const projectHint = deliverable
    ? deliverable.neutralSummary.replace(/[.।]+$/, '')
    : language === 'hindi'
      ? 'आपके प्रोजेक्ट'
      : 'your project';

  if (language === 'hindi') {
    return hasOpenQuestions
      ? `कुछ सवाल: ${projectHint}`
      : `स्कोप कन्फर्म: ${projectHint}`;
  }

  if (language === 'hinglish') {
    return hasOpenQuestions
      ? `Quick questions: ${projectHint}`
      : `Scope confirmed: ${projectHint}`;
  }

  return hasOpenQuestions
    ? `Quick questions about ${projectHint}`
    : `Confirmed details: ${projectHint}`;
}

function stripTrailingPunctuation(text) {
  return String(text || '').trim().replace(/[.।]+$/, '');
}

function localizeQuestionForMessage(question, items, language) {
  const rawText = String(question?.text || '').trim();
  if (!rawText || language !== 'hindi') {
    return rawText;
  }

  const quoteMatch = rawText.match(/^You mentioned\s+"([^"]+)"/i);
  const matchedItem = Array.isArray(items)
    ? items.find(
        (item) =>
          (item?.category === 'unclear' || item?.category === 'missing') &&
          ((question.quote && item.quote === question.quote) ||
            (quoteMatch?.[1] && item.quote === quoteMatch[1]) ||
            (question.id && `q-${item.id}` === question.id))
      )
    : null;

  const effectiveItem = {
    topic: matchedItem?.topic || question?.topic || 'General',
    quote: matchedItem?.quote ?? question?.quote ?? quoteMatch?.[1] ?? null,
  };
  const priority =
    typeof question?.priority === 'number'
      ? question.priority
      : getQuestionPriority(effectiveItem.topic, effectiveItem.quote);

  const generatedEnglish = formatQuestionText(effectiveItem, priority, 'english');
  const textOutsideQuotes = rawText.replace(/"[^"]*"/g, '');
  const hasNonQuoteDevanagari = DEVANAGARI_PATTERN.test(textOutsideQuotes);

  // Convert auto-generated English questions into consistent Devanagari Hindi
  // while keeping custom Hindi edits intact.
  if (rawText === generatedEnglish || !hasNonQuoteDevanagari) {
    return formatQuestionText(effectiveItem, priority, 'hindi');
  }

  return rawText;
}

/**
 * Builds an editable client-ready message for WhatsApp or Email using only
 * confirmed items and generated questions.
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
  const confirmed = getConfirmedSummaries(items, language);
  const safeQuestions = Array.isArray(questions)
    ? questions
        .filter((q) => q && typeof q.text === 'string' && q.text.trim())
        .map((q) => ({
          ...q,
          renderedText: localizeQuestionForMessage(q, items, language),
        }))
    : [];
  const hasOpenQuestions = safeQuestions.length > 0;
  const isEmail = channel === 'email';
  const isFriendly = tone !== 'professional';
  const isHinglish = language === 'hinglish';
  const isHindi = language === 'hindi';

  const subject = getDefaultEmailSubject({
    confirmed,
    hasOpenQuestions,
    language,
  });

  const confirmedSummaryList = confirmed
    .map((c) => stripTrailingPunctuation(c.summary))
    .join('; ');

  const confirmedLine =
    confirmed.length > 0
      ? isHindi
        ? `अब तक कन्फर्म: ${confirmedSummaryList}।`
        : isHinglish
          ? `Abhi tak confirmed: ${confirmedSummaryList}.`
          : `Confirmed so far: ${confirmedSummaryList}.`
      : '';

  const lines = [];

  // Greeting
  if (isEmail) {
    lines.push(isHindi ? 'नमस्ते,' : isFriendly ? 'Hi there,' : 'Hello,');
    lines.push('');
  }

  if (!hasOpenQuestions) {
    // Everything is confirmed — never return an empty message.
    if (isHindi) {
      lines.push(
        isFriendly
          ? 'नमस्ते! आपके प्रोजेक्ट रिक्वेस्ट की सभी मुख्य बातें स्पष्ट और कन्फर्म हो चुकी हैं — धन्यवाद!'
          : 'नमस्ते, आपके प्रोजेक्ट रिक्वेस्ट से जुड़े सभी ज़रूरी विवरण कन्फर्म हो चुके हैं।'
      );
      if (confirmedLine) {
        lines.push('');
        lines.push(confirmedLine);
      }
      lines.push('');
      lines.push(
        isFriendly
          ? 'अभी कोई खुला सवाल बाकी नहीं है। कृपया बताएं कि क्या हम इसी तय स्कोप के साथ आगे बढ़ सकते हैं!'
          : 'फिलहाल कोई प्रश्न शेष नहीं है। कृपया पुष्टि करें कि क्या हम इसी स्कोप के साथ अगले चरण शुरू कर सकते हैं।'
      );
    } else if (isHinglish) {
      lines.push(
        isFriendly
          ? 'Namaste! Aapki request ke saare key details clear aur confirmed hain — thank you!'
          : 'Namaste, aapki project request ke sabhi zaroori details confirm ho chuke hain.'
      );
      if (confirmedLine) {
        lines.push('');
        lines.push(confirmedLine);
      }
      lines.push('');
      lines.push(
        isFriendly
          ? 'Abhi koi open question nahi hai. Main isi confirmed scope ke hisaab se next steps share karta hoon — please confirm kar dijiyega!'
          : 'Filhal koi open question baaki nahi hai. Kripya batayein agar hum isi scope ke saath aage badh sakte hain.'
      );
    } else {
      lines.push(
        isFriendly
          ? 'Thanks for sharing the details! Everything needed for the project scope is confirmed.'
          : 'Thank you for sharing the project details. All key requirements are now confirmed.'
      );
      if (confirmedLine) {
        lines.push('');
        lines.push(confirmedLine);
      }
      lines.push('');
      lines.push(
        isFriendly
          ? 'There are no open questions left. Please let me know if you are happy to proceed with this scope!'
          : 'There are no remaining open questions. Please confirm if we may proceed with the next steps.'
      );
    }
  } else {
    // Intro line
    if (isHindi) {
      if (isEmail) {
        lines.push(
          isFriendly
            ? 'आपके प्रोजेक्ट के लिए संपर्क करने का धन्यवाद! सही स्कोप और टाइमलाइन तय करने के लिए कृपया ये कुछ बातें स्पष्ट कर दें:'
            : 'आपकी प्रोजेक्ट रिक्वेस्ट साझा करने के लिए धन्यवाद। सटीक प्लान और बजट तैयार करने से पहले कृपया निम्नलिखित बिंदुओं को स्पष्ट करें:'
        );
      } else {
        lines.push(
          isFriendly
            ? 'नमस्ते! आपकी प्रोजेक्ट रिक्वेस्ट मिली, धन्यवाद! सही प्लान बनाने के लिए कृपया ये कुछ बातें स्पष्ट कर दें:'
            : 'नमस्ते, आपकी प्रोजेक्ट रिक्वेस्ट के लिए धन्यवाद। स्कोप फाइनल करने के लिए कृपया ये विवरण स्पष्ट करें:'
        );
      }
    } else if (isHinglish) {
      if (isEmail) {
        lines.push(
          isFriendly
            ? 'Aapki project request ke liye thank you! Scope aur timeline finalize karne ke liye bas ye kuch points clear kar dijiye:'
            : 'Aapki project request share karne ke liye dhanyavaad. Sahi scope aur estimate dene ke liye kripya neeche diye points confirm karein:'
        );
      } else {
        lines.push(
          isFriendly
            ? 'Hi! Aapki project request mili, thank you! Quote aur plan final karne ke liye bas ye kuch questions clear kar dijiye:'
            : 'Hello! Project request ke liye dhanyavaad. Scope finalize karne ke liye kripya ye details confirm kar dein:'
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

    if (confirmedLine) {
      lines.push('');
      lines.push(confirmedLine);
    }

    lines.push('');
    safeQuestions.forEach((question, index) => {
      lines.push(`${index + 1}. ${question.renderedText}`);
    });

    lines.push('');
    if (isHindi) {
      lines.push(
        isFriendly
          ? 'जैसे ही आप ये जानकारी साझा करेंगे, मैं अपडेटेड ब्रीफ़ और टाइमलाइन भेज दूँगा। धन्यवाद!'
          : 'आपके उत्तर मिलने के बाद मैं अपडेटेड ब्रीफ़ और अगले चरण साझा कर दूँगा। धन्यवाद!'
      );
    } else if (isHinglish) {
      lines.push(
        isFriendly
          ? 'Jaise hi aap ye share karenge, main updated brief aur timeline bhej doonga. Thank you!'
          : 'Aapke reply ke baad main updated brief aur next steps share kar doonga. Dhanyavaad!'
      );
    } else {
      lines.push(
        isFriendly
          ? 'Once you share these details, I will send over the final plan. Thanks!'
          : 'Once I receive your answers, I will share the updated brief and timeline.'
      );
    }
  }

  if (isEmail) {
    lines.push('');
    if (isHindi) {
      lines.push(isFriendly ? 'धन्यवाद,\n[आपका नाम]' : 'सादर,\n[आपका नाम]');
    } else {
      lines.push(isFriendly ? 'Best,\n[Your Name]' : 'Best regards,\n[Your Name]');
    }
  }

  const body = lines.join('\n');
  const fullText = isEmail
    ? `${isHindi ? 'विषय' : 'Subject'}: ${subject}\n\n${body}`
    : body;

  return {
    subject,
    body,
    fullText,
    hasOpenQuestions,
  };
}

/**
 * Builds the post-merge "Scope confirmation message" listing only confirmed
 * items and remaining open items, ending with "Please reply OK to confirm".
 */
export function buildScopeConfirmationMessage({
  items = [],
  questions = [],
  language = 'english',
  tone = 'friendly',
}) {
  const confirmed = getConfirmedSummaries(items, language);
  const openItems = getOpenItems(items, language);
  const safeQuestions = Array.isArray(questions)
    ? questions
        .filter((q) => q && typeof q.text === 'string' && q.text.trim())
        .map((q) => ({
          ...q,
          renderedText: localizeQuestionForMessage(q, items, language),
        }))
    : [];
  const isHindi = language === 'hindi';
  const isHinglish = language === 'hinglish';
  const isFriendly = tone !== 'professional';

  const lines = [];

  if (isHindi) {
    lines.push(
      isFriendly
        ? 'नमस्ते! आपके जवाब के लिए धन्यवाद। अब तक तय हुआ स्कोप इस प्रकार है:'
        : 'नमस्ते, आपके उत्तर के बाद अपडेटेड स्कोप सारांश नीचे दिया गया है:'
    );
  } else if (isHinglish) {
    lines.push(
      isFriendly
        ? 'Hi! Aapke reply ke liye thank you. Abhi tak ka scope summary ye hai:'
        : 'Hello, aapke reply ke baad updated scope summary neeche diya gaya hai:'
    );
  } else {
    lines.push(
      isFriendly
        ? 'Hi! Thanks for your reply. Here is a quick summary of where things stand:'
        : 'Hello, thank you for your reply. Here is the current scope summary:'
    );
  }

  lines.push('');
  lines.push(isHindi ? 'कन्फर्म बातें:' : 'Confirmed:');
  if (confirmed.length > 0) {
    confirmed.forEach((item) => {
      lines.push(`- ${item.topic}: ${item.summary}`);
    });
  } else {
    lines.push(
      isHindi
        ? '- अभी तक कोई बिंदु कन्फर्म नहीं हुआ है।'
        : isHinglish
          ? '- Abhi tak koi item confirm nahi hua hai.'
          : '- No items are confirmed yet.'
    );
  }

  lines.push('');
  lines.push(
    isHindi
      ? 'अभी स्पष्ट करना बाकी:'
      : isHinglish
        ? 'Abhi open / confirm karna baaki:'
        : 'Still open:'
  );
  if (openItems.length > 0) {
    openItems.forEach((item) => {
      lines.push(`- ${item.topic}: ${item.summary}`);
    });
  } else if (safeQuestions.length > 0) {
    safeQuestions.forEach((q) => {
      lines.push(`- ${q.topic}: ${q.renderedText}`);
    });
  } else {
    lines.push(
      isHindi
        ? '- कोई खुला बिंदु नहीं है — सभी मुख्य विवरण कन्फर्म हैं।'
        : isHinglish
          ? '- Koi open item nahi hai — sab details confirmed hain.'
          : '- None — all key details are confirmed.'
    );
  }

  lines.push('');
  lines.push(
    isHindi
      ? 'कन्फर्म करने के लिए कृपया OK रिप्लाई करें।'
      : 'Please reply OK to confirm'
  );

  return lines.join('\n');
}

/**
 * Parses an edited Email message that may start with a "Subject: ..." or "विषय: ..." line
 * into `{ subject, body }`.
 */
export function splitEmailSubjectAndBody(text = '', fallbackSubject = 'Project brief questions') {
  const normalized = String(text || '').replace(/\r\n/g, '\n');
  const match = normalized.match(/^(?:Subject|विषय):\s*(.+?)(?:\n\n|\n|$)([\s\S]*)$/i);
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
