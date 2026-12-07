import type { Lang, PaletteId } from '../types/kagoj';

export interface ThemeTokens {
  canvas: string;
  dotColor: string;
  card: string;
  cardAlt: string;
  ink: string;
  inkBorder: string;
  text: string;
  muted: string;
  lime: string;
  violet: string;
  pink: string;
  sky: string;
  orange: string;
  sun: string;
  dockBg: string;
  dockShadow: string;
  shadowColor: string;
}

export const PALETTES: Record<PaletteId, { light: ThemeTokens; dark: ThemeTokens }> = {
  kagojLime: {
    light: {
      canvas: '#F3EFE4',
      dotColor: 'rgba(17, 17, 17, 0.11)',
      card: '#FFFFFF',
      cardAlt: '#FAF7EE',
      ink: '#111111',
      inkBorder: '#111111',
      text: '#111111',
      muted: '#4A4945',
      lime: '#C6FF3D',
      violet: '#B8A4FF',
      pink: '#FF5FA2',
      sky: '#5CC8FF',
      orange: '#FF9A4D',
      sun: '#FFD23F',
      dockBg: '#111111',
      dockShadow: '#C6FF3D',
      shadowColor: '#111111',
    },
    dark: {
      canvas: '#0E0E13',
      dotColor: 'rgba(255, 255, 255, 0.08)',
      card: '#191923',
      cardAlt: '#222230',
      ink: '#111111',
      inkBorder: '#35354A',
      text: '#F5F2EA',
      muted: '#A6A4B4',
      lime: '#C6FF3D',
      violet: '#B8A4FF',
      pink: '#FF5FA2',
      sky: '#5CC8FF',
      orange: '#FF9A4D',
      sun: '#FFD23F',
      dockBg: '#181822',
      dockShadow: '#C6FF3D',
      shadowColor: '#000000',
    },
  },
  dhakaMint: {
    light: {
      canvas: '#EEF5F2',
      dotColor: 'rgba(15, 25, 22, 0.1)',
      card: '#FFFFFF',
      cardAlt: '#F7FBF9',
      ink: '#0F1A17',
      inkBorder: '#0F1A17',
      text: '#0F1A17',
      muted: '#41554F',
      lime: '#3BF5B0',
      violet: '#7D96FF',
      pink: '#FF6B8B',
      sky: '#4AD4FF',
      orange: '#FFA352',
      sun: '#FFE055',
      dockBg: '#0F1A17',
      dockShadow: '#3BF5B0',
      shadowColor: '#0F1A17',
    },
    dark: {
      canvas: '#091210',
      dotColor: 'rgba(255, 255, 255, 0.08)',
      card: '#12211D',
      cardAlt: '#192C27',
      ink: '#0F1A17',
      inkBorder: '#29453E',
      text: '#EDF7F4',
      muted: '#94B0A8',
      lime: '#3BF5B0',
      violet: '#7D96FF',
      pink: '#FF6B8B',
      sky: '#4AD4FF',
      orange: '#FFA352',
      sun: '#FFE055',
      dockBg: '#132420',
      dockShadow: '#3BF5B0',
      shadowColor: '#000000',
    },
  },
};

export function formatBytes(bytes: number, lang: Lang = 'en'): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return lang === 'bn' ? '০ KB' : '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function formatPages(count: number, lang: Lang = 'en'): string {
  if (lang === 'bn') return `${count} পৃষ্ঠা`;
  return count === 1 ? '1 page' : `${count} pages`;
}

