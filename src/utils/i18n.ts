export type AppLanguage = 'en' | 'hi' | 'hinglish' | 'mr' | 'gu' | 'ta';

export interface LanguageOption {
  code: AppLanguage;
  label: string;
  nativeLabel: string;
  bcp47: string;
  aiDirective: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    bcp47: 'en-IN',
    aiDirective: 'Respond in clear, professional Indian Business English.',
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    bcp47: 'hi-IN',
    aiDirective: 'Respond naturally in Hindi (Devanagari script, हिन्दी), keeping numbers and ₹ amounts crisp.',
  },
  {
    code: 'hinglish',
    label: 'Hinglish',
    nativeLabel: 'Hinglish',
    bcp47: 'hi-IN',
    aiDirective: 'Respond naturally in conversational Hinglish (Hindi written in English script, as spoken by Indian business owners).',
  },
  {
    code: 'mr',
    label: 'Marathi',
    nativeLabel: 'मराठी',
    bcp47: 'mr-IN',
    aiDirective: 'Respond naturally in Marathi (मराठी), keeping financial figures and ₹ amounts clear.',
  },
  {
    code: 'gu',
    label: 'Gujarati',
    nativeLabel: 'ગુજરાતી',
    bcp47: 'gu-IN',
    aiDirective: 'Respond naturally in Gujarati (ગુજરાતી), keeping Khata and business figures clear.',
  },
  {
    code: 'ta',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    bcp47: 'ta-IN',
    aiDirective: 'Respond naturally in Tamil (தமிழ்), keeping financial figures and ₹ amounts clear.',
  },
];

export interface UiDictionary {
  brandName: string;
  nav: {
    executive: string;
    reports: string;
    assistant: string;
    finance: string;
    itr: string;
    vault: string;
    mail: string;
    research: string;
    studio: string;
    privacy: string;
  };
  voiceAdvisor: string;
  languageLabel: string;
  signInGoogle: string;
  signingIn: string;
  assistant: {
    heading: string;
    subheading: string;
    alwaysListeningOn: string;
    alwaysListeningOff: string;
    listeningHint: string;
    startListening: string;
    stopListening: string;
    uploadAudio: string;
    transcribing: string;
    commandPlaceholder: string;
    sendCommand: string;
    webSearchToggle: string;
    webSearchActive: string;
    dueRemindersTitle: string;
    noDueReminders: string;
    snooze30m: string;
    markDone: string;
    todosTab: string;
    khataTab: string;
    addTodoTitle: string;
    addTodoBtn: string;
    todoPlaceholder: string;
    pendingTasks: string;
    completedTasks: string;
    khataSummaryReceivable: string;
    khataSummaryPayable: string;
    khataSummaryNet: string;
    khataSummaryAccounts: string;
    youGave: string;
    youGot: string;
    youWillGet: string;
    youWillGive: string;
    settled: string;
    addParty: string;
    addEntry: string;
    partyNamePlaceholder: string;
    amountPlaceholder: string;
    notePlaceholder: string;
    voiceBadge: string;
    liveTranscriptLabel: string;
    runTranscriptBtn: string;
    clearTranscriptBtn: string;
    sourcesLabel: string;
  };
}

