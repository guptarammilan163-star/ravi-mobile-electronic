import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  FileText,
  Gamepad2,
  Headphones,
  LayoutGrid,
  Mic,
  MicOff,
  Search,
  Smartphone,
  Sparkles,
  Sun,
  Watch,
  X,
} from 'lucide-react';
import { getTranslations, type AppLanguage } from '../lib/i18n.ts';
import type {
  CategoryTaxonomy,
  MainCategory,
  Product,
  ProductRatingSummary,
} from '../types.ts';
import { CscServicesSection } from './CscServicesSection.tsx';
import { ProductCard } from './ProductCard.tsx';
import { ProductSkeletonGrid } from './ProductSkeletonGrid.tsx';

export type CategoryFilter = MainCategory | 'All' | 'CSC Services';

interface CategoryViewProps {
  products: Product[];
  categoryTaxonomy: CategoryTaxonomy[];
  selectedCategory: CategoryFilter;
  language?: AppLanguage;
  cardDiscountPercent?: number;
  onSelectCategory: (cat: CategoryFilter) => void;
  wishlistIds: string[];
  cartQuantities: Record<string, number>;
  reviewSummaries?: Record<string, ProductRatingSummary>;
  isLoading?: boolean;
  onToggleWishlist: (productId: string) => void;
  onAddToCart: (product: Product, selectedColor?: string) => void;
  onSelectProduct: (product: Product) => void;
  onCheckEmi: (product: Product) => void;
}

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export const CategoryView: React.FC<CategoryViewProps> = ({
  products,
  categoryTaxonomy,
  selectedCategory,
  language = 'en',
  cardDiscountPercent,
  onSelectCategory,
  wishlistIds,
  cartQuantities,
  reviewSummaries,
  isLoading = false,
  onToggleWishlist,
  onAddToCart,
  onSelectProduct,
  onCheckEmi,
}) => {
  const t = getTranslations(language);
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [listening, setListening] = useState(false);
  const [visualSearching, setVisualSearching] = useState(false);
  const [searchFeedback, setSearchFeedback] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const availableSubcategories = useMemo(() => {
    if (selectedCategory === 'CSC Services') return [];
    if (selectedCategory === 'All') {
      return categoryTaxonomy.flatMap((t) => t.subcategories);
    }
    return (
      categoryTaxonomy.find((t) => t.category === selectedCategory)
        ?.subcategories ?? []
    );
  }, [selectedCategory, categoryTaxonomy]);

  const handleCategoryChange = (cat: CategoryFilter) => {
    onSelectCategory(cat);
    setSelectedSubcategory('All');
    setSearchFeedback('');
  };

  const handleVoiceSearch = () => {
    setSearchFeedback('');
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSearchFeedback(
        'Voice search is not supported in this browser. Type or use Camera search.',
      );
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'hi-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        if (selectedCategory === 'CSC Services') {
          onSelectCategory('All');
        }
        setQuery(spoken);
        setSearchFeedback(`Voice matched: "${spoken}"`);
      }
      setListening(false);
    };
    recognition.onerror = () => {
      setListening(false);
      setSearchFeedback('Could not hear voice clearly. Please try again.');
    };
    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleVisualFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setVisualSearching(true);
    setSearchFeedback('');

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const imageDataUrl =
          typeof reader.result === 'string' ? reader.result : '';
        const res = await fetch('/api/search/visual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageDataUrl }),
        });
        const data = await res.json();
        if (!res.ok) {
          setSearchFeedback(data.error || 'Visual search failed.');
          return;
        }
        const m = data.match as {
          detectedLabel: string;
          category: MainCategory;
          subcategory: string;
          searchKeywords: string;
        };
        onSelectCategory(m.category);
        setSelectedSubcategory('All');
        setQuery(m.searchKeywords || '');
        setSearchFeedback(
          `AI Camera matched: ${m.detectedLabel} (${m.category})`,
        );
      } catch {
        setSearchFeedback('Network error during visual search.');
      } finally {
        setVisualSearching(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'CSC Services') return [];
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) {
        return false;
      }
      if (
        selectedSubcategory !== 'All' &&
        p.subcategory.toLowerCase() !== selectedSubcategory.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        return (
          p.title.toLowerCase().includes(q) ||
          p.subcategory.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, selectedCategory, selectedSubcategory, query]);

  const compactCategories: {
    id: CategoryFilter;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'All',
      label: t.category.labels.All,
      mobileLabel: t.category.labels.All,
      icon: LayoutGrid,
    },
    {
      id: 'Mobiles',
      label: t.category.labels.Mobiles,
      mobileLabel: t.category.labels.Mobiles,
      icon: Smartphone,
    },
    {
      id: 'Accessories',
      label: t.category.labels.Accessories,
      mobileLabel: language === 'hi' ? 'एक्सेसरी' : 'Accessory',
      icon: Headphones,
    },
    {
      id: 'Fashion',
      label: t.category.labels.Fashion,
      mobileLabel: t.category.labels.Fashion,
      icon: Watch,
    },
    {
      id: 'Electronics & Solar',
      label: t.category.labels['Electronics & Solar'],
      mobileLabel: language === 'hi' ? 'सोलर/इलेक्ट.' : 'Electronics',
      icon: Sun,
    },
    {
      id: 'Kids & Toys',
      label: t.category.labels['Kids & Toys'],
      mobileLabel: language === 'hi' ? 'खिलौने' : 'Kids & Toys',
      icon: Gamepad2,
    },
    {
      id: 'CSC Services',
      label: t.category.labels['CSC Services'],
      mobileLabel: 'CSC',
      icon: FileText,
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-4 pb-24 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {t.category.heading}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.category.searchHint}
          </p>
        </div>

        {/* Search Bar with Voice Mic & Camera Visual Search */}
        <div className="relative w-full sm:w-96 flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                if (selectedCategory === 'CSC Services') {
                  onSelectCategory('All');
                }
                setQuery(e.target.value);
              }}
              placeholder={
                listening
                  ? 'Listening (Hindi/English)...'
                  : visualSearching
                  ? 'Analyzing photo...'
                  : t.category.searchPlaceholder
              }
              className="w-full h-11 pl-9 pr-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSearchFeedback('');
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleVoiceSearch}
            aria-label="Voice Search (Hindi/English)"
            title="Voice Search"
            className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center transition-colors shrink-0 ${
              listening
                ? 'bg-rose-600 border-rose-600 text-white animate-pulse'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-600'
            }`}
          >
            {listening ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            disabled={visualSearching}
            aria-label="Camera Visual Search"
            title="Search by Photo"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white flex items-center justify-center transition-colors shrink-0"
          >
            <Camera className="w-4 h-4" />
          </button>
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            capture="environment"
            onChange={handleVisualFileChange}
            className="hidden"
          />
        </div>
      </div>

      {searchFeedback && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 text-xs font-medium text-blue-800 dark:text-blue-300">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{searchFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setSearchFeedback('')}
            aria-label="Dismiss search feedback"
            className="p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Compact Main Category Bar — scrollable on narrow mobile, wrapped cleanly on tablet/desktop */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0 sm:flex-wrap sm:gap-2">
        {compactCategories.map((cat) => {
          const Icon = cat.icon;
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleCategoryChange(cat.id)}
              title={cat.label}
              className={`min-h-[44px] px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">{cat.mobileLabel}</span>
              <span className="hidden sm:inline">{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Subcategory Filter Row OR CSC Services View */}
      {selectedCategory === 'CSC Services' ? (
        <CscServicesSection />
      ) : (
        <>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setSelectedSubcategory('All')}
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                selectedSubcategory === 'All'
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t.category.allItems}
            </button>
            {availableSubcategories.map((sub) => {
              const active = selectedSubcategory === sub;
              return (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSelectedSubcategory(sub)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {sub}
                </button>
              );
            })}
          </div>

          {isLoading && products.length === 0 ? (
            <ProductSkeletonGrid count={8} />
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
              <p className="font-semibold text-slate-900 dark:text-white">
                No matching products found
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Try clearing your search or choosing another subcategory.
              </p>
              <button
                type="button"
                onClick={() => {
                  onSelectCategory('All');
                  setSelectedSubcategory('All');
                  setQuery('');
                  setSearchFeedback('');
                }}
                className="mt-2 px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  isWishlisted={wishlistIds.includes(product.id)}
                  inCartQty={cartQuantities[product.id] || 0}
                  cardDiscountPercent={cardDiscountPercent}
                  ratingSummary={reviewSummaries?.[product.id]}
                  onToggleWishlist={onToggleWishlist}
                  onAddToCart={onAddToCart}
                  onSelect={onSelectProduct}
                  onCheckEmi={onCheckEmi}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
