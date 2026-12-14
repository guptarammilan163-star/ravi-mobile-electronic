import React from 'react';
import { FileText, MessageCircle } from 'lucide-react';
import { CscDocumentThumbnail, type CscDocId } from './CscDocumentThumbnail.tsx';

interface CscServiceItem {
  id: CscDocId;
  hindiTitle: string;
  englishTitle: string;
  details: string;
}

const CSC_SERVICES: CscServiceItem[] = [
  {
    id: 'aadhaar',
    hindiTitle: 'आधार कार्ड',
    englishTitle: 'Aadhaar Card Services',
    details: 'Download, Print, Lamination & Form Assistance',
  },
  {
    id: 'pan',
    hindiTitle: 'पैन कार्ड',
    englishTitle: 'PAN Card',
    details: 'New PAN Application, Correction & e-PAN Print',
  },
  {
    id: 'sambal',
    hindiTitle: 'सम्बल कार्ड',
    englishTitle: 'Sambal Card',
    details: 'MP Sambal 2.0 Registration & Card Download',
  },
  {
    id: 'eshram',
    hindiTitle: 'ई-श्रम कार्ड',
    englishTitle: 'e-Shram Card',
    details: 'Registration, Profile Update & PVC Card Print',
  },
  {
    id: 'ayushman',
    hindiTitle: 'आयुष्मान कार्ड',
    englishTitle: 'Ayushman Card',
    details: 'Ayushman Bharat KYC, Beneficiary Check & Print',
  },
  {
    id: 'certificates',
    hindiTitle: 'आय / जाति / निवास प्रमाण पत्र',
    englishTitle: 'Income / Caste / Domicile Certificate',
    details: 'Lok Seva MP Online Application & Certificate Print',
  },
  {
    id: 'studio',
    hindiTitle: 'कलर फोटो, फोटो कॉपी एवं फोटो स्टूडियो',
    englishTitle: 'Color Photo, Photocopy & Photo Studio',
    details: 'Urgent Passport Photo, Color Print & Document Scan',
  },
];

export const CscServicesSection: React.FC = () => {
  return (
    <section
      aria-labelledby="csc-services-heading"
      className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-700 dark:text-blue-400">
            <FileText className="w-4 h-4" />
            <span>ऑनलाइन व सरकारी सेवाएं · MP Online &amp; Photo Studio</span>
          </div>
          <h2
            id="csc-services-heading"
            className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white"
          >
            Online &amp; CSC Services (ऑनलाइन व सरकारी सेवाएं)
          </h2>
        </div>
        <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
          Helpline: 7999697974
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {CSC_SERVICES.map((srv) => {
          const waUrl =
            'https://wa.me/917999697974?text=' +
            encodeURIComponent(
              `Namaste Ravi Mobile & Electronic! Mujhe "${srv.hindiTitle} (${srv.englishTitle})" service book karni hai.`,
            );
          return (
            <div
              key={srv.id}
              className="group p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 hover:border-blue-600/50 dark:hover:border-blue-400/50 flex flex-col justify-between gap-3.5 transition-colors"
            >
              <div className="space-y-3">
                {/* Authentic Miniature Card / Certificate Showcase */}
                <div className="w-full py-2.5 px-3 rounded-xl bg-slate-200/70 dark:bg-slate-950/70 border border-slate-300/60 dark:border-slate-700/70 flex items-center justify-center transition-transform duration-200 group-hover:scale-[1.02]">
                  <CscDocumentThumbnail docId={srv.id} />
                </div>

                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                    {srv.hindiTitle}
                  </h3>
                  <div className="text-xs font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                    {srv.englishTitle}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {srv.details}
                  </p>
                </div>
              </div>

              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Book Service / WhatsApp Now</span>
              </a>
            </div>
          );
        })}
      </div>
    </section>
  );
};