const EN: UiDictionary = {
  brandName: 'VYAPARI',
  nav: {
    executive: 'Executive Brief',
    reports: 'Daily Reports & Bills',
    assistant: 'Personal Assistant',
    finance: 'Finance & Ledger',
    itr: 'ITR & Compliance',
    vault: 'Document Vault',
    mail: 'Executive Mail',
    research: 'Deep Research',
    studio: 'Visual Studio',
    privacy: 'Privacy & Security',
  },
  voiceAdvisor: 'Voice Advisor',
  languageLabel: 'Language',
  signInGoogle: 'Sign in with Google',
  signingIn: 'Signing in...',
  assistant: {
    heading: 'Always-On Personal Assistant, To-Do & Khata Desk',
    subheading: 'Speak commands anytime to add tasks, trigger reminders, update party Khatas, or search live web data.',
    alwaysListeningOn: 'Always Listening Active',
    alwaysListeningOff: 'Listener Standby',
    listeningHint: 'Speak naturally in your selected language — live transcription captures your commands in real time.',
    startListening: 'Start Listening',
    stopListening: 'Stop Listening',
    uploadAudio: 'Transcribe Voice Note',
    transcribing: 'Transcribing...',
    commandPlaceholder: 'Speak or type a command (e.g. "Remind me to call CA at 5 PM" or "Added ₹15,000 You Gave to Sharma Traders")...',
    sendCommand: 'Execute',
    webSearchToggle: 'Google Search',
    webSearchActive: 'Live Search On',
    dueRemindersTitle: 'Active Work Reminders',
    noDueReminders: 'No overdue reminders right now. Upcoming tasks are monitored automatically.',
    snooze30m: 'Snooze 30m',
    markDone: 'Done',
    todosTab: 'To-Do & Reminders',
    khataTab: 'Accounts & Khata Book',
    addTodoTitle: 'Add Task / Reminder',
    addTodoBtn: 'Add Task',
    todoPlaceholder: 'Task or reminder title...',
    pendingTasks: 'Pending Work',
    completedTasks: 'Completed',
    khataSummaryReceivable: 'Total Receivable (Lena)',
    khataSummaryPayable: 'Total Payable (Dena)',
    khataSummaryNet: 'Net Khata Balance',
    khataSummaryAccounts: 'Cash & Bank Accounts',
    youGave: 'You Gave (Udhar)',
    youGot: 'You Got (Received)',
    youWillGet: 'You Will Get',
    youWillGive: 'You Will Give',
    settled: 'Settled',
    addParty: 'Add Khata / Account',
    addEntry: 'Record Entry',
    partyNamePlaceholder: 'Party or account name...',
    amountPlaceholder: 'Amount (₹)',
    notePlaceholder: 'Bill no. or narration...',
    voiceBadge: 'Voice',
    liveTranscriptLabel: 'Live Voice Transcript',
    runTranscriptBtn: 'Execute Command',
    clearTranscriptBtn: 'Clear',
    sourcesLabel: 'Google Search Sources',
  },
};

