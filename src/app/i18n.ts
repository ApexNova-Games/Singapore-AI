import type { LanguageCode } from '../types';

export interface LanguageOption {
  code: Exclude<LanguageCode, 'auto'>;
  nativeName: string;
  englishName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi (Default)' },
  { code: 'en', nativeName: 'English', englishName: 'English' },
  { code: 'zh', nativeName: '中文', englishName: 'Mandarin Chinese' },
  { code: 'ms', nativeName: 'Bahasa Melayu', englishName: 'Malay' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil' },
];

export interface UIStringMap {
  appName: string;
  tagline: string;
  developedBy: string;
  newChat: string;
  searchChats: string;
  recentChats: string;
  noChats: string;
  signInSync: string;
  logIn: string;
  guest: string;
  autoModel: string;
  voice: string;
  studio: string;
  marketplace: string;
  lightTheme: string;
  darkTheme: string;
  fullscreen: string;
  creditsLabel: string;
  settings: string;

  // Sidebar categories
  catAiTools: string;
  catAiToolsSub: string;
  catCreate: string;
  catCreateSub: string;
  catResearch: string;
  catResearchSub: string;
  catProductivity: string;
  catProductivitySub: string;
  catProjects: string;
  catProjectsSub: string;
  catMarketplace: string;
  catMarketplaceSub: string;
  catAccount: string;
  catAccountSub: string;
  catPrivacy: string;
  catPrivacySub: string;

  // Hero & Composer
  welcomeTitle: string;
  welcomeNamed: string;
  welcomeSub: string;
  sovereignBadge: string;
  composerPlaceholder: string;
  buildApp: string;
  attach: string;
  camera: string;
  templates: string;
  controls: string;
  liveVoice: string;
  dictate: string;
  listening: string;
  send: string;
  modeDefault: string;
  modePlan: string;
  modeMax: string;
  modeHyper: string;

  // 7 AI Mode Pills
  tabInstant: string;
  tabThinking: string;
  tabResearch: string;
  tabCoding: string;
  tabStudy: string;
  tabCreative: string;
  tabData: string;

  // 3 Core Workspace Cards
  wsChatTitle: string;
  wsChatSub: string;
  wsStudioTitle: string;
  wsStudioSub: string;
  wsXrTitle: string;
  wsXrSub: string;

  // Quick prompts
  qp1: string;
  qp2: string;
  qp3: string;

  // Explore tabs & Start Instantly
  exploreQuick: string;
  exploreStudios: string;
  exploreDiscover: string;
  startInstantly: string;

  // Footer
  privacyPolicy: string;
  termsOfService: string;
  aboutLabel: string;
  ownerConsole: string;
  footerRights: string;
  footerIndependent: string;

  // Chat view
  historyLabel: string;
  exportMd: string;
  webSearch: string;
  mapsLabel: string;
  chatEmptyTitle: string;
  chatEmptySub: string;
  generating: string;
  copy: string;
  speak: string;
  regenerate: string;
  closeLabel: string;
  attachedLabel: string;

  // Account & Settings
  settingsTitle: string;
  settingsLangTitle: string;
  settingsLangSub: string;
  settingsAppearance: string;
  settingsCurrency: string;
  guestModeActive: string;
  guestSyncNote: string;
  cloudSyncNote: string;
  planLabel: string;
  signInGoogle: string;
  signOut: string;
  supportSubject: string;
  supportMsgPlaceholder: string;
  submitTicket: string;
  supGeneral: string;
  supBug: string;
  supFeature: string;
  supBilling: string;
  supPrivacy: string;
  exportData: string;
  deleteData: string;
  loadingText: string;

