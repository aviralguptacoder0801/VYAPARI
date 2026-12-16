import type { AppLanguage } from './i18n';

export interface TrialPopupCopy {
  badge: string;
  title: string;
  subtitle: string;
  trialHighlightTitle: string;
  trialHighlightBody: string;
  guideCalloutTitle: string;
  guideCalloutBody: string;
  dontShowAgain: string;
  openGuideBtn: string;
  continueBtn: string;
}

export interface GuideSectionItem {
  id: string;
  title: string;
  summary: string;
  steps: string[];
}

export interface AppGuideCopy {
  title: string;
  subtitle: string;
  buttonLabel: string;
  languageSwitchHint: string;
  closeLabel: string;
  sections: GuideSectionItem[];
}

const TRIAL_POPUP: Record<AppLanguage, TrialPopupCopy> = {
  en: {
    badge: 'Premium Executive Suite · Complimentary Trial',
    title: 'Welcome to VYAPARI Premium',
    subtitle:
      'Your all-in-one Virtual CEO, Chartered Accountant (FCA), Daily Reports Folder, Bills & Khata Book, and Google Workspace command center.',
    trialHighlightTitle: 'Free Trial Access Active for Selected Users',
    trialHighlightBody:
      'VYAPARI is a premium platform built with institutional-grade AI features—including live CEO market benchmarking, proactive CA government rule alerts, automated daily report generation, and always-on voice Khata commands. Selected users currently receive complimentary free trial access.',
    guideCalloutTitle: 'New here? Tap the App Guide (?) icon anytime',
    guideCalloutBody:
      'Look for the Guide (?) icon in the top bar to view step-by-step instructions for every feature in English, हिन्दी, Hinglish, मराठी, ગુજરાતી, or தமிழ்.',
    dontShowAgain: "Don't show this again",
    openGuideBtn: 'Open App Guide',
    continueBtn: 'Start Exploring',
  },
  hi: {
    badge: 'प्रीमियम एग्जीक्यूटिव सूट · निःशुल्क ट्रायल',
    title: 'VYAPARI प्रीमियम में आपका स्वागत है',
    subtitle:
      'आपका ऑल-इन-वन वर्चुअल CEO, चार्टर्ड अकाउंटेंट (CA), डेली रिपोर्ट फ़ोल्डर, बिल व खाता बुक, और Google Workspace केंद्र।',
    trialHighlightTitle: 'चुनिंदा उपयोगकर्ताओं के लिए निःशुल्क ट्रायल उपलब्ध',
    trialHighlightBody:
      'VYAPARI एक प्रीमियम ऐप है जिसमें लाइव CEO मार्केट रेट तुलना, सक्रिय CA सरकारी नियम अलर्ट, ऑटो-जेनरेटेड डेली रिपोर्ट और वॉइस खाता असिस्टेंट जैसी प्रीमियम सुविधाएँ हैं। अभी चुनिंदा उपयोगकर्ताओं को यह ट्रायल के रूप में निःशुल्क उपलब्ध है।',
    guideCalloutTitle: 'गाइड (?) आइकन कभी भी खोलें',
    guideCalloutBody:
      'शीर्ष बार में दिए गए गाइड (?) आइकन पर क्लिक करके आप किसी भी भाषा (हिन्दी, English, Hinglish, मराठी, ગુજરાતી, தமிழ்) में हर फीचर का उपयोग सीख सकते हैं।',
    dontShowAgain: 'इसे दोबारा न दिखाएं',
    openGuideBtn: 'ऐप गाइड खोलें',
    continueBtn: 'आगे बढ़ें',
  },
  hinglish: {
    badge: 'Premium Executive Suite · Free Trial',
    title: 'VYAPARI Premium mein aapka swagat hai',
    subtitle:
      'Aapka all-in-one Virtual CEO, Chartered Accountant (CA), Daily Reports Folder, Bills, Khata Book aur Google Workspace desk.',
    trialHighlightTitle: 'Selected Users ke liye Free Trial Access',
    trialHighlightBody:
      'VYAPARI ek premium app hai jisme live CEO online market rate comparison, proactive CA government rules alerts, automatic daily reports aur voice Khata assistant milta hai. Abhi kuch users ko yeh trial use ke liye bilkul free diya gaya hai.',
    guideCalloutTitle: 'App Guide (?) icon zaroor dekhein',
    guideCalloutBody:
      'Top bar mein Guide (?) icon par click karke aap har feature ko step-by-step apni pasand ki bhasha mein samajh sakte hain.',
    dontShowAgain: 'Ise dobara mat dikhana',
    openGuideBtn: 'App Guide Kholein',
    continueBtn: 'Shuru Karein',
  },
  mr: {
    badge: 'प्रीमियम एक्झिक्युटिव्ह सूट · मोफत चाचणी',
    title: 'VYAPARI प्रीमियममध्ये स्वागत आहे',
    subtitle:
      'तुमचे व्हर्च्युअल CEO, चार्टर्ड अकाउंटंट (CA), दैनिक अहवाल फोल्डर, बिले, खातेबुक आणि Google Workspace एकाच ठिकाणी.',
    trialHighlightTitle: 'निवडक वापरकर्त्यांसाठी मोफत चाचणी सुरू',
    trialHighlightBody:
      'VYAPARI हे प्रीमियम सुविधांसह बनवलेले व्यावसायिक अॅप आहे—यामध्ये ऑनलाइन मार्केट दर तुलना, सरकारी नियमांचे तात्काळ CA अलर्ट आणि स्वयंचलित दैनिक अहवाल उपलब्ध आहेत. काही वापरकर्त्यांसाठी हे सध्या चाचणीसाठी मोफत आहे.',
    guideCalloutTitle: 'वरच्या बारमधील गाईड (?) चिन्ह वापरा',
    guideCalloutBody:
      'अॅपमधील प्रत्येक फीचर कसे वापरावे हे मराठीसह सर्व भाषांमध्ये जाणून घेण्यासाठी कधीही गाईड (?) आयकॉनवर क्लिक करा.',
    dontShowAgain: 'हे पुन्हा दाखवू नका',
    openGuideBtn: 'अॅप गाईड उघडा',
    continueBtn: 'सुरू करा',
  },
  gu: {
    badge: 'પ્રીમિયમ એક્ઝિક્યુટિવ સ્યુટ · ફ્રી ટ્રાયલ',
    title: 'VYAPARI પ્રીમિયમમાં આપનું સ્વાગત છે',
    subtitle:
      'તમારું વર્ચ્યુઅલ CEO, ચાર્ટર્ડ એકાઉન્ટન્ટ (CA), ડેઇલી રિપોર્ટ ફોલ્ડર, બિલ્સ, ખાતા બુક અને Google Workspace એક જ જગ્યાએ.',
    trialHighlightTitle: 'પસંદગીના વપરાશકર્તાઓ માટે ફ્રી ટ્રાયલ ઉપલબ્ધ',
    trialHighlightBody:
      'VYAPARI એક પ્રીમિયમ એપ છે જેમાં ઓનલાઇન માર્કેટ રેટ સરખામણી, સરકારી નિયમોના ત્વરિત CA એલર્ટ અને ઓટોમેટિક ડેઇલી રિપોર્ટ્સ છે. હાલ પસંદગીના વપરાશકર્તાઓ માટે આ ટ્રાયલ તરીકે મફત ઉપલબ્ધ છે.',
    guideCalloutTitle: 'એપ ગાઇડ (?) આઇકન ગમે ત્યારે ખોલો',
    guideCalloutBody:
      'ટોપ બારમાં આપેલા ગાઇડ (?) આઇકન પર ક્લિક કરીને ગુજરાતી સહિત દરેક ભાષામાં એપના તમામ ફીચર્સનો ઉપયોગ સમજો.',
    dontShowAgain: 'આ ફરીથી બતાવશો નહીં',
    openGuideBtn: 'એપ ગાઇડ ખોલો',
    continueBtn: 'શરૂ કરો',
  },
  ta: {
    badge: 'பிரீமியம் வணிகத் தொகுப்பு · இலவச சோதனை',
    title: 'VYAPARI பிரீமியத்திற்கு வரவேற்கிறோம்',
    subtitle:
      'உங்கள் Virtual CEO, Chartered Accountant (CA), தினசரி அறிக்கை கோப்புறை, பில்கள், காதா கணக்கு மற்றும் Google Workspace ஒரே இடத்தில்.',
    trialHighlightTitle: 'தேர்ந்தெடுக்கப்பட்ட பயனர்களுக்கு இலவச சோதனை',
    trialHighlightBody:
      'VYAPARI என்பது சந்தை விலை ஒப்பீடு, அரசு விதி மாற்ற எச்சரிக்கைகள், தானியங்கி தினசரி அறிக்கைகள் மற்றும் குரல் காதா உதவியாளர் கொண்ட பிரீமியம் செயலியாகும். தேர்ந்தெடுக்கப்பட்ட பயனர்களுக்கு தற்போது சோதனைக்காக இலவசமாகக் கிடைக்கிறது.',
    guideCalloutTitle: 'வழிகாட்டி (?) ஐகானை எப்போது வேண்டுமானாலும் பயன்படுத்தவும்',
    guideCalloutBody:
      'மேல் பட்டியில் உள்ள வழிகாட்டி (?) ஐகானை அழுத்தி தமிழ் உட்பட அனைத்து மொழிகளிலும் ஒவ்வொரு வசதியையும் எளிதாக அறிந்து கொள்ளுங்கள்.',
    dontShowAgain: 'இதை மீண்டும் காட்டாதே',
    openGuideBtn: 'வழிகாட்டியைத் திற',
    continueBtn: 'தொடங்கு',
  },
};

