export type AppLanguage = 'hi' | 'en' | 'hinglish';

export interface TranslationBundle {
  nav: {
    home: string;
    category: string;
    qrScan: string;
    myCard: string;
    myOrder: string;
  };
  home: {
    heroTitle: string;
    financeBadge: string;
    checkEmiBtn: string;
    exploreCatalog: string;
    getQrCard: string;
    shopByDept: string;
    viewAll: string;
    featuredTitle: string;
    featuredSub: string;
    repairBadge: string;
    repairTitle: string;
    repairSub: string;
    bookRepairBtn: string;
    storeAddressHeading: string;
    grievanceHeading: string;
    policiesHeading: string;
    readPoliciesBtn: string;
  };
  category: {
    heading: string;
    searchHint: string;
    searchPlaceholder: string;
    allItems: string;
    labels: {
      All: string;
      Mobiles: string;
      Accessories: string;
      Fashion: string;
      'Electronics & Solar': string;
      'Kids & Toys': string;
      'CSC Services': string;
    };
  };
  card: {
    getTitle: string;
    getSubtitle: string;
    fullName: string;
    mobile: string;
    referralOpt: string;
    generateBtn: string;
    myCardTitle: string;
    myCardSub: string;
    copyId: string;
    copied: string;
    downloadCard: string;
    downloading: string;
    scanCounter: string;
    tierSummary: string;
    profitTier: string;
    walletBalance: string;
    qrSavings: string;
    referEarn: string;
    shareWhatsApp: string;
    validNote: string;
  };
  orders: {
    title: string;
    subtitle: string;
    trackPlaceholder: string;
    trackBtn: string;
    emptyTitle: string;
    emptySub: string;
    viewBillBtn: string;
    printBillBtn: string;
    cancelledLabel: string;
    cancelledNote: string;
    steps: {
      'Order Placed': string;
      Packed: string;
      'Out for Delivery': string;
      Delivered: string;
    };
  };
  profile: {
    title: string;
    languageTitle: string;
    signOut: string;
    referEarn: string;
    copyLink: string;
    loginRegister: string;
    loginSub: string;
    createBtn: string;
    policiesSupport: string;
    policiesTitle: string;
    policiesSub: string;
    adminOpen: string;
    adminLogin: string;
    shopAddressLabel: string;
  };
  policies: {
    modalTitle: string;
    returnTab: string;
    privacyTab: string;
    termsTab: string;
    grievanceTab: string;
    returnHeading: string;
    privacyHeading: string;
    termsHeading: string;
    grievanceHeading: string;
  };
  assistant: {
    buttonLabel: string;
    headerSub: string;
    greeting: string;
    inputPlaceholder: string;
    quickPrompts: string[];
  };
}