  // Tool grid labels
  toolAskTitle: string;
  toolAskSub: string;
  toolSgTitle: string;
  toolSgSub: string;
  toolBuildTitle: string;
  toolBuildSub: string;
  toolXrTitle: string;
  toolXrSub: string;
  toolResearchTitle: string;
  toolResearchSub: string;
  toolImageTitle: string;
  toolImageSub: string;
  toolVideoTitle: string;
  toolVideoSub: string;
  toolGamesTitle: string;
  toolGamesSub: string;
  toolDocsTitle: string;
  toolDocsSub: string;
  toolShopTitle: string;
  toolShopSub: string;
  toolModelsTitle: string;
  toolModelsSub: string;
  toolPricingTitle: string;
  toolPricingSub: string;
  toolAdminTitle: string;
  toolAdminSub: string;
  toolAccountTitle: string;
  toolAccountSub: string;
  toolAboutTitle: string;
  toolAboutSub: string;
}

const HI: UIStringMap = {
  appName: 'सिंगापुर एआई',
  tagline: 'सीमाओं से परे बुद्धिमत्ता।',
  developedBy: 'ApexNova Games द्वारा विकसित',
  newChat: 'नया चैट',
  searchChats: 'चैट खोजें…',
  recentChats: 'हाल के चैट',
  noChats: 'आपके चैट यहाँ दिखेंगे।',
  signInSync: 'साइन इन / खाता सिंक करें',
  logIn: 'लॉग इन',
  guest: 'अतिथि',
  autoModel: 'सिंगापुर एआई ऑटो',
  voice: 'आवाज़',
  studio: 'स्टूडियो',
  marketplace: 'मार्केटप्लेस',
  lightTheme: 'लाइट थीम',
  darkTheme: 'डार्क थीम',
  fullscreen: 'फुलस्क्रीन',
  creditsLabel: 'क्रेडिट',
  settings: 'सेटिंग्स',

  catAiTools: 'एआई टूल्स',
  catAiToolsSub: 'चैट, आवाज़ और सिंगापुर ज्ञान',
  catCreate: 'क्रिएट स्टूडियो',
  catCreateSub: 'छवि, वीडियो, ऐप, गेम और 3D',
  catResearch: 'रिसर्च',
  catResearchSub: 'वेब खोज, निर्णय और विश्लेषण',
  catProductivity: 'दस्तावेज़ और एक्सपोर्ट',
  catProductivitySub: 'PDF, DOCX, XLSX और रिपोर्ट',
  catProjects: 'मार्केटप्लेस और प्लान',
  catProjectsSub: '1,039 उत्पाद, क्रेडिट और मूल्य',
  catMarketplace: 'मॉडल राउटर स्थिति',
  catMarketplaceSub: 'लाइव API और प्रोवाइडर स्थिति',
  catAccount: 'खाता और सेटिंग्स',
  catAccountSub: 'भाषा, थीम, मुद्रा और सहायता',
  catPrivacy: 'गोपनीयता और सुरक्षा',
  catPrivacySub: 'नीतियाँ, डेटा नियंत्रण और बारे में',

  welcomeTitle: 'कुछ शानदार बनाने के लिए तैयार हैं?',
  welcomeNamed: 'कुछ शानदार बनाने के लिए तैयार हैं, {name}?',
  welcomeSub: 'प्रश्नों, विचारों और लक्ष्यों को उपयोगी परिणामों में बदलें।',
  sovereignBadge: 'सॉवरेन मैक्स · मल्टी-इंजन राउटर',
  composerPlaceholder: 'सिंगापुर एआई से कुछ भी पूछें...',
  buildApp: 'ऐप बनाएँ',
  attach: 'फ़ाइल जोड़ें',
  camera: 'कैमरा',
  templates: 'टेम्पलेट्स',
  controls: 'नियंत्रण',
  liveVoice: 'लाइव आवाज़',
  dictate: 'बोलकर लिखें',
  listening: 'सुन रहा है...',
  send: 'भेजें',
  modeDefault: 'डिफ़ॉल्ट',
  modePlan: 'योजना',
  modeMax: 'मैक्स',
  modeHyper: 'हाइपर',

  tabInstant: 'त्वरित',
  tabThinking: 'गहन सोच',
  tabResearch: 'रिसर्च',
  tabCoding: 'कोडिंग',
  tabStudy: 'अध्ययन',
  tabCreative: 'रचनात्मक',
  tabData: 'डेटा',

  wsChatTitle: 'एआई चैट',
  wsChatSub: 'पूछें, रिसर्च करें और हल करें',
  wsStudioTitle: 'स्टूडियो आईडीई',
  wsStudioSub: 'ऐप्स, साइट्स और लाइव प्रीव्यू',
  wsXrTitle: '3D मरीना बे XR',
  wsXrSub: 'इंटरैक्टिव 3D स्काईलाइन',

  qp1: '4-दिन की सिंगापुर MRT यात्रा योजना बनाएँ',
  qp2: 'सिंगापुर के बारे में पूरी जानकारी दें',
  qp3: 'सिंगापुर में स्टार्टअप शुरू करने के नियम बताएँ',

  exploreQuick: 'तुरंत शुरू करें',
  exploreStudios: 'स्टूडियो और आवाज़',
  exploreDiscover: 'सिंगापुर और मार्केट',
  startInstantly: 'तुरंत शुरू करें',

  privacyPolicy: 'गोपनीयता नीति',
  termsOfService: 'नियम व शर्तें',
  aboutLabel: 'हमारे बारे में',
  ownerConsole: 'ओनर कंसोल',
  footerRights: '© 2026 ApexNova Games · सर्वाधिकार सुरक्षित',
  footerIndependent: 'स्वतंत्र व्यावसायिक एआई प्लेटफ़ॉर्म — सिंगापुर सरकार से संबद्ध नहीं।',

  historyLabel: 'इतिहास',
  exportMd: 'MD',
  webSearch: 'वेब खोज',
  mapsLabel: 'मैप्स',
  chatEmptyTitle: 'सिंगापुर एआई आपकी कैसे मदद कर सकता है?',
  chatEmptySub: 'अतिथि मोड सक्रिय है — बिना लॉग इन किए तुरंत हिन्दी या किसी भी भाषा में पूछें।',
  generating: 'उत्तर तैयार हो रहा है...',
  copy: 'कॉपी',
  speak: 'सुनें',
  regenerate: 'दोबारा',
  closeLabel: 'बंद करें',
  attachedLabel: 'संलग्न',

  settingsTitle: 'खाता और भाषा सेटिंग्स',
  settingsLangTitle: 'भाषा चुनें (Language)',
  settingsLangSub: 'डिफ़ॉल्ट भाषा हिन्दी है। यहाँ से पूरा इंटरफ़ेस और एआई उत्तर की भाषा तुरंत बदलें।',
  settingsAppearance: 'थीम और दिखावट',
  settingsCurrency: 'मुद्रा (Currency)',
  guestModeActive: 'अतिथि मोड सक्रिय',
  guestSyncNote: 'क्लाउड सिंक वैकल्पिक है — बिना लॉग इन किए भी सभी एआई चैट तुरंत काम करते हैं।',
  cloudSyncNote: 'Firebase Auth द्वारा लॉग इन · क्लाउड Firestore सिंक सक्रिय।',
  planLabel: 'प्लान',
  signInGoogle: 'Google से साइन इन करें',
  signOut: 'साइन आउट',
  supportSubject: 'विषय लिखें',
  supportMsgPlaceholder: 'अपना प्रश्न या सुझाव विस्तार से लिखें (कम से कम 10 अक्षर)...',
  submitTicket: 'टिकट भेजें',
  supGeneral: 'सामान्य सहायता',
  supBug: 'बग रिपोर्ट',
  supFeature: 'नए फ़ीचर का सुझाव',
  supBilling: 'बिलिंग सहायता',
  supPrivacy: 'गोपनीयता / डेटा अनुरोध',
  exportData: 'सभी डेटा एक्सपोर्ट करें (JSON)',
  deleteData: 'मेरा सारा डेटा हटाएँ',
  loadingText: 'सिंगापुर एआई शुरू हो रहा है...',

  toolAskTitle: 'कुछ भी पूछें',
  toolAskSub: 'हर सवाल या काम के लिए तेज़, स्पष्ट उत्तर।',
  toolSgTitle: 'सिंगापुर इंटेलिजेंस',
  toolSgSub: '10 आधिकारिक-स्रोत ज्ञान क्षेत्र और मैप्स।',
  toolBuildTitle: 'ऐप / वेबसाइट बनाएँ',
  toolBuildSub: 'डिज़ाइन, कोड, सैंडबॉक्स प्रीव्यू और ZIP।',
  toolXrTitle: '3D वेब स्टूडियो',
  toolXrSub: 'मरीना बे सैंड्स 3D और WebXR अनुभव।',
  toolResearchTitle: 'डीप रिसर्च',
  toolResearchSub: 'स्रोत लिंक और तुलनात्मक रिपोर्ट।',
  toolImageTitle: 'इमेज और SVG स्टूडियो',
  toolImageSub: 'इमेज जनरेशन और लेयर्ड SVG संपादन।',
  toolVideoTitle: 'वीडियो, म्यूज़िक और लाइव',
  toolVideoSub: 'क्लिप्स, संगीत और लाइव वॉइस अनुवाद।',
  toolGamesTitle: 'खेलने योग्य गेम बनाएँ',
  toolGamesSub: '3 तैयार HTML5 गेम्स या नया गेम बनाएँ।',
  toolDocsTitle: 'दस्तावेज़ और रिपोर्ट',
  toolDocsSub: 'PDF, DOCX, XLSX, CSV एक्सपोर्ट।',
  toolShopTitle: 'मार्केटप्लेस (1,039)',
  toolShopSub: 'सदस्यता, क्रेडिट और डिजिटल पैक।',
  toolModelsTitle: 'मॉडल राउटर स्थिति',
  toolModelsSub: 'लाइव Gemini, OpenRouter और OpenAI।',
  toolPricingTitle: 'प्लान और मूल्य',
  toolPricingSub: 'स्पष्ट क्रेडिट और पारदर्शी बिलिंग।',
  toolAdminTitle: 'ओनर कंसोल',
  toolAdminSub: 'सुरक्षित संस्थापक डैशबोर्ड।',
  toolAccountTitle: 'खाता और सहायता',
  toolAccountSub: 'भाषा, थीम और सपोर्ट टिकट।',
  toolAboutTitle: 'परिचय और प्रकाशन',
  toolAboutSub: 'ApexNova Games और कानूनी जानकारी।',
};

const EN: UIStringMap = {
  appName: 'Singapore AI',
  tagline: 'Intelligence Beyond Boundaries.',
  developedBy: 'Developed by ApexNova Games',
  newChat: 'New Chat',
  searchChats: 'Search conversations…',
  recentChats: 'Recent Chats',
  noChats: 'Your conversations appear here.',
  signInSync: 'Sign In / Sync Account',
  logIn: 'Log In',
  guest: 'Guest',
  autoModel: 'Singapore AI Auto',
  voice: 'Voice',
  studio: 'Studio',
  marketplace: 'Marketplace',
  lightTheme: 'Light Theme',
  darkTheme: 'Dark Theme',
  fullscreen: 'Fullscreen',
  creditsLabel: 'Credits',
  settings: 'Settings',

  catAiTools: 'AI Tools',
  catAiToolsSub: 'Chat, voice & Singapore intelligence',
  catCreate: 'Create Studio',
  catCreateSub: 'Images, video, code IDE & 3D',
  catResearch: 'Research',
  catResearchSub: 'Web search, decisions & synthesis',
  catProductivity: 'Documents & Exports',
  catProductivitySub: 'PDF, DOCX, XLSX & reports',
  catProjects: 'Marketplace & Plans',
  catProjectsSub: '1,039 SKUs, credits & pricing',
  catMarketplace: 'Model Router Status',
  catMarketplaceSub: 'Live API & provider health',
  catAccount: 'Account & Settings',
  catAccountSub: 'Language, theme, currency & support',
  catPrivacy: 'Privacy & Safety',
  catPrivacySub: 'Policies, deletion & about',

  welcomeTitle: 'Ready to create something great?',
  welcomeNamed: 'Ready to create something great, {name}?',
  welcomeSub: 'Turn questions, ideas and goals into useful results.',
  sovereignBadge: 'Sovereign Max · Multi-Engine Router',
  composerPlaceholder: 'Ask Singapore AI anything...',
  buildApp: 'Build App',
  attach: 'Attach',
  camera: 'Camera',
  templates: 'Templates',
  controls: 'Options',
  liveVoice: 'Live Voice',
  dictate: 'Dictate',
  listening: 'Listening...',
  send: 'Send',
  modeDefault: 'Default',
  modePlan: 'Plan',
  modeMax: 'Max',
  modeHyper: 'Hyper',

  tabInstant: 'Instant',
  tabThinking: 'Thinking',
  tabResearch: 'Research',
  tabCoding: 'Coding',
  tabStudy: 'Study',
  tabCreative: 'Creative',
  tabData: 'Data',

  wsChatTitle: 'AI Chat',
  wsChatSub: 'Ask, research & solve',
  wsStudioTitle: 'Studio IDE',
  wsStudioSub: 'Apps, sites & live previews',
  wsXrTitle: '3D Marina Bay XR',
  wsXrSub: 'Interactive 3D skyline',

  qp1: 'Plan a 4-day Singapore MRT itinerary',
  qp2: 'Tell me all about Singapore',
  qp3: 'Explain launching a startup in Singapore',

  exploreQuick: 'Quick Start',
  exploreStudios: 'Studios & Voice',
  exploreDiscover: 'Singapore & Shop',
  startInstantly: 'Start Instantly',

  privacyPolicy: 'Privacy Policy',
  termsOfService: 'Terms of Service',
  aboutLabel: 'About',
  ownerConsole: 'Owner Console',
  footerRights: '© 2026 ApexNova Games · All rights reserved',
  footerIndependent: 'Independent commercial AI platform — not affiliated with the Government of Singapore.',

  historyLabel: 'History',
  exportMd: 'MD',
  webSearch: 'Web',
  mapsLabel: 'Maps',
  chatEmptyTitle: 'How can Singapore AI help you?',
  chatEmptySub: 'Guest Mode is active — ask directly with automatic multi-provider failover.',
  generating: 'Generating response...',
  copy: 'Copy',
  speak: 'Speak',
  regenerate: 'Retry',
  closeLabel: 'Close',
  attachedLabel: 'Attached',

  settingsTitle: 'Account & Language Settings',
  settingsLangTitle: 'Language (भाषा)',
  settingsLangSub: 'Default is Hindi (हिन्दी). Switch the entire interface and AI reply language instantly.',
  settingsAppearance: 'Theme & Appearance',
  settingsCurrency: 'Currency',
  guestModeActive: 'Guest Mode Active',
  guestSyncNote: 'Cloud sync is optional — Guest Mode works seamlessly with zero login.',
  cloudSyncNote: 'Signed in via Firebase Auth · Cloud Firestore sync active.',
  planLabel: 'Plan',
  signInGoogle: 'Sign In with Google',
  signOut: 'Sign Out',
  supportSubject: 'Subject',
  supportMsgPlaceholder: 'Describe your request (min 10 characters)...',
  submitTicket: 'Submit Ticket',
  supGeneral: 'General Support',
  supBug: 'Bug Report',
  supFeature: 'Feature Request',
  supBilling: 'Billing Help',
  supPrivacy: 'PDPA / Privacy Request',
  exportData: 'Export All Data (JSON)',
  deleteData: 'Delete All My Data',
  loadingText: 'Starting Singapore AI core...',

  toolAskTitle: 'Ask Anything',
  toolAskSub: 'Fast, clear answers for any question or task.',
  toolSgTitle: 'Singapore Intelligence',
  toolSgSub: '10 official-source knowledge domains & maps.',
  toolBuildTitle: 'Build App / Site',
  toolBuildSub: 'Design, code, sandbox preview & ZIP.',
  toolXrTitle: '3D Web Studio',
  toolXrSub: 'Interactive Marina Bay Sands & WebXR.',
  toolResearchTitle: 'Deep Research',
  toolResearchSub: 'Structured reports with verified citations.',
  toolImageTitle: 'Image & SVG Studio',
  toolImageSub: 'Image generation & editable layered SVG.',
  toolVideoTitle: 'Video, Music & Live',
  toolVideoSub: 'Clips, music & live voice translation.',
  toolGamesTitle: 'Build Playable Game',
  toolGamesSub: 'Play 3 HTML5 games or generate new ones.',
  toolDocsTitle: 'Documents & Reports',
  toolDocsSub: 'Real PDF, DOCX, XLSX, CSV exports.',
  toolShopTitle: 'Marketplace (1,039)',
  toolShopSub: 'Subscriptions, credits & digital packs.',
  toolModelsTitle: 'Model Router Status',
  toolModelsSub: 'Live Gemini, OpenRouter & OpenAI status.',
  toolPricingTitle: 'Plans & Pricing',
  toolPricingSub: 'Transparent credits & clear billing.',
  toolAdminTitle: 'Owner Console',
  toolAdminSub: 'Protected founder dashboard.',
  toolAccountTitle: 'Account & Support',
  toolAccountSub: 'Language, theme & support tickets.',
  toolAboutTitle: 'About & Publishing',
  toolAboutSub: 'ApexNova Games & legal docs.',
};

const ZH: UIStringMap = {
  ...EN,
  appName: '新加坡 AI',
  tagline: '智慧超越界限。',
  developedBy: '由 ApexNova Games 开发',
  newChat: '新建对话',
  searchChats: '搜索对话…',
  recentChats: '最近对话',
  noChats: '您的对话将显示在这里。',
  signInSync: '登录 / 同步账户',
  logIn: '登录',
  guest: '访客',
  autoModel: '新加坡 AI 自动',
  voice: '语音',
  studio: '工作室',
  marketplace: '商店',
  lightTheme: '浅色主题',
  darkTheme: '深色主题',
  settings: '设置',
  welcomeTitle: '准备好创造精彩内容了吗？',
  welcomeNamed: '准备好创造精彩内容了吗，{name}？',
  welcomeSub: '将问题、创意和目标转化为实用成果。',
  composerPlaceholder: '向新加坡 AI 提问任何问题...',
  buildApp: '构建应用',
  attach: '附件',
  send: '发送',
  tabInstant: '即时',
  tabThinking: '深度思考',
  tabResearch: '研究',
  tabCoding: '编程',
  tabStudy: '学习',
  tabCreative: '创意',
  tabData: '数据',
  settingsTitle: '账户与语言设置',
  settingsLangTitle: '选择语言 (Language)',
  settingsLangSub: '默认为印地语 (हिन्दी)，可随时在此切换界面与回复语言。',
  privacyPolicy: '隐私政策',
  termsOfService: '服务条款',
  loadingText: '正在启动新加坡 AI...',
};

const MS: UIStringMap = {
  ...EN,
  appName: 'Singapore AI',
  tagline: 'Kecerdasan Melangkaui Batasan.',
  developedBy: 'Dibangunkan oleh ApexNova Games',
  newChat: 'Sembang Baru',
  searchChats: 'Cari perbualan…',
  recentChats: 'Sembang Terkini',
  noChats: 'Perbualan anda akan dipaparkan di sini.',
  signInSync: 'Log Masuk / Segerak Akaun',
  logIn: 'Log Masuk',
  guest: 'Tetamu',
  autoModel: 'Singapore AI Auto',
  voice: 'Suara',
  studio: 'Studio',
  marketplace: 'Pasaran',
  lightTheme: 'Tema Cerah',
  darkTheme: 'Tema Gelap',
  settings: 'Tetapan',
  welcomeTitle: 'Bersedia mencipta sesuatu yang hebat?',
  welcomeNamed: 'Bersedia mencipta sesuatu yang hebat, {name}?',
  welcomeSub: 'Tukarkan soalan, idea dan matlamat kepada hasil yang berguna.',
  composerPlaceholder: 'Tanya Singapore AI apa sahaja...',
  buildApp: 'Bina Aplikasi',
  attach: 'Lampirkan',
  send: 'Hantar',
  settingsTitle: 'Tetapan Akaun & Bahasa',
  settingsLangTitle: 'Pilih Bahasa (Language)',
  settingsLangSub: 'Bahasa lalai ialah Hindi (हिन्दी). Tukar bahasa antara muka dan AI di sini.',
  privacyPolicy: 'Dasar Privasi',
  termsOfService: 'Syarat Perkhidmatan',
  loadingText: 'Memulakan Singapore AI...',
};

const TA: UIStringMap = {
  ...EN,
  appName: 'சிங்கப்பூர் AI',
  tagline: 'எல்லைகளைக் கடந்த நுண்ணறிவு.',
  developedBy: 'ApexNova Games உருவாக்கியது',
  newChat: 'புதிய உரையாடல்',
  searchChats: 'உரையாடல்களைத் தேடு…',
  recentChats: 'சமீபத்திய உரையாடல்கள்',
  noChats: 'உங்கள் உரையாடல்கள் இங்கே தோன்றும்.',
  signInSync: 'உள்நுழை / கணக்கை ஒத்திசை',
  logIn: 'உள்நுழை',
  guest: 'விருந்தினர்',
  autoModel: 'சிங்கப்பூர் AI தானியங்கி',
  voice: 'குரல்',
  studio: 'ஸ்டுடியோ',
  marketplace: 'சந்தை',
  lightTheme: 'ஒளி தீம்',
  darkTheme: 'இருள் தீம்',
  settings: 'அமைப்புகள்',
  welcomeTitle: 'அற்புதமானதை உருவாக்கத் தயாரா?',
  welcomeNamed: 'அற்புதமானதை உருவாக்கத் தயாரா, {name}?',
  welcomeSub: 'கேள்விகள், யோசனைகள் மற்றும் இலக்குகளை பயனுள்ள முடிவுகளாக மாற்றவும்.',
  composerPlaceholder: 'சிங்கப்பூர் AI-இடம் எதையும் கேளுங்கள்...',
  buildApp: 'செயலி உருவாக்கு',
  attach: 'இணை',
  send: 'அனுப்பு',
  settingsTitle: 'கணக்கு & மொழி அமைப்புகள்',
  settingsLangTitle: 'மொழியைத் தேர்ந்தெடுக்கவும்',
  settingsLangSub: 'இயல்புநிலை மொழி இந்தி (हिन्दी). இங்கே மொழியை உடனே மாற்றலாம்.',
  privacyPolicy: 'தனியுரிமைக் கொள்கை',
  termsOfService: 'விதிமுறைகள்',
  loadingText: 'சிங்கப்பூர் AI தொடங்குகிறது...',
};

const DICTIONARIES: Record<Exclude<LanguageCode, 'auto'>, UIStringMap> = {
  hi: HI,
  en: EN,
  zh: ZH,
  ms: MS,
  ta: TA,
};

export function t(lang: LanguageCode): UIStringMap {
  if (lang === 'en' || lang === 'zh' || lang === 'ms' || lang === 'ta' || lang === 'hi') {
    return DICTIONARIES[lang];
  }
  return DICTIONARIES.hi;
}
