/**
 * Pure, deterministic builders for client-ready follow-up messages (WhatsApp / Email),
 * post-merge scope confirmation messages, and safe wa.me / mailto: links.
 *
 * Never calls an AI model and never lists unconfirmed items as agreed.
 */

const HINGLISH_HINT_PATTERN =
  /[\u0900-\u097F]|\b(mujhe|chahiye|banani|bana\s+do|kar\s+do|kar\s+de|likh\s+do|hamare|hamari|apne|ke\s+liye|mein|hai|hain|nahi|nhi|jaldi|mast|achha|achhi|acchi|accha|badhiya|zyada|thoda|kya|kab|kaise|kitna|aur|ek|pe|tum\s+dekh\s+lo|hisab\s+se|badha\s+do)\b/i;

const DEFAULT_MAX_URL_LENGTH = 1900;
const TRUNCATION_SUFFIX = '\n\n[Truncated for link length — use Copy message for full text]';

/**
 * Detects whether the client's request is Hinglish/Hindi or English.
 */
export function detectRequestLanguage(text = '') {
  if (typeof text !== 'string' || !text.trim()) {
    return 'english';
  }
  return HINGLISH_HINT_PATTERN.test(text) ? 'hinglish' : 'english';
}

function getConfirmedSummaries(items = []) {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item?.category === 'confirmed' && item.summary)
    .map((item) => ({
      topic: item.topic || 'Detail',
      summary: item.summary.trim(),
    }));
}

function getOpenItems(items = []) {
  if (!Array.isArray(items)) return [];
  return items
    .filter(
      (item) =>
        (item?.category === 'unclear' || item?.category === 'missing') &&
        item.summary
    )
    .map((item) => ({
      topic: item.topic || 'Detail',
      summary: item.summary.trim(),
    }));
}

function getDefaultEmailSubject({ confirmed, hasOpenQuestions, language }) {
  const deliverable = confirmed.find((c) =>
    c.topic.toLowerCase().includes('deliverable')
  );
  const projectHint = deliverable ? deliverable.summary.replace(/\.$/, '') : 'your project';

  if (language === 'hinglish') {
    return hasOpenQuestions
      ? `Quick questions: ${projectHint}`
      : `Scope confirmed: ${projectHint}`;
  }

  return hasOpenQuestions
    ? `Quick questions about ${projectHint}`
    : `Confirmed details: ${projectHint}`;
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
  const confirmed = getConfirmedSummaries(items);
  const safeQuestions = Array.isArray(questions)
    ? questions.filter((q) => q && typeof q.text === 'string' && q.text.trim())
    : [];
  const hasOpenQuestions = safeQuestions.length > 0;
  const isEmail = channel === 'email';
  const isFriendly = tone !== 'professional';
  const isHinglish = language === 'hinglish';

  const subject = getDefaultEmailSubject({
    confirmed,
    hasOpenQuestions,
    language,
  });

  const confirmedLine =
    confirmed.length > 0
      ? isHinglish
        ? `Abhi tak confirmed: ${confirmed.map((c) => c.summary.replace(/\.$/, '')).join('; ')}.`
        : `Confirmed so far: ${confirmed.map((c) => c.summary.replace(/\.$/, '')).join('; ')}.`
      : '';

  const lines = [];

  // Greeting
  if (isEmail) {
    lines.push(isFriendly ? 'Hi there,' : 'Hello,');
    lines.push('');
  }

  if (!hasOpenQuestions) {
    // Everything is confirmed — never return an empty message.
    if (isHinglish) {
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
    if (isHinglish) {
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
      lines.push(`${index + 1}. ${question.text.trim()}`);
    });

    lines.push('');
    if (isHinglish) {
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
    lines.push(isFriendly ? 'Best,\n[Your Name]' : 'Best regards,\n[Your Name]');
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
 * items and remaining open items, ending with "Please reply OK to confirm".
 */
export function buildScopeConfirmationMessage({
  items = [],
  questions = [],
  language = 'english',
  tone = 'friendly',
}) {
  const confirmed = getConfirmedSummaries(items);
  const openItems = getOpenItems(items);
  const safeQuestions = Array.isArray(questions)
    ? questions.filter((q) => q && typeof q.text === 'string' && q.text.trim())
    : [];
  const isHinglish = language === 'hinglish';
  const isFriendly = tone !== 'professional';

  const lines = [];

  if (isHinglish) {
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
  lines.push(isHinglish ? 'Confirmed:' : 'Confirmed:');
  if (confirmed.length > 0) {
    confirmed.forEach((item) => {
      lines.push(`- ${item.topic}: ${item.summary}`);
    });
  } else {
    lines.push(
      isHinglish
        ? '- Abhi tak koi item confirm nahi hua hai.'
        : '- No items are confirmed yet.'
    );
  }

  lines.push('');
  lines.push(isHinglish ? 'Abhi open / confirm karna baaki:' : 'Still open:');
  if (openItems.length > 0) {
    openItems.forEach((item) => {
      lines.push(`- ${item.topic}: ${item.summary}`);
    });
  } else if (safeQuestions.length > 0) {
    safeQuestions.forEach((q) => {
      lines.push(`- ${q.topic}: ${q.text.trim()}`);
    });
  } else {
    lines.push(
      isHinglish
        ? '- Koi open item nahi hai — sab details confirmed hain.'
        : '- None — all key details are confirmed.'
    );
  }

  lines.push('');
  lines.push('Please reply OK to confirm');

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