const TRANSLATIONS: Record<AppLanguage, TranslationBundle> = {
  en: {
    nav: {
      home: 'Home',
      category: 'Category',
      qrScan: 'QR Scan',
      myCard: 'My Card',
      myOrder: 'My Order',
    },
    home: {
      heroTitle:
        'Smart Mobiles, Solar, Cooler & CSC Services with Instant QR Savings',
      financeBadge: '0% मोबाइल फाइनेंस सुविधा उपलब्ध है',
      checkEmiBtn: 'Check EMI / Apply at Store',
      exploreCatalog: 'Explore Catalog',
      getQrCard: 'Get Loyalty QR Card',
      shopByDept: 'Shop by Department',
      viewAll: 'View All',
      featuredTitle: 'Featured Store Arrivals',
      featuredSub:
        'Save 5% to 25% extra at checkout or in-store with your RME QR Card',
      repairBadge: 'Express Mobile Workshop · Pondi Kala',
      repairTitle:
        'Trusted Mobile Repairing Center at Ravi Mobile & Electronic',
      repairSub:
        'Same-day smartphone & keypad repair with genuine spare parts, chip-level diagnostics, and upfront pricing by Ravendra Gupta (Ravi).',
      bookRepairBtn: 'Book Repair on WhatsApp',
      storeAddressHeading: 'Store Address',
      grievanceHeading: 'Grievance Officer',
      policiesHeading: 'Store Policies',
      readPoliciesBtn: 'Read Return, Privacy & Terms',
    },
    category: {
      heading: 'Catalog & CSC Services',
      searchHint: 'Search by text, voice (Hindi/English), or camera photo',
      searchPlaceholder: 'Search mobile, fan, cooler, toys, solar...',
      allItems: 'All Items',
      labels: {
        All: 'All',
        Mobiles: 'Mobiles',
        Accessories: 'Accessories',
        Fashion: 'Fashion',
        'Electronics & Solar': 'Electronics & Solar',
        'Kids & Toys': 'Kids & Toys',
        'CSC Services': 'CSC Services',
      },
    },
    card: {
      getTitle: 'Get Your Digital QR Card',
      getSubtitle:
        'Grow from 5% to 25% Loyalty Profit at Ravi Mobile & Electronic',
      fullName: 'Full Name',
      mobile: '10-Digit Mobile Number',
      referralOpt: 'Referral Code (Optional)',
      generateBtn: 'Generate My Loyalty QR Card',
      myCardTitle: 'My Digital Loyalty Card',
      myCardSub:
        'Use your QR card on every purchase to level up from 5% to 25% profit',
      copyId: 'Copy ID',
      copied: 'Copied',
      downloadCard: 'Download Card',
      downloading: 'Saving PNG...',
      scanCounter: 'Scan at Counter',
      tierSummary: 'Loyalty Tier & Wallet Summary',
      profitTier: 'Profit Tier',
      walletBalance: 'Wallet Balance',
      qrSavings: 'QR Savings',
      referEarn: 'Refer & Earn',
      shareWhatsApp: 'Share on WhatsApp',
      validNote: 'Valid on online orders & in-store purchases at Pondi Kala',
    },
    orders: {
      title: 'My Orders & Live Tracking',
      subtitle:
        'Status updates automatically in real time as your order moves',
      trackPlaceholder: 'Track by 10-digit mobile',
      trackBtn: 'Track',
      emptyTitle: 'No orders found yet',
      emptySub:
        'Place an order from your cart or enter your 10-digit mobile number above to view live delivery progress.',
      viewBillBtn: 'View / Print Bill',
      printBillBtn: 'Print Bill',
      cancelledLabel: 'Order Cancelled',
      cancelledNote: 'This order was cancelled by the store.',
      steps: {
        'Order Placed': 'Order Placed',
        Packed: 'Packed',
        'Out for Delivery': 'Out for Delivery',
        Delivered: 'Delivered',
      },
    },
    profile: {
      title: 'Customer Account',
      languageTitle: 'Select Language / भाषा चुनें',
      signOut: 'Sign Out',
      referEarn: 'Refer & Earn',
      copyLink: 'Copy Link',
      loginRegister: 'Customer Login / Sign Up',
      loginSub:
        'Login with username/mobile & password, or register for your QR Card.',
      createBtn: 'Login / Register',
      policiesSupport: 'Policies & Support',
      policiesTitle: 'Legal Policies & 2-Day Return',
      policiesSub: 'Return rules, Privacy, Terms & Grievance Officer',
      adminOpen: 'Open Admin Panel',
      adminLogin: 'Admin Panel Login',
      shopAddressLabel: 'Store Location',
    },
    policies: {
      modalTitle: 'Legal Policies & Grievance Info',
      returnTab: '2-Day Return',
      privacyTab: 'Privacy Policy',
      termsTab: 'Terms & Conditions',
      grievanceTab: 'Grievance Officer',
      returnHeading: '2-Day Return & Replacement Policy',
      privacyHeading: 'Privacy Policy',
      termsHeading: 'Terms & Conditions',
      grievanceHeading: 'Grievance Officer & Store Contact',
    },
    assistant: {
      buttonLabel: 'Ravi AI Assistant',
      headerSub: 'Hindi, English & Hinglish Guide',
      greeting:
        'Namaste! I am Ravi AI Assistant. Ask me anything about Mobiles, 0% Finance, QR Card (5%–25% off), CSC Services, or prices!',
      inputPlaceholder: 'Ask in Hindi, English or Hinglish...',
      quickPrompts: [
        '0% Mobile Finance details?',
        'Best 5G phones & prices?',
        'CSC Services list?',
        '2-Day Return Policy?',
      ],
    },
  },
  hi: {
    nav: {
      home: 'होम',
      category: 'कैटेगरी',
      qrScan: 'QR स्कैन',
      myCard: 'मेरा कार्ड',
      myOrder: 'मेरा ऑर्डर',
    },
    home: {
      heroTitle:
        'स्मार्ट मोबाइल, सोलर, कूलर व CSC सेवाएं — तुरंत QR बचत के साथ',
      financeBadge: '0% मोबाइल फाइनेंस सुविधा उपलब्ध है',
      checkEmiBtn: 'EMI जांचें / स्टोर पर आएं',
      exploreCatalog: 'सभी सामान देखें',
      getQrCard: 'अपना QR कार्ड बनाएं',
      shopByDept: 'विभाग के अनुसार खरीदें',
      viewAll: 'सभी देखें',
      featuredTitle: 'दुकान के प्रमुख उत्पाद',
      featuredSub:
        'अपने RME QR कार्ड से ऑनलाइन व दुकान पर 5% से 25% तक अतिरिक्त छूट पाएं',
      repairBadge: 'एक्सप्रेस मोबाइल वर्कशॉप · पोड़ी कला',
      repairTitle:
        'रवि मोबाइल एण्ड इलेक्ट्रॉनिक — भरोसेमंद मोबाइल रिपेयरिंग सेंटर',
      repairSub:
        'रावेन्द्र गुप्ता (रवि) द्वारा असली पार्ट्स व चिप-लेवल जांच के साथ उसी दिन मोबाइल रिपेयरिंग।',
      bookRepairBtn: 'WhatsApp पर रिपेयर बुक करें',
      storeAddressHeading: 'दुकान का पता',
      grievanceHeading: 'शिकायत अधिकारी',
      policiesHeading: 'दुकान के नियम',
      readPoliciesBtn: 'रिटर्न, प्राइवेसी और शर्तें पढ़ें',
    },
    category: {
      heading: 'उत्पाद व CSC सेवाएं',
      searchHint: 'लिखकर, बोलकर (हिंदी/अंग्रेज़ी) या फोटो से खोजें',
      searchPlaceholder: 'मोबाइल, पंखा, कूलर, खिलौने, सोलर खोजें...',
      allItems: 'सभी सामान',
      labels: {
        All: 'सभी',
        Mobiles: 'मोबाइल',
        Accessories: 'एक्सेसरीज',
        Fashion: 'फैशन',
        'Electronics & Solar': 'इलेक्ट्रॉनिक्स व सोलर',
        'Kids & Toys': 'बच्चों के खिलौने',
        'CSC Services': 'CSC सेवाएं',
      },
    },
    card: {
      getTitle: 'अपना डिजिटल QR कार्ड बनाएं',
      getSubtitle:
        'रवि मोबाइल एण्ड इलेक्ट्रॉनिक में 5% से 25% तक छूट पाएं',
      fullName: 'पूरा नाम',
      mobile: '10 अंकों का मोबाइल नंबर',
      referralOpt: 'रेफरल कोड (यदि हो तो)',
      generateBtn: 'मेरा लॉयल्टी QR कार्ड बनाएं',
      myCardTitle: 'मेरा डिजिटल लॉयल्टी कार्ड',
      myCardSub:
        'हर खरीदारी पर अपना QR कार्ड दिखाएं और 5% से 25% तक लाभ बढ़ाएं',
      copyId: 'ID कॉपी करें',
      copied: 'कॉपी हो गया',
      downloadCard: 'कार्ड डाउनलोड करें',
      downloading: 'सेव हो रहा है...',
      scanCounter: 'काउंटर पर स्कैन करें',
      tierSummary: 'लॉयल्टी लेवल व वॉलेट विवरण',
      profitTier: 'छूट लेवल',
      walletBalance: 'वॉलेट बैलेंस',
      qrSavings: 'कुल QR बचत',
      referEarn: 'रेफर करें और कमाएं',
      shareWhatsApp: 'WhatsApp पर शेयर करें',
      validNote: 'पोड़ी कला दुकान व ऑनलाइन दोनों ऑर्डर पर मान्य',
    },
    orders: {
      title: 'मेरे ऑर्डर और लाइव ट्रैकिंग',
      subtitle: 'आपका ऑर्डर आगे बढ़ने पर स्थिति अपने आप अपडेट होती है',
      trackPlaceholder: '10 अंकों के मोबाइल से खोजें',
      trackBtn: 'खोजें',
      emptyTitle: 'अभी कोई ऑर्डर नहीं मिला',
      emptySub:
        'कार्ट से ऑर्डर करें या ऊपर अपना 10 अंकों का मोबाइल नंबर डालकर ऑर्डर ट्रैक करें।',
      viewBillBtn: 'बिल देखें / प्रिंट करें',
      printBillBtn: 'बिल प्रिंट करें',
      cancelledLabel: 'ऑर्डर रद्द किया गया',
      cancelledNote: 'यह ऑर्डर स्टोर द्वारा रद्द कर दिया गया है।',
      steps: {
        'Order Placed': 'ऑर्डर हुआ',
        Packed: 'पैक हो गया',
        'Out for Delivery': 'डिलीवरी के लिए निकला',
        Delivered: 'डिलीवर हुआ',
      },
    },
    profile: {
      title: 'ग्राहक खाता',
      languageTitle: 'भाषा चुनें (Language)',
      signOut: 'लॉग आउट',
      referEarn: 'रेफर करें और कमाएं',
      copyLink: 'लिंक कॉपी करें',
      loginRegister: 'ग्राहक लॉगिन / नया रजिस्ट्रेशन',
      loginSub:
        'यूज़रनेम/मोबाइल व पासवर्ड से लॉगिन करें या नया QR कार्ड बनाएं।',
      createBtn: 'लॉगिन / रजिस्टर करें',
      policiesSupport: 'नियम और सहायता',
      policiesTitle: 'कानूनी नियम व 2-दिन रिटर्न पॉलिसी',
      policiesSub: 'रिटर्न नियम, प्राइवेसी, शर्तें व संपर्क',
      adminOpen: 'एडमिन पैनल खोलें',
      adminLogin: 'एडमिन पैनल लॉगिन',
      shopAddressLabel: 'दुकान का पता',
    },
    policies: {
      modalTitle: 'दुकान के नियम व शिकायत जानकारी',
      returnTab: '2-दिन रिटर्न',
      privacyTab: 'प्राइवेसी पॉलिसी',
      termsTab: 'नियम व शर्तें',
      grievanceTab: 'शिकायत अधिकारी',
      returnHeading: '2-दिन रिटर्न व रिप्लेसमेंट नियम',
      privacyHeading: 'प्राइवेसी पॉलिसी',
      termsHeading: 'नियम व शर्तें',
      grievanceHeading: 'शिकायत अधिकारी व दुकान संपर्क',
    },
    assistant: {
      buttonLabel: 'रवि AI सहायक',
      headerSub: 'हिंदी, इंग्लिश व हिंग्लिश सहायता',
      greeting:
        'नमस्ते! मैं रवि AI सहायक हूँ। मोबाइल, 0% फाइनेंस, QR कार्ड (5%–25% छूट), CSC सेवाओं या कीमत के बारे में कुछ भी पूछें।',
      inputPlaceholder: 'हिंदी या इंग्लिश में पूछें...',
      quickPrompts: [
        '0% मोबाइल फाइनेंस कैसे मिलेगा?',
        'पोड़ी कला में कौन-कौन से 5G फोन हैं?',
        'CSC में कौन सी सेवाएं मिलती हैं?',
        '2-दिन रिटर्न पॉलिसी क्या है?',
      ],
    },
  },
  hinglish: {
    nav: {
      home: 'Home',
      category: 'Category',
      qrScan: 'QR Scan',
      myCard: 'Mera Card',
      myOrder: 'Mera Order',
    },
    home: {
      heroTitle:
        'Smart Mobiles, Solar, Cooler & CSC Services — Turant QR Bachat ke Saath',
      financeBadge: '0% मोबाइल फाइनेंस सुविधा उपलब्ध है',
      checkEmiBtn: 'EMI Check Karein / Store Aayein',
      exploreCatalog: 'Saman Dekhein',
      getQrCard: 'Apna QR Card Banayein',
      shopByDept: 'Category ke Hisab se Khareedein',
      viewAll: 'Sab Dekhein',
      featuredTitle: 'Dukan ke Khas Products',
      featuredSub:
        'Apne RME QR Card se online aur dukan par 5% se 25% tak chhoot payein',
      repairBadge: 'Express Mobile Workshop · Pondi Kala',
      repairTitle:
        'Ravi Mobile & Electronic — Bharosemand Mobile Repairing Center',
      repairSub:
        'Ravendra Gupta (Ravi) dwara original parts aur chip-level check ke saath same-day repairing.',
      bookRepairBtn: 'WhatsApp par Repair Book Karein',
      storeAddressHeading: 'Dukan ka Pata',
      grievanceHeading: 'Shikayat Adhikari',
      policiesHeading: 'Dukan ke Niyam',
      readPoliciesBtn: 'Return, Privacy & Terms Padhein',
    },
    category: {
      heading: 'Catalog & CSC Services',
      searchHint: 'Likh kar, bol kar (Hindi/English), ya photo se search karein',
      searchPlaceholder: 'Mobile, pankha, cooler, toys, solar khojein...',
      allItems: 'Sab Saman',
      labels: {
        All: 'Sab',
        Mobiles: 'Mobiles',
        Accessories: 'Accessories',
        Fashion: 'Fashion',
        'Electronics & Solar': 'Electronics & Solar',
        'Kids & Toys': 'Kids & Toys',
        'CSC Services': 'CSC Services',
      },
    },
    card: {
      getTitle: 'Apna Digital QR Card Banayein',
      getSubtitle:
        'Ravi Mobile & Electronic me 5% se 25% tak Loyalty Profit payein',
      fullName: 'Pura Naam',
      mobile: '10-Digit Mobile Number',
      referralOpt: 'Referral Code (Agar ho to)',
      generateBtn: 'Mera Loyalty QR Card Banayein',
      myCardTitle: 'Mera Digital Loyalty Card',
      myCardSub:
        'Har kharidari par QR Card dikhayein aur 5% se 25% tak profit badhayein',
      copyId: 'ID Copy Karein',
      copied: 'Copy Ho Gaya',
      downloadCard: 'Card Download Karein',
      downloading: 'PNG Save Ho Raha Hai...',
      scanCounter: 'Counter par Scan Karein',
      tierSummary: 'Loyalty Level & Wallet Jankari',
      profitTier: 'Profit Tier',
      walletBalance: 'Wallet Balance',
      qrSavings: 'Kul QR Bachat',
      referEarn: 'Refer Karein & Kamayein',
      shareWhatsApp: 'WhatsApp par Share Karein',
      validNote: 'Pondi Kala dukan aur online dono order par manya',
    },
    orders: {
      title: 'Mera Order & Live Tracking',
      subtitle:
        'Aapka order aage badhne par status apne aap live update hota hai',
      trackPlaceholder: '10-digit mobile se track karein',
      trackBtn: 'Track Karein',
      emptyTitle: 'Abhi koi order nahi mila',
      emptySub:
        'Cart se order karein ya upar apna 10-digit mobile number dalkar delivery track karein.',
      viewBillBtn: 'Bill Dekhein / Print',
      printBillBtn: 'Bill Print Karein',
      cancelledLabel: 'Order Cancelled',
      cancelledNote: 'Yeh order store ke dwara cancel kar diya gaya hai.',
      steps: {
        'Order Placed': 'Order Hua',
        Packed: 'Pack Hua',
        'Out for Delivery': 'Delivery par Nikla',
        Delivered: 'Deliver Hua',
      },
    },
    profile: {
      title: 'Customer Khata',
      languageTitle: 'Bhasha Chunein (Language)',
      signOut: 'Sign Out',
      referEarn: 'Refer & Earn',
      copyLink: 'Link Copy Karein',
      loginRegister: 'Customer Login / Sign Up',
      loginSub:
        'Username/mobile aur password se login karein ya naya QR Card banayein.',
      createBtn: 'Login / Card Banayein',
      policiesSupport: 'Niyam aur Madad',
      policiesTitle: 'Legal Policies & 2-Day Return',
      policiesSub: 'Return niyam, Privacy, Terms aur Sampark',
      adminOpen: 'Admin Panel Kholein',
      adminLogin: 'Admin Panel Login',
      shopAddressLabel: 'Dukan ka Pata',
    },
    policies: {
      modalTitle: 'Dukan ke Niyam & Contact Jankari',
      returnTab: '2-Day Return',
      privacyTab: 'Privacy Policy',
      termsTab: 'Terms & Conditions',
      grievanceTab: 'Shikayat Adhikari',
      returnHeading: '2-Day Return & Replacement Policy',
      privacyHeading: 'Privacy Policy',
      termsHeading: 'Terms & Conditions',
      grievanceHeading: 'Shikayat Adhikari & Dukan ka Pata',
    },
    assistant: {
      buttonLabel: 'Ravi AI Assistant',
      headerSub: 'Hindi, English & Hinglish Madad',
      greeting:
        'Namaste! Main Ravi AI Assistant hoon. Mobiles, 0% Finance, QR Card (5%–25% chhoot), CSC Services ya kisi bhi saman ka rate poochhein!',
      inputPlaceholder: 'Hindi, English ya Hinglish me poochhein...',
      quickPrompts: [
        '0% Mobile Finance kaise milega?',
        'Pondi Kala me kaunse 5G phones hain?',
        'CSC Services kya kya hain?',
        '2-Day Return Policy kya hai?',
      ],
    },
  },
};

export function getTranslations(lang: AppLanguage): TranslationBundle {
  return TRANSLATIONS[lang] ?? TRANSLATIONS.en;
}