export function formatRelativeTime(ts: number, lang: Lang = 'en', now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000));
  if (diffSec < 60) return lang === 'bn' ? 'এইমাত্র' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return lang === 'bn' ? `${diffMin} মিনিট আগে` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return lang === 'bn' ? `${diffHr} ঘণ্টা আগে` : `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return lang === 'bn' ? `${diffDays} দিন আগে` : `${diffDays}d ago`;
}

export const COPY = {
  en: {
    brand: 'kagoj',
    langButton: 'বাং / EN',
    heroTitleBefore: 'What are we',
    heroTitleHighlight: 'scanning',
    heroTitleAfter: 'today?',
    heroSub: 'Everything stays on your phone, nothing ever leaves it.',
    noAdsTag: 'NO ADS · NO CAP',
    scanNow: 'Scan now',
    scanSub: 'Auto-crop · Notes mode',
    openCamera: 'Open camera',
    toolsHeading: 'Tools',
    allToolsLink: 'All tools →',
    recentDocsHeading: 'Recent docs',
    viewAllFiles: 'See all files →',
    navHome: 'Home',
    navFiles: 'Files',
    navScan: 'Scan',
    navTools: 'Tools',
    navProfile: 'Profile',
    toolMergeTitle: 'Merge',
    toolMergeSub: 'Combine PDFs',
    toolSplitTitle: 'Split',
    toolSplitSub: 'Range or single',
    toolCompressTitle: 'Compress',
    toolCompressSub: 'Smaller PDF size',
    toolLockTitle: 'Lock',
    toolLockSub: 'Set password',
    toolImportTitle: 'Import',
    toolImportSub: 'From gallery',
    toolReorderTitle: 'Reorder & Delete',
    toolReorderSub: 'Fix page order',
    onboarding: [
      {
        badge: '01 · FREE FOREVER',
        title: 'No ads. No login. No cap.',
        body: 'Built for students in Bangladesh. Zero subscriptions, zero watermarks, zero distractions before deadlines.',
      },
      {
        badge: '02 · 100% OFFLINE',
        title: 'Everything stays on your phone.',
        body: 'Scans, PDFs, compression, and passwords happen completely on-device. Not a single byte is uploaded.',
      },
      {
        badge: '03 · NOTES MODE',
        title: 'Crisp notes. Tiny PDFs.',
        body: 'Turn messy whiteboard and khata photos into sharp A4 PDFs small enough for slow campus Wi-Fi.',
      },
    ],
    skip: 'Skip',
    next: 'Next',
    getStarted: 'Start scanning',
    filesTitle: 'Your Files',
    searchPlaceholder: 'Search PDFs by name...',
    sortNewest: 'Newest',
    sortLargest: 'Largest',
    sortName: 'A–Z',
    emptyFiles: 'Nothing here yet. Scan your first note or import a photo!',
    undo: 'Undo',
    deletedMsg: 'Removed from library.',
    toastReady: 'Done! Your PDF is ready.',
    settingsTitle: 'Settings & UI Kit',
    themeLabel: 'Appearance',
    paperLight: 'Paper Light',
    inkDark: 'Ink Dark',
    paletteLabel: 'Accent Palette',
    paletteLime: 'Kagoj Lime & Pink',
    paletteMint: 'Dhaka Neon Mint',
    languageLabel: 'Language',
    qualityLabel: 'Default Scan Quality',
    qualityLow: 'Low (Tiny)',
    qualityMedium: 'Medium (Balanced)',
    qualityHigh: 'High (Sharp)',
    liteModeLabel: 'Lite Mode (2–4 GB RAM)',
    liteModeDesc: 'Reduces shadows & motion for smoother scrolling on budget phones.',
    scale13Label: '1.3x Font Scale',
    scale13Desc: 'Preview extra-large accessibility typography across all views.',
    openUiKit: 'Open Design UI Kit',
    replayOnboarding: 'Replay Onboarding',
    privacyTitle: 'Privacy Policy',
    privacyBody:
      'Kagoj runs 100% on-device. It has no servers, no analytics, no ad SDKs, and no account login. Camera and photo imports are used strictly to create and edit your PDFs locally.',
    licensesTitle: 'Open Source & Licenses',
    supportTitle: 'Support Kagoj (Optional)',
  },
  bn: {
    brand: 'kagoj',
    langButton: 'EN / বাং',
    heroTitleBefore: 'আজ কী',
    heroTitleHighlight: 'স্ক্যান',
    heroTitleAfter: 'করবে?',
    heroSub: 'সব ফোনেই থাকবে, কোথাও যাবে না। একদম ফ্রি ও অফলাইন।',
    noAdsTag: 'NO ADS · NO CAP',
    scanNow: 'এখনই স্ক্যান করো',
    scanSub: 'অটো ক্রপ · নোটস মোড',
    openCamera: 'ক্যামেরা খোলো',
    toolsHeading: 'টুলস',
    allToolsLink: 'সব টুল →',
    recentDocsHeading: 'সাম্প্রতিক ফাইল',
    viewAllFiles: 'সব ফাইল দেখো →',
    navHome: 'হোম',
    navFiles: 'ফাইল',
    navScan: 'স্ক্যান',
    navTools: 'টুলস',
    navProfile: 'সেটিংস',
    toolMergeTitle: 'Merge',
    toolMergeSub: 'জোড়া লাগাও',
    toolSplitTitle: 'Split',
    toolSplitSub: 'ভাগ করো',
    toolCompressTitle: 'Compress',
    toolCompressSub: 'ফাইল ছোট করো',
    toolLockTitle: 'Lock',
    toolLockSub: 'পাসওয়ার্ড দাও',
    toolImportTitle: 'Import',
    toolImportSub: 'গ্যালারি থেকে',
    toolReorderTitle: 'Reorder & Delete',
    toolReorderSub: 'পেজ সাজাও বা মুছো',
    onboarding: [
      {
        badge: '০১ · একদম ফ্রি',
        title: 'বিজ্ঞাপন নেই, লগইন নেই।',
        body: 'বাংলাদেশের স্টুডেন্টদের জন্য বানানো। কোনো সাবস্ক্রিপশন বা ওয়াটারমার্ক নেই—ডেডলাইনের আগে ঝটপট কাজ সারো।',
      },
      {
        badge: '০২ · ১০০% অফলাইন',
        title: 'সবকিছু তোমার ফোনেই থাকবে।',
        body: 'স্ক্যান, মার্জ, কমপ্রেস আর পাসওয়ার্ড—সব কাজ ডিভাইসেই হয়। কোনো ফাইল কখনো সার্ভারে যায় না।',
      },
      {
        badge: '০৩ · নোটস মোড',
        title: 'ঝকঝকে নোট, ছোট সাইজ PDF।',
        body: 'খাতা বা হোয়াইটবোর্ডের ছবি থেকে পরিষ্কার A4 PDF বানাও—স্লো Wi-Fi বা মোবাইল ডেটাতেও দ্রুত পাঠানো যাবে।',
      },
    ],
    skip: 'স্কিপ করো',
    next: 'পরেরটি',
    getStarted: 'স্ক্যান শুরু করো',
    filesTitle: 'তোমার ফাইলগুলো',
    searchPlaceholder: 'নাম দিয়ে PDF খোঁজো...',
    sortNewest: 'নতুন',
    sortLargest: 'বড় ফাইল',
    sortName: 'নাম (A–Z)',
    emptyFiles: 'এখনো কিছু নেই। প্রথম ডকুমেন্টটা স্ক্যান করো!',
    undo: 'আবার আনো',
    deletedMsg: 'লাইব্রেরি থেকে সরানো হয়েছে।',
    toastReady: 'হয়ে গেছে! তোমার PDF রেডি।',
    settingsTitle: 'সেটিংস ও UI কিট',
    themeLabel: 'থিম মোড',
    paperLight: 'পেপার লাইট',
    inkDark: 'ইঙ্ক ডার্ক',
    paletteLabel: 'রঙের প্যালেট',
    paletteLime: 'কাগজ লাইম ও পিঙ্ক',
    paletteMint: 'ঢাকা নিয়ন মিন্ট',
    languageLabel: 'ভাষা',
    qualityLabel: 'ডিফল্ট স্ক্যান কোয়ালিটি',
    qualityLow: 'লো (ছোট সাইজ)',
    qualityMedium: 'মিডিয়াম (ব্যালেন্সড)',
    qualityHigh: 'হাই (শার্প)',
    liteModeLabel: 'লাইট মোড (২–৪ GB RAM)',
    liteModeDesc: 'কম র‍্যামের ফোনে স্মুথ পারফরম্যান্সের জন্য শ্যাডো ও অ্যানিমেশন কমাবে।',
    scale13Label: '১.৩x ফন্ট স্কেল',
    scale13Desc: 'বড় ফন্টে পুরো অ্যাপের টেক্সট প্রিভিউ করো।',
    openUiKit: 'ডিজাইন UI কিট দেখো',
    replayOnboarding: 'অনবোর্ডিং আবার দেখো',
    privacyTitle: 'প্রাইভেসি পলিসি',
    privacyBody:
      'কাগজ ১০০% অফলাইন। কোনো সার্ভার, ট্র্যাকার, বিজ্ঞাপন বা লগইন নেই। শুধু তোমার ডকুমেন্ট স্ক্যান ও এডিট করার জন্যই ক্যামেরা ও গ্যালারি ব্যবহার হয়।',
    licensesTitle: 'ওপেন সোর্স লাইসেন্স',
    supportTitle: 'ডেভেলপারকে সাপোর্ট করো (ঐচ্ছিক)',
  },
} as const;