const GUIDE_CONTENT: Record<AppLanguage, AppGuideCopy> = {
  en: {
    title: 'VYAPARI — Complete App Guide',
    subtitle: 'Learn how to use every Virtual CEO, Chartered Accountant, Daily Reports, Khata, and Workspace feature.',
    buttonLabel: 'Guide',
    languageSwitchHint: 'Read guide in:',
    closeLabel: 'Close Guide',
    sections: [
      {
        id: 'executive',
        title: '1. Live Virtual CEO & Chartered Accountant Dashboard',
        summary: 'Monitor what your Virtual CEO and CA are checking in real time, simulate cash runway, and ask grounded questions.',
        steps: [
          'Click the top-bar CEO or CA icons (or the Live Operations Deck cards) to see their live tasks and click any row to run an instant briefing.',
          'Open the What-If Simulator to adjust monthly revenue, hiring spend, or one-time CapEx against your ₹45L reserve floor.',
          'Use the CA Live Government Rules Watch to check live Indian GST, ITR, TDS, and MCA regulatory updates before deadlines.',
          'Enter your business domain, field, and pricing in the CEO Market Rate Benchmarker to compare rates against live online markets.',
        ],
      },
      {
        id: 'reports',
        title: '2. Daily Reports Folder, Bills/Receipts & Account Profile',
        summary: 'Submit daily bills, receipts, and invoices, auto-generate daily close reports in one folder, and save your account by email or phone.',
        steps: [
          'Open Daily Reports & Bills from the left sidebar.',
          'Upload a bill, receipt, or invoice image/PDF (or enter it manually) — AI extracts vendor, amount, GST, and invoice number automatically.',
          'Click Auto-Generate Daily Report to compile today’s bills, ledger, and Khata entries into your unified Daily Reports folder, and optionally save to Google Drive.',
          'Open Account & Connected Apps to save your Email or Phone Number, Firm Name, Business Domain, and track connected Google apps.',
        ],
      },
      {
        id: 'assistant',
        title: '3. Always-On Voice Personal Assistant, To-Dos & Khata Book',
        summary: 'Speak in your preferred language to manage To-Do reminders, party Khatas (You Gave / You Got), and Google Tasks.',
        steps: [
          'Go to Personal Assistant and tap Start Listening to give hands-free voice commands (e.g., "Remind me at 5 PM" or "₹15,000 You Gave to Sharma Traders").',
          'Track customer/supplier balances under Accounts & Khata Book, and manage work reminders under To-Do & Reminders.',
          'Switch to the Google Tasks tab to sync your Google Task lists both ways with explicit confirmation before any change.',
        ],
      },
      {
        id: 'itr',
        title: '4. Finance Ledger & ITR / Regulatory Compliance',
        summary: 'Track cashflow, GST Output vs Input Credit, TDS, compare Old vs New vs Corporate (115BAA) tax regimes, and draft ITR filings.',
        steps: [
          'Record revenue and expenses in Finance & Ledger; GST and TDS calculate automatically.',
          'Review upcoming statutory deadlines and generate CA ITR Draft Memorandums inside ITR & Compliance.',
        ],
      },
      {
        id: 'vault',
        title: '5. Internal Document Vault & Google Drive',
        summary: 'Give your Virtual CEO and CA full access to internal contracts, balance sheets, Form 26AS, and Drive files.',
        steps: [
          'Upload PDF, Word, Excel, or PowerPoint files in Document Vault to extract metrics and risk flags automatically.',
          'Open the Google Drive tab to browse Drive folders, import Google Docs/Sheets/PDFs straight into the Vault, or upload/manage Drive files.',
        ],
      },
      {
        id: 'mail',
        title: '6. Executive Mail (Gmail), Deep Research, Visual Studio & Privacy',
        summary: 'Triage business emails, run deep research briefs, design boardroom visuals, and control your data privacy.',
        steps: [
          'Connect Google in Executive Mail to auto-triage urgent CEO/CA emails and draft grounded replies (always requiring confirmation before sending).',
          'Switch languages anytime using the Globe selector in the top bar — every AI advisor, voice assistant, and this Guide adapts immediately.',
          'Visit Privacy & Security to export your workspace JSON or sign out and wipe RAM-only Google tokens immediately.',
        ],
      },
    ],
  },
  hi: {
    title: 'VYAPARI — संपूर्ण ऐप गाइड',
    subtitle: 'वर्चुअल CEO, चार्टर्ड अकाउंटेंट (CA), डेली रिपोर्ट, बिल, खाता बुक और Google Workspace का उपयोग सीखें।',
    buttonLabel: 'गाइड',
    languageSwitchHint: 'भाषा चुनें:',
    closeLabel: 'गाइड बंद करें',
    sections: [
      {
        id: 'executive',
        title: '1. लाइव वर्चुअल CEO और चार्टर्ड अकाउंटेंट (CA) डैशबोर्ड',
        summary: 'CEO और CA की लाइव गतिविधियाँ देखें, कैश रनवे सिम्युलेट करें, सरकारी नियम जांचें और ऑनलाइन मार्केट रेट की तुलना करें।',
        steps: [
          'ऊपर दिए गए CEO या CA आइकन पर क्लिक करके उनकी लाइव जाँच सूची देखें और तुरंत सलाह लें।',
          'CA सरकारी नियम वॉच से भारत के नए GST, ITR, TDS और MCA नियमों के बदलाव पहले ही जानें।',
          'CEO मार्केट रेट तुलना में अपना बिज़नेस डोमेन और उत्पाद/दरें भरें और ऑनलाइन बाजार से लाइव तुलना करें।',
        ],
      },
      {
        id: 'reports',
        title: '2. डेली रिपोर्ट फ़ोल्डर, बिल/रसीद सबमिट और अकाउंट प्रोफ़ाइल',
        summary: 'रोज़ के बिल, रसीद और इनवॉइस अपलोड करें, एक ही फ़ोल्डर में डेली रिपोर्ट बनाएं और ईमेल या फ़ोन से डेटा सेव करें।',
        steps: [
          'साइडबार में "डेली रिपोर्ट और बिल" खोलें और बिल/रसीद की फ़ोटो या PDF अपलोड करें (या मैन्युअल दर्ज करें)।',
          '"ऑटो-जेनरेट डेली रिपोर्ट" पर क्लिक करें — सभी बिल, खाता और लेजर मिलाकर एक डेली रिपोर्ट फ़ोल्डर में सेव हो जाएगी।',
          'अकाउंट टैब में अपना ईमेल या फ़ोन नंबर, फर्म का नाम, बिज़नेस क्षेत्र और जुड़े हुए ऐप्स सुरक्षित रखें।',
        ],
      },
      {
        id: 'assistant',
        title: '3. वॉइस पर्सनल असिस्टेंट, टू-डू रिमाइंडर और खाता बुक',
        summary: 'सिर्फ़ बोलकर काम जोड़ें, रिमाइंडर पाएं, पार्टी खाता (उधार / जमा) संभालें और Google Tasks सिंक करें।',
        steps: [
          'पर्सनल असिस्टेंट में "सुनना शुरू करें" दबाएं और हिन्दी/Hinglish में बोलें (जैसे "शर्मा ट्रेडर्स को 15000 उधार दिए")।',
          'Google Tasks टैब से अपने Google कार्य और रिमाइंडर दोनों तरफ़ सिंक करें।',
        ],
      },
      {
        id: 'itr',
        title: '4. वित्त खाता बही और ITR / टैक्स अनुपालन',
        summary: 'आय-व्यय, GST, TDS और ITR फाइलिंग ड्राफ्ट एक जगह तैयार करें।',
        steps: [
          'वित्त और खाता बही में लेन-देन दर्ज करें और ITR अनुभाग में पुरानी बनाम नई टैक्स व्यवस्था की तुलना करें।',
        ],
      },
      {
        id: 'vault',
        title: '5. डॉक्यूमेंट वॉल्ट और Google Drive',
        summary: 'कंपनी के कॉन्ट्रैक्ट, बैलेंस शीट और Google Drive फ़ाइलों का विश्लेषण करें।',
        steps: [
          'डॉक्यूमेंट वॉल्ट में फ़ाइल अपलोड करें या Google Drive टैब से सीधे फ़ाइलें इम्पोर्ट व अपलोड करें।',
        ],
      },
      {
        id: 'mail',
        title: '6. एग्जीक्यूटिव मेल (Gmail), भाषा चयन और सुरक्षा',
        summary: 'ज़रूरी ईमेल छांटें, भाषा बदलें और अपना डेटा सुरक्षित रखें।',
        steps: [
          'एग्जीक्यूटिव मेल में Gmail जोड़ें — ईमेल भेजने या डिलीट करने से पहले हमेशा आपकी अनुमति ली जाती है।',
          'ऊपर भाषा शिफ़्टर से कभी भी English, हिन्दी, Hinglish, मराठी, ગુજરાતી या தமிழ் चुनें।',
        ],
      },
    ],
  },
  hinglish: {
    title: 'VYAPARI — Poori App Guide',
    subtitle: 'Har feature ko aasani se use karna seekhein — CEO, CA, Daily Reports, Bills, Khata aur Google Workspace.',
    buttonLabel: 'Guide',
    languageSwitchHint: 'Bhasha chunein:',
    closeLabel: 'Band Karein',
    sections: [
      {
        id: 'executive',
        title: '1. Live Virtual CEO & CA Dashboard',
        summary: 'CEO aur CA kya monitor kar rahe hain live dekhein, govt rules check karein aur online market rates compare karein.',
        steps: [
          'Top bar ya dashboard cards mein CEO aur CA ke live tasks dekhein aur kisi bhi task par click karke instant brief paayein.',
          'Active CA Govt Rules Watch par click karke latest GST, ITR, TDS aur MCA changes samay se pehle jaanein.',
          'CEO Market Rate Comparison mein apna business domain, field aur rates daalein aur online market se compare karein.',
        ],
      },
      {
        id: 'reports',
        title: '2. Daily Reports Folder, Bills/Receipts & Account (Email/Phone)',
        summary: 'Roz ke bills, receipts aur invoices submit karein aur ek hi folder mein daily reports autogenerate karein.',
        steps: [
          'Daily Reports & Bills section mein bill ya receipt upload karein (ya form se daalein) — AI vendor, amount aur GST khud nikaal lega.',
          'Auto-Generate Daily Report dabakar aaj ki complete report ek folder mein save karein (aur chahein toh Google Drive mein save karein).',
          'Account tab mein apna Email ya Phone Number, Firm Name aur Business Domain save karein.',
        ],
      },
      {
        id: 'assistant',
        title: '3. Voice Personal Assistant, To-Do & Khata Book',
        summary: 'Bol kar To-Do reminders lagayein, party Khata (Udhar / Jama) update karein aur Google Tasks sync karein.',
        steps: [
          'Personal Assistant mein Start Listening dabakar seedha bolein — tasks aur Khata balance apne aap update ho jayenge.',
          'Google Tasks tab se apne Google Tasks aur app reminders sync karein.',
        ],
      },
      {
        id: 'itr',
        title: '4. Finance Ledger & ITR Compliance',
        summary: 'Cashflow, GST ITC, TDS aur ITR draft computation ek jagah track karein.',
        steps: [
          'Finance & Ledger mein entries daalein aur ITR & Compliance mein tax regime comparison aur CA draft review chalayein.',
        ],
      },
      {
        id: 'vault',
        title: '5. Document Vault & Google Drive',
        summary: 'Internal PDFs, Excel, Word files aur Google Drive documents ka instant AI analysis paayein.',
        steps: [
          'Document Vault mein files upload karein ya Google Drive tab se direct files browse aur import karein.',
        ],
      },
      {
        id: 'mail',
        title: '6. Executive Mail (Gmail) & Privacy Controls',
        summary: 'Important mails triage karein aur poori privacy ke saath data control karein.',
        steps: [
          'Executive Mail mein Gmail connect karein; har send, delete ya Drive upload se pehle aapki explicit confirmation maangi jaati hai.',
          'Top bar ke Language selector se kabhi bhi 6 bhashaon mein switch karein.',
        ],
      },
    ],
  },
  mr: {
    title: 'VYAPARI — संपूर्ण अॅप गाईड',
    subtitle: 'व्हर्च्युअल CEO, CA, दैनिक अहवाल, बिले, खातेबुक आणि Google Workspace चा वापर शिका.',
    buttonLabel: 'गाईड',
    languageSwitchHint: 'भाषा निवडा:',
    closeLabel: 'बंद करा',
    sections: [
      {
        id: 'executive',
        title: '1. लाइव्ह व्हर्च्युअल CEO आणि CA डॅशबोर्ड',
        summary: 'CEO आणि CA च्या लाइव्ह कामांवर लक्ष ठेवा, सरकारी नियमांचे बदल तपासा आणि ऑनलाइन मार्केट दर तुलना करा.',
        steps: [
          'CA सरकारी नियम वॉच वापरून नवीन GST, ITR, TDS बदलांची आगाऊ माहिती मिळवा.',
          'CEO मार्केट दर तुलनेत तुमचा व्यवसाय क्षेत्र आणि दर भरून ऑनलाइन बाजाराशी तुलना करा.',
        ],
      },
      {
        id: 'reports',
        title: '2. दैनिक अहवाल फोल्डर, बिले/पावत्या आणि खाते प्रोफाइल',
        summary: 'दररोजची बिले, पावत्या व इनव्हॉइस सबमिट करा आणि एकाच फोल्डरमध्ये दैनिक अहवाल तयार करा.',
        steps: [
          'दैनिक अहवाल व बिले विभागात बिल अपलोड करा किंवा टाइप करा आणि स्वयंचलित दैनिक अहवाल तयार करा.',
          'खाते टॅबमध्ये तुमचा ईमेल किंवा फोन नंबर, फर्मचे नाव आणि जोडलेले अॅप्स सेव्ह करा.',
        ],
      },
      {
        id: 'assistant',
        title: '3. व्हॉइस पर्सनल असिस्टंट, टू-डू आणि खातेबुक',
        summary: 'बोलून कामे, रिमाइंडर, पार्टी खाते (उधार/जमा) आणि Google Tasks व्यवस्थापित करा.',
        steps: [
          'पर्सनल असिस्टंटमध्ये ऐकणे सुरू करा दाबून मराठीत आदेश द्या आणि खाते शिल्लक अपडेट करा.',
        ],
      },
      {
        id: 'itr',
        title: '4. खातेवही आणि ITR अनुपालन',
        summary: 'GST, TDS आणि ITR फाइलिंग मसुदे अचूक तयार करा.',
        steps: ['अर्थ व खातेवहीमध्ये व्यवहार नोंदवा आणि ITR विभागात कर तुलना पहा.'],
      },
      {
        id: 'vault',
        title: '5. दस्तऐवज तिजोरी आणि Google Drive',
        summary: 'PDF, Excel, Word आणि Google Drive फायली थेट विश्लेषणासाठी वापरा.',
        steps: ['Google Drive टॅबमधून फायली पहा, Vault मध्ये इम्पोर्ट करा किंवा अपलोड करा.'],
      },
      {
        id: 'mail',
        title: '6. कार्यकारी मेल (Gmail) आणि गोपनीयता',
        summary: 'महत्त्वाचे ईमेल निवडा आणि सुरक्षिततेसह सर्व क्रिया नियंत्रित करा.',
        steps: ['प्रत्येक ईमेल पाठवण्यापूर्वी किंवा Drive/Tasks बदलापूर्वी तुमची संमती घेतली जाते.'],
      },
    ],
  },
  gu: {
    title: 'VYAPARI — સંપૂર્ણ એપ ગાઇડ',
    subtitle: 'વર્ચ્યુઅલ CEO, CA, ડેઇલી રિપોર્ટ્સ, બિલ્સ, ખાતા બુક અને Google Workspace નો ઉપયોગ શીખો.',
    buttonLabel: 'ગાઇડ',
    languageSwitchHint: 'ભાષા પસંદ કરો:',
    closeLabel: 'બંધ કરો',
    sections: [
      {
        id: 'executive',
        title: '1. લાઇવ વર્ચ્યુઅલ CEO અને CA ડેશબોર્ડ',
        summary: 'CEO અને CA ની લાઇવ કામગીરી જુઓ, સરકારી નિયમોના ફેરફાર તપાસો અને ઓનલાઇન માર્કેટ રેટ સરખાવો.',
        steps: [
          'CA સરકારી નિયમ વોચ દ્વારા GST, ITR, TDS ના નવા ફેરફારો સમયસર જાણો.',
          'CEO માર્કેટ રેટ તુલનામાં તમારું બિઝનેસ ક્ષેત્ર અને ભાવ દાખલ કરી ઓનલાઇન માર્કેટ સાથે સરખામણી કરો.',
        ],
      },
      {
        id: 'reports',
        title: '2. ડેઇલી રિપોર્ટ ફોલ્ડર, બિલ્સ/રસીદ અને એકાઉન્ટ પ્રોફાઇલ',
        summary: 'દરરોજના બિલ્સ, રસીદ અને ઇન્વોઇસ સબમિટ કરો અને એક જ ફોલ્ડરમાં ડેઇલી રિપોર્ટ બનાવો.',
        steps: [
          'ડેઇલી રિપોર્ટ્સ અને બિલ્સ વિભાગમાં બિલ અપલોડ કરો અને એક ક્લિકમાં દૈનિક રિપોર્ટ જનરેટ કરો.',
          'એકાઉન્ટ ટેબમાં તમારો ઇમેઇલ અથવા ફોન નંબર, ફર્મનું નામ અને કનેક્ટેડ એપ્સ સેવ કરો.',
        ],
      },
      {
        id: 'assistant',
        title: '3. વોઇસ પર્સનલ આસિસ્ટન્ટ, ટુ-ડુ અને ખાતા બુક',
        summary: 'બોલીને કામ, રિમાઇન્ડર, પાર્ટી ખાતા અને Google Tasks મેનેજ કરો.',
        steps: ['પર્સનલ આસિસ્ટન્ટમાં સાંભળવાનું શરૂ કરો દબાવીને ગુજરાતીમાં આદેશ આપો.'],
      },
      {
        id: 'itr',
        title: '4. નાણાં ખાતાવહી અને ITR કમ્પ્લાયન્સ',
        summary: 'GST, TDS અને ITR ફાઇલિંગ ડ્રાફ્ટ તૈયાર કરો.',
        steps: ['નાણાં અને ખાતાવહીમાં વ્યવહારો ઉમેરો અને ITR વિભાગમાં ટેક્સ સરખામણી જુઓ.'],
      },
      {
        id: 'vault',
        title: '5. ડોક્યુમેન્ટ વોલ્ટ અને Google Drive',
        summary: 'PDF, Excel અને Google Drive ફાઇલોનું તાત્કાલિક AI વિશ્લેષણ મેળવો.',
        steps: ['Google Drive ટેબમાંથી ફાઇલો બ્રાઉઝ કરો અને વોલ્ટમાં ઇમ્પોર્ટ કરો.'],
      },
      {
        id: 'mail',
        title: '6. એક્ઝિક્યુટિવ મેઇલ (Gmail) અને ગોપનીયતા',
        summary: 'મહત્વના ઇમેઇલ ટ્રાયેજ કરો અને સુરક્ષિત રીતે ડેટા નિયંત્રિત કરો.',
        steps: ['કોઈપણ મેઇલ મોકલતા કે Drive/Tasks માં ફેરફાર કરતા પહેલા તમારી મંજૂરી ફરજિયાત છે.'],
      },
    ],
  },
  ta: {
    title: 'VYAPARI — முழுமையான செயலி வழிகாட்டி',
    subtitle: 'Virtual CEO, CA, தினசரி அறிக்கைகள், பில்கள், காதா புத்தகம் மற்றும் Google Workspace பயன்பாட்டை அறிக.',
    buttonLabel: 'வழிகாட்டி',
    languageSwitchHint: 'மொழியைத் தேர்ந்தெடு:',
    closeLabel: 'மூடு',
    sections: [
      {
        id: 'executive',
        title: '1. நேரலை Virtual CEO & CA டாஷ்போர்டு',
        summary: 'CEO & CA நேரலை பணிகள், அரசு விதி மாற்றங்கள் மற்றும் ஆன்லைன் சந்தை விலை ஒப்பீட்டைப் பார்க்கவும்.',
        steps: [
          'CA அரசு விதி கண்காணிப்பு மூலம் புதிய GST, ITR, TDS மாற்றங்களை முன்கூட்டியே அறியவும்.',
          'CEO சந்தை விலை ஒப்பீட்டில் உங்கள் தொழில் துறையை உள்ளிட்டு ஆன்லைன் விலைகளுடன் ஒப்பிடவும்.',
        ],
      },
      {
        id: 'reports',
        title: '2. தினசரி அறிக்கை கோப்புறை, பில்கள் & கணக்கு சுயவிவரம்',
        summary: 'தினசரி பில்கள், ரசீதுகள் மற்றும் இன்வாய்ஸ்களை சமர்ப்பித்து ஒரே கோப்புறையில் தினசரி அறிக்கை உருவாக்கவும்.',
        steps: [
          'தினசரி அறிக்கைகள் & பில்கள் பிரிவில் பில்களை பதிவேற்றி தானியங்கி தினசரி அறிக்கையை உருவாக்கவும்.',
          'கணக்கு தாவலில் மின்னஞ்சல் அல்லது தொலைபேசி எண், நிறுவனத்தின் பெயர் மற்றும் இணைக்கப்பட்ட செயலிகளை சேமிக்கவும்.',
        ],
      },
      {
        id: 'assistant',
        title: '3. குரல் உதவியாளர், பணிகள் & காதா புத்தகம்',
        summary: 'தமிழில் பேசி நினைவூட்டல்கள், காதா இருப்புகள் மற்றும் Google Tasks நிர்வகிக்கவும்.',
        steps: ['தனிப்பட்ட உதவியாளரில் கேட்கத் தொடங்கு அழுத்தி குரல் கட்டளைகளை வழங்கவும்.'],
      },
      {
        id: 'itr',
        title: '4. நிதி கணக்கு & ITR இணக்கம்',
        summary: 'GST, TDS மற்றும் ITR தாக்கல் வரைவுகளை தயார் செய்யவும்.',
        steps: ['நிதி கணக்கில் வரவு-செலவுகளைப் பதிவு செய்து ITR பிரிவில் வரி ஒப்பீட்டைப் பார்க்கவும்.'],
      },
      {
        id: 'vault',
        title: '5. ஆவணப் பெட்டகம் & Google Drive',
        summary: 'PDF, Excel மற்றும் Google Drive கோப்புகளை உடனடியாக பகுப்பாய்வு செய்யவும்.',
        steps: ['Google Drive தாவலில் கோப்புகளைப் பார்த்து பெட்டகத்தில் இறக்குமதி செய்யவும்.'],
      },
      {
        id: 'mail',
        title: '6. நிர்வாக மின்னஞ்சல் (Gmail) & தனியுரிமை',
        summary: 'முக்கிய மின்னஞ்சல்களைப் பிரித்து பாதுகாப்பாக நிர்வகிக்கவும்.',
        steps: ['மின்னஞ்சல் அனுப்புதல் அல்லது Drive/Tasks மாற்றங்களுக்கு எப்போதும் உங்கள் உறுதிப்படுத்தல் தேவைப்படும்.'],
      },
    ],
  },
};

export function getTrialPopupContent(lang: AppLanguage): TrialPopupCopy {
  return TRIAL_POPUP[lang] ?? TRIAL_POPUP.en;
}

export function getGuideContent(lang: AppLanguage): AppGuideCopy {
  return GUIDE_CONTENT[lang] ?? GUIDE_CONTENT.en;
}
