/**
 * Devanagari Hindi vague words and phrases commonly found in client requests.
 * Stored in NFC normalized form and matched using Unicode letter+mark boundaries
 * so vowel signs (matras) and nuktas are never split.
 */
export const DEVANAGARI_VAGUE_TERM_RULES = [
  {
    terms: ['तुम देख लो', 'आप देख लो', 'खुद देख लो', 'अपने हिसाब से'],
    topic: 'Decision criteria',
    reason: 'निर्णय के लिए कोई स्पष्ट मानदंड नहीं दिया गया है (no clear decision criteria)',
  },
  {
    terms: ['फॉलोअर्स और सेल्स बढ़ा दो', 'सेल्स बढ़ा दो', 'फॉलोअर्स बढ़ा दो', 'बढ़ा दो'],
    topic: 'Goals',
    reason: 'बिना किसी ठोस लक्ष्य या मापने योग्य डिलिवरेबल के ग्रोथ की मांग (no measurable growth target)',
  },
  {
    terms: ['ज़्यादा नहीं', 'ज्यादा नहीं'],
    topic: 'Scope',
    reason: 'काम या बजट की कोई स्पष्ट सीमा नहीं बताई गई है (no clear upper limit)',
  },
  {
    terms: ['कुछ भी', 'कुछ अच्छा'],
    topic: 'Scope',
    reason: 'आवश्यकताएँ स्पष्ट नहीं हैं; विकल्प पूरी तरह खुले छोड़े गए हैं (open-ended requirement)',
  },
  {
    terms: ['जितना जल्दी हो सके', 'जल्दी से'],
    topic: 'Timeline',
    reason: 'कोई निश्चित तारीख या डेडलाइन नहीं दी गई है (no specific deadline)',
  },
  {
    terms: ['सिंपल सा', 'सिंपल सी'],
    topic: 'Style & Scope',
    reason: 'अस्पष्ट हिंदी वाक्यांश जिसमें निश्चित स्कोप या डिज़ाइन रेफरेंस नहीं है (subjective scope and style)',
  },
  {
    terms: ['कम बजट', 'कम पैसे'],
    topic: 'Budget',
    reason: 'कोई सटीक बजट रेंज नहीं दी गई है (no concrete budget range)',
  },
  {
    terms: [
      'अच्छा',
      'अच्छी',
      'अच्छे',
      'बढ़िया',
      'मस्त',
      'सुंदर',
      'शानदार',
      'ज़बरदस्त',
      'जबरदस्त',
      'मॉडर्न',
      'प्रोफेशनल',
      'आकर्षक',
      'क्रिएटिव',
      'यूनिक',
      'प्रीमियम',
    ],
    topic: 'Style',
    reason: 'व्यक्तिपरक शब्द; इसके लिए ठोस डिज़ाइन उदाहरण या गाइडलाइन ज़रूरी हैं (subjective style word)',
  },
  {
    terms: ['जल्दी', 'फटाफट', 'तुरंत', 'तेज़', 'तेज'],
    topic: 'Timeline',
    reason: 'कोई निश्चित डिलीवरी समय-सीमा या मापने योग्य स्पीड लक्ष्य नहीं दिया गया है (no measurable deadline or speed target)',
  },
  {
    terms: ['थोड़ा', 'थोड़ी', 'ज़्यादा', 'ज्यादा', 'सिंपल', 'आसान', 'वगैरह'],
    topic: 'Scope',
    reason: 'अस्पष्ट मात्रा या स्कोप शब्द; स्पष्ट सीमाएँ तय करना ज़रूरी है (vague scope qualifier)',
  },
  {
    terms: ['वायरल', 'ट्रेंडिंग'],
    topic: 'Goals',
    reason: 'ऐसा परिणाम जो बिना तय डिलिवरेबल्स के मापा नहीं जा सकता (unmeasurable outcome)',
  },
  {
    terms: ['सस्ता', 'सस्ती', 'सस्ते'],
    topic: 'Budget',
    reason: 'अनुमानित बजट राशि स्पष्ट नहीं है (unspecified price expectation)',
  },
  {
    terms: ['टाइप', 'सा', 'सी'],
    topic: 'Style',
    reason: 'अस्पष्ट तुलना या स्टाइल सॉफ्टनर जिसमें कोई ठोस संदर्भ नहीं है (vague style softener)',
  },
];