const HI: UiDictionary = {
  brandName: 'VYAPARI',
  nav: {
    executive: 'एग्जीक्यूटिव ब्रीफ',
    reports: 'डेली रिपोर्ट और बिल',
    assistant: 'पर्सनल असिस्टेंट',
    finance: 'वित्त और खाता बही',
    itr: 'ITR और अनुपालन',
    vault: 'डॉक्यूमेंट वॉल्ट',
    mail: 'एग्जीक्यूटिव मेल',
    research: 'डीप रिसर्च',
    studio: 'विजुअल स्टूडियो',
    privacy: 'गोपनीयता और सुरक्षा',
  },
  voiceAdvisor: 'वॉइस सलाहकार',
  languageLabel: 'भाषा',
  signInGoogle: 'Google से साइन इन करें',
  signingIn: 'साइन इन हो रहा है...',
  assistant: {
    heading: 'पर्सनल असिस्टेंट, टू-डू और खाता बुक',
    subheading: 'कभी भी बोलकर काम जोड़ें, रिमाइंडर सेट करें, पार्टी खाता अपडेट करें या लाइव वेब जानकारी पूछें।',
    alwaysListeningOn: 'हमेशा सुन रहा है (चालू)',
    alwaysListeningOff: 'सुनने के लिए तैयार',
    listeningHint: 'अपनी चुनी हुई भाषा में स्वाभाविक रूप से बोलें — लाइव ट्रांसक्रिप्शन तुरंत आपके आदेश नोट करेगा।',
    startListening: 'सुनना शुरू करें',
    stopListening: 'रोकें',
    uploadAudio: 'वॉइस नोट ट्रांसक्राइब करें',
    transcribing: 'ट्रांसक्राइब हो रहा है...',
    commandPlaceholder: 'बोलें या लिखें (जैसे "शर्मा ट्रेडर्स को 15000 उधार दिए" या "शाम 5 बजे CA को कॉल का रिमाइंडर लगाओ")...',
    sendCommand: 'आदेश चलाएं',
    webSearchToggle: 'Google खोज',
    webSearchActive: 'लाइव खोज चालू',
    dueRemindersTitle: 'सक्रिय कार्य रिमाइंडर',
    noDueReminders: 'अभी कोई लंबित रिमाइंडर नहीं है। आने वाले काम अपने आप ट्रैक हो रहे हैं।',
    snooze30m: '30 मिनट टालें',
    markDone: 'पूर्ण',
    todosTab: 'टू-डू और रिमाइंडर',
    khataTab: 'अकाउंट्स और खाता बुक',
    addTodoTitle: 'नया कार्य / रिमाइंडर जोड़ें',
    addTodoBtn: 'कार्य जोड़ें',
    todoPlaceholder: 'कार्य या रिमाइंडर लिखें...',
    pendingTasks: 'बाकी कार्य',
    completedTasks: 'पूर्ण कार्य',
    khataSummaryReceivable: 'कुल लेना (Receivable)',
    khataSummaryPayable: 'कुल देना (Payable)',
    khataSummaryNet: 'शुद्ध खाता बैलेंस',
    khataSummaryAccounts: 'कैश और बैंक बैलेंस',
    youGave: 'आपने दिए (उधार)',
    youGot: 'आपको मिले (जमा)',
    youWillGet: 'लेना बाकी',
    youWillGive: 'देना बाकी',
    settled: 'हिसाब बराबर',
    addParty: 'नया खाता / पार्टी जोड़ें',
    addEntry: 'एंट्री दर्ज करें',
    partyNamePlaceholder: 'पार्टी या खाते का नाम...',
    amountPlaceholder: 'राशि (₹)',
    notePlaceholder: 'बिल नंबर या विवरण...',
    voiceBadge: 'वॉइस',
    liveTranscriptLabel: 'लाइव वॉइस ट्रांसक्रिप्ट',
    runTranscriptBtn: 'कमांड चलाएं',
    clearTranscriptBtn: 'साफ़ करें',
    sourcesLabel: 'Google खोज स्रोत',
  },
};

const HINGLISH: UiDictionary = {
  brandName: 'VYAPARI',
  nav: {
    executive: 'Executive Brief',
    reports: 'Daily Reports & Bills',
    assistant: 'Personal Assistant',
    finance: 'Finance & Ledger',
    itr: 'ITR & Compliance',
    vault: 'Document Vault',
    mail: 'Executive Mail',
    research: 'Deep Research',
    studio: 'Visual Studio',
    privacy: 'Privacy & Security',
  },
  voiceAdvisor: 'Voice Advisor',
  languageLabel: 'Bhasha',
  signInGoogle: 'Google se Sign In',
  signingIn: 'Sign in ho raha hai...',
  assistant: {
    heading: 'Always-On Personal Assistant, To-Do & Khata Book',
    subheading: 'Bas bol kar apne To-Do tasks, reminders, aur party Khata balance manage karein.',
    alwaysListeningOn: 'Listening Active Hai',
    alwaysListeningOff: 'Listener Ready Hai',
    listeningHint: 'Apni bhasha mein aaram se bolein — aapka command turant transcribe aur execute hoga.',
    startListening: 'Sunna Shuru Karein',
    stopListening: 'Rokein',
    uploadAudio: 'Voice Note Transcribe',
    transcribing: 'Transcribe ho raha hai...',
    commandPlaceholder: 'Bolein ya type karein (jaise "Sharma Traders ko 15000 udhar diye" ya "Kal 10 baje GST remind karna")...',
    sendCommand: 'Run Karein',
    webSearchToggle: 'Google Search',
    webSearchActive: 'Live Search On',
    dueRemindersTitle: 'Active Kaam Reminders',
    noDueReminders: 'Abhi koi overdue reminder nahi hai. Baaki kaam track ho rahe hain.',
    snooze30m: '30m Baad',
    markDone: 'Done',
    todosTab: 'To-Do & Reminders',
    khataTab: 'Accounts & Khata Book',
    addTodoTitle: 'Naya Task / Reminder',
    addTodoBtn: 'Task Jodein',
    todoPlaceholder: 'Kaam ya reminder likhein...',
    pendingTasks: 'Pending Kaam',
    completedTasks: 'Completed',
    khataSummaryReceivable: 'Total Lena Hai',
    khataSummaryPayable: 'Total Dena Hai',
    khataSummaryNet: 'Net Khata Balance',
    khataSummaryAccounts: 'Cash & Bank Balance',
    youGave: 'Aapne Diye (Udhar)',
    youGot: 'Aapko Mile (Jama)',
    youWillGet: 'Lena Baaki',
    youWillGive: 'Dena Baaki',
    settled: 'Hisab Barabar',
    addParty: 'Naya Khata Jodein',
    addEntry: 'Entry Save Karein',
    partyNamePlaceholder: 'Party ya account ka naam...',
    amountPlaceholder: 'Amount (₹)',
    notePlaceholder: 'Bill no. ya detail...',
    voiceBadge: 'Voice',
    liveTranscriptLabel: 'Live Voice Transcript',
    runTranscriptBtn: 'Command Chalayein',
    clearTranscriptBtn: 'Clear',
    sourcesLabel: 'Google Search Sources',
  },
};

