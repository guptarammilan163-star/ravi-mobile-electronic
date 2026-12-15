export type MainCategory =
  | 'Mobiles'
  | 'Accessories'
  | 'Fashion'
  | 'Electronics & Solar'
  | 'Kids & Toys';

export type OrderStatus =
  | 'Order Placed'
  | 'Packed'
  | 'Out for Delivery'
  | 'Delivered';

export type PaymentMethod = 'COD' | 'UPI';

export interface LoyaltyTierConfig {
  name: string;
  percent: number; // 5 to 25
  minVisits: number;
}

export const DEFAULT_LOYALTY_TIERS: LoyaltyTierConfig[] = [
  { name: 'Bronze', percent: 5, minVisits: 0 },
  { name: 'Silver', percent: 10, minVisits: 2 },
  { name: 'Gold', percent: 15, minVisits: 4 },
  { name: 'Platinum', percent: 20, minVisits: 7 },
  { name: 'VIP Diamond', percent: 25, minVisits: 10 },
];

export type RepairPartKey =
  | 'display'
  | 'charging'
  | 'battery'
  | 'ic'
  | 'audio';

export interface RepairPartConfig {
  key: RepairPartKey;
  hindiTitle: string;
  englishTitle: string;
  detail: string;
  serviceTag: string;
  enabled: boolean;
}

export interface RepairBannerSettings {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  whatsappPhone: string;
  videoUrl: string;
  videoTitle: string;
  videoEnabled: boolean;
  parts: RepairPartConfig[];
}

export const DEFAULT_REPAIR_PARTS: RepairPartConfig[] = [
  {
    key: 'display',
    hindiTitle: 'डिस्प्ले कॉम्बो',
    englishTitle: 'Display Combo',
    detail: 'MEETO / BHAJWAD Original Folder',
    serviceTag: '30 Min Fast Service',
    enabled: true,
  },
  {
    key: 'charging',
    hindiTitle: 'चार्जिंग पिन',
    englishTitle: 'Charging Pin / Jack',
    detail: 'Type-C & Micro USB Port',
    serviceTag: '30 Min Fast Service',
    enabled: true,
  },
  {
    key: 'battery',
    hindiTitle: 'ओरिजिनल बैटरी',
    englishTitle: 'Original Battery',
    detail: 'High-Backup Li-ion Pack',
    serviceTag: '30 Min Fast Service',
    enabled: true,
  },
  {
    key: 'ic',
    hindiTitle: 'IC रिपेयर',
    englishTitle: 'Motherboard IC Repair',
    detail: 'Chip-Level Micro Soldering',
    serviceTag: 'Same Day Expert Fix',
    enabled: true,
  },
  {
    key: 'audio',
    hindiTitle: 'स्पीकर, माइक व सॉफ्टवेयर',
    englishTitle: 'Speaker, Mic & Software',
    detail: 'Audio Module & Flashing',
    serviceTag: '30 Min Fast Service',
    enabled: true,
  },
];

export const DEFAULT_REPAIR_BANNER_SETTINGS: RepairBannerSettings = {
  enabled: true,
  badgeText: '⚡ FAST & TRUSTED REPAIRING CENTER — RAVI MOBILE',
  title: '',
  subtitle: '',
  whatsappPhone: '7999697974',
  videoUrl: '',
  videoTitle: 'लाइव रिपेयरिंग वीडियो (9:16)',
  videoEnabled: true,
  parts: DEFAULT_REPAIR_PARTS,
};

export interface StoreSettings {
  offerTickerText: string;
  offerTickerEnabled: boolean;
  offerScheduleStart?: string;
  offerScheduleEnd?: string;
  logoUrl: string; // '' means default RM / रवि गुप्ता SVG emblem
  heroBannerUrl?: string; // '' means default flagship hero image
  referralRewardType?: 'points' | 'wallet';
  referralRewardReferrer?: number;
  referralRewardFriend?: number;
  loyaltyTiers?: LoyaltyTierConfig[];
  repairBanner?: RepairBannerSettings;
}

export interface Product {
  id: string;
  title: string;
  category: MainCategory;
  subcategory: string;
  description: string;
  specs: string[];
  attributes?: Record<string, string>;
  mrp: number;
  price: number;
  discountPercent: number;
  qrDiscountPercent: number; // 5 to 25
  imageUrl: string;
  inStock: boolean;
  isFeatured?: boolean;
  featuredPriority?: number;
  createdAt: string;
}

export interface ServicePincode {
  id: string;
  pincode: string;
  villageName: string;
  district: 'Shahdol' | 'Umaria';
  deliveryCharge: number;
  isActive: boolean;
  createdAt: string;
}

export interface Customer {
  id: string;
  name: string;
  mobile: string;
  username?: string;
  address?: string;
  qrId: string; // e.g. RME-1001
  referralCode: string; // e.g. RAVI-1001
  referredBy?: string;
  points: number;
  walletBalance: number;
  tierPercent: number; // 5 to 25
  visitsCount: number;
  totalSavings: number;
  isActive: boolean;
  createdAt: string;
}

export interface OfflineSale {
  id: string;
  customerId: string;
  qrId: string;
  customerName: string;
  originalAmount: number;
  discountPercent: number;
  discountAmount: number;
  finalPayable: number;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  qrDiscountPercent: number;
  imageUrl: string;
}