const MR: UiDictionary = {
  ...EN,
  nav: {
    executive: 'कार्यकारी सारांश',
    reports: 'दैनिक अहवाल व बिले',
    assistant: 'पर्सनल असिस्टंट',
    finance: 'अर्थ व खातेवही',
    itr: 'ITR व अनुपालन',
    vault: 'दस्तऐवज तिजोरी',
    mail: 'कार्यकारी मेल',
    research: 'सखोल संशोधन',
    studio: 'व्हिज्युअल स्टुडिओ',
    privacy: 'गोपनीयता व सुरक्षा',
  },
  voiceAdvisor: 'व्हॉइस सल्लागार',
  languageLabel: 'भाषा',
  assistant: {
    ...EN.assistant,
    heading: 'पर्सनल असिस्टंट, टू-डू आणि खातेबुक',
    subheading: 'बोलून कामे जोडा, रिमाइंडर सेट करा आणि पार्टी खात्याचा शिल्लक हिशोब ठेवा.',
    alwaysListeningOn: 'सक्रिय ऐकत आहे',
    alwaysListeningOff: 'ऐकण्यासाठी तयार',
    startListening: 'ऐकणे सुरू करा',
    stopListening: 'थांबवा',
    dueRemindersTitle: 'सक्रिय कामाचे रिमाइंडर्स',
    todosTab: 'टू-डू आणि रिमाइंडर',
    khataTab: 'खाती व खातेबुक',
    khataSummaryReceivable: 'एकूण येणे बाकी',
    khataSummaryPayable: 'एकूण देणे बाकी',
    khataSummaryNet: 'निव्वळ खाते शिल्लक',
    youGave: 'तुम्ही दिले (उधार)',
    youGot: 'तुम्हाला मिळाले',
    youWillGet: 'येणे बाकी',
    youWillGive: 'देणे बाकी',
    settled: 'हिशोब पूर्ण',
  },
};

const GU: UiDictionary = {
  ...EN,
  nav: {
    executive: 'એક્ઝિક્યુટિવ બ્રીફ',
    reports: 'ડેઇલી રિપોર્ટ્સ અને બિલ્સ',
    assistant: 'પર્સનલ આસિસ્ટન્ટ',
    finance: 'નાણાં અને ખાતાવહી',
    itr: 'ITR અને કમ્પ્લાયન્સ',
    vault: 'ડોક્યુમેન્ટ વોલ્ટ',
    mail: 'એક્ઝિક્યુટિવ મેઇલ',
    research: 'ડીપ રિસર્ચ',
    studio: 'વિઝ્યુઅલ સ્ટુડિયો',
    privacy: 'ગોપનીયતા અને સુરક્ષા',
  },
  voiceAdvisor: 'વોઇસ સલાહકાર',
  languageLabel: 'ભાષા',
  assistant: {
    ...EN.assistant,
    heading: 'પર્સનલ આસિસ્ટન્ટ, ટુ-ડુ અને ખાતા બુક',
    subheading: 'બોલીને કામ ઉમેરો, રિમાઇન્ડર સેટ કરો અને પાર્ટી ખાતાનું બેલેન્સ મેનેજ કરો.',
    alwaysListeningOn: 'સતત સાંભળી રહ્યું છે',
    alwaysListeningOff: 'સાંભળવા તૈયાર',
    startListening: 'સાંભળવાનું શરૂ કરો',
    stopListening: 'બંધ કરો',
    dueRemindersTitle: 'સક્રિય કામના રિમાઇન્ડર્સ',
    todosTab: 'ટુ-ડુ અને રિમાઇન્ડર્સ',
    khataTab: 'એકાઉન્ટ્સ અને ખાતા બુક',
    khataSummaryReceivable: 'કુલ લેવાના બાકી',
    khataSummaryPayable: 'કુલ દેવાના બાકી',
    khataSummaryNet: 'ચોખ્ખું ખાતા બેલેન્સ',
    youGave: 'તમે આપ્યા (ઉધાર)',
    youGot: 'તમને મળ્યા (જમા)',
    youWillGet: 'લેવાના બાકી',
    youWillGive: 'દેવાના બાકી',
    settled: 'હિસાબ બરાબર',
  },
};

const TA: UiDictionary = {
  ...EN,
  nav: {
    executive: 'நிர்வாக சுருக்கம்',
    reports: 'தினசரி அறிக்கைகள் & பில்கள்',
    assistant: 'தனிப்பட்ட உதவியாளர்',
    finance: 'நிதி & கணக்கு',
    itr: 'ITR & இணக்கம்',
    vault: 'ஆவணப் பெட்டகம்',
    mail: 'நிர்வாக மின்னஞ்சல்',
    research: 'ஆழமான ஆய்வு',
    studio: 'விஷுவல் ஸ்டுடியோ',
    privacy: 'தனியுரிமை & பாதுகாப்பு',
  },
  voiceAdvisor: 'குரல் ஆலோசகர்',
  languageLabel: 'மொழி',
  assistant: {
    ...EN.assistant,
    heading: 'தனிப்பட்ட உதவியாளர், செய்ய வேண்டியவை & காதா கணக்கு',
    subheading: 'குரல் கட்டளை மூலம் பணிகள், நினைவூட்டல்கள் மற்றும் காதா இருப்புகளை நிர்வகிக்கவும்.',
    alwaysListeningOn: 'எப்போதும் கேட்டுக்கொண்டிருக்கிறது',
    alwaysListeningOff: 'கேட்கத் தயார்',
    startListening: 'கேட்கத் தொடங்கு',
    stopListening: 'நிறுத்து',
    dueRemindersTitle: 'செயலில் உள்ள நினைவூட்டல்கள்',
    todosTab: 'பணிகள் & நினைவூட்டல்கள்',
    khataTab: 'கணக்குகள் & காதா புத்தகம்',
    khataSummaryReceivable: 'வரவேண்டிய தொகை',
    khataSummaryPayable: 'கொடுக்க வேண்டிய தொகை',
    khataSummaryNet: 'நிகர காதா இருப்பு',
    youGave: 'நீங்கள் கொடுத்தது',
    youGot: 'உங்களுக்கு வந்தது',
    youWillGet: 'வரவேண்டியது',
    youWillGive: 'கொடுக்க வேண்டியது',
    settled: 'கணக்கு தீர்ந்தது',
  },
};

const DICTIONARIES: Record<AppLanguage, UiDictionary> = {
  en: EN,
  hi: HI,
  hinglish: HINGLISH,
  mr: MR,
  gu: GU,
  ta: TA,
};

export function getDictionary(lang: AppLanguage): UiDictionary {
  return DICTIONARIES[lang] ?? EN;
}

export function getLanguageOption(lang: AppLanguage): LanguageOption {
  return LANGUAGE_OPTIONS.find((o) => o.code === lang) ?? LANGUAGE_OPTIONS[0];
}