export interface OrderFraudAnalysis {
  riskLevel: 'Safe' | 'High Risk Alert';
  score: number; // 0 to 100
  reasons: string[];
  aiReviewed?: boolean;
  evaluatedAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId?: string;
  customerName: string;
  mobile: string;
  address: string;
  pincode: string;
  villageName: string;
  items: OrderItem[];
  subtotal: number;
  qrCodeUsed?: string;
  qrDiscountAmount: number;
  pointsRedeemed: number;
  walletRedeemed?: number;
  extraDiscount?: number;
  deliveryCharge: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  fraudAnalysis?: OrderFraudAnalysis;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryTaxonomy {
  category: MainCategory;
  subcategories: string[];
}

export const DEFAULT_CATEGORY_TAXONOMY: CategoryTaxonomy[] = [
  {
    category: 'Mobiles',
    subcategories: ['Keypad', 'Android'],
  },
  {
    category: 'Accessories',
    subcategories: [
      'Bluetooth',
      'Power Bank',
      'Mobile Battery',
      'Headphone',
      'Home Theatre',
      'Back Cover & Flip Cover',
    ],
  },
  {
    category: 'Fashion',
    subcategories: [
      'Watch (घड़ी)',
      'Chashma (चश्मा)',
      'Belt (बेल्ट)',
      'Topi (टोपी)',
      'Purse (पर्स)',
    ],
  },
  {
    category: 'Electronics & Solar',
    subcategories: [
      'LED Bulb',
      'Tubelight',
      'Jhatka Machine',
      'Inverter/Solar Battery',
      'Solar Panel',
      'Fan (पंखा)',
      'Cooler (कूलर)',
      'Electrical Wires (बिजली तार)',
    ],
  },
  {
    category: 'Kids & Toys',
    subcategories: [
      'Remote Control Toys',
      'Teddy & Soft Toys',
      'Educational Games',
      'Kids Watches & Cycles',
      'Kids Gadgets & Gifts',
    ],
  },
];

export const ORDER_STATUS_STEPS: OrderStatus[] = [
  'Order Placed',
  'Packed',
  'Out for Delivery',
  'Delivered',
];

export interface LoyaltyTierInfo {
  name: string;
  percent: number;
  minVisits: number;
  nextVisits: number | null;
  nextPercent: number | null;
}

export function getLoyaltyTierInfo(
  visitsCount: number,
  customTiers?: LoyaltyTierConfig[],
): LoyaltyTierInfo {
  const tiers = (
    customTiers && customTiers.length > 0 ? customTiers : DEFAULT_LOYALTY_TIERS
  )
    .slice()
    .sort((a, b) => a.minVisits - b.minVisits);

  let currentIndex = 0;
  for (let i = 0; i < tiers.length; i++) {
    if (visitsCount >= tiers[i].minVisits) {
      currentIndex = i;
    }
  }
  const current = tiers[currentIndex];
  const next = tiers[currentIndex + 1] || null;
  return {
    name: current.name,
    percent: current.percent,
    minVisits: current.minVisits,
    nextVisits: next ? next.minVisits : null,
    nextPercent: next ? next.percent : null,
  };
}

export function getCategoryAttributeFields(
  category: MainCategory,
): { key: string; label: string; placeholder: string }[] {
  if (category === 'Mobiles') {
    return [
      {
        key: 'ramStorage',
        label: 'RAM / Storage',
        placeholder: 'e.g. 8GB / 128GB',
      },
      { key: 'color', label: 'Color', placeholder: 'e.g. Royal Blue' },
      { key: 'battery', label: 'Battery', placeholder: 'e.g. 5000mAh' },
      {
        key: 'warranty',
        label: 'Warranty',
        placeholder: 'e.g. 1 Year Brand Warranty',
      },
    ];
  }
  if (category === 'Fashion') {
    return [
      {
        key: 'size',
        label: 'Size',
        placeholder: 'e.g. Free Size / 42mm',
      },
      { key: 'color', label: 'Color', placeholder: 'e.g. Classic Black' },
      {
        key: 'material',
        label: 'Material',
        placeholder: 'e.g. Stainless Steel / Leather',
      },
    ];
  }
  if (category === 'Kids & Toys') {
    return [
      {
        key: 'ageGroup',
        label: 'Age Group',
        placeholder: 'e.g. 3+ Years / 5-10 Years',
      },
      {
        key: 'material',
        label: 'Material',
        placeholder: 'e.g. ABS Plastic / Soft Plush',
      },
      {
        key: 'battery',
        label: 'Battery / Power',
        placeholder: 'e.g. Rechargeable USB / AA Cells',
      },
      { key: 'color', label: 'Color', placeholder: 'e.g. Multicolor / Red & Blue' },
    ];
  }
  return [
    {
      key: 'wattageCapacity',
      label: 'Wattage / Capacity',
      placeholder: 'e.g. 20000mAh / 20W / 80W RMS',
    },
    {
      key: 'compatibility',
      label: 'Compatibility',
      placeholder: 'e.g. Universal Type-C / 12V Solar',
    },
    { key: 'color', label: 'Color', placeholder: 'e.g. Matte Black' },
    {
      key: 'warranty',
      label: 'Warranty',
      placeholder: 'e.g. 6 Months Store Warranty',
    },
  ];
}
