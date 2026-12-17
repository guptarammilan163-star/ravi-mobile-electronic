import React from 'react';

interface ProductSkeletonGridProps {
  count?: number;
}

export const ProductSkeletonGrid: React.FC<ProductSkeletonGridProps> = ({
  count = 8,
}) => {
  return (
    <div
      className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4"
      aria-busy="true"
      aria-label="Loading products"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={`prod-skel-${idx}`}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl sm:rounded-2xl overflow-hidden flex flex-col animate-pulse"
        >
          <div className="aspect-square w-full bg-slate-200 dark:bg-slate-800" />
          <div className="p-2.5 sm:p-3 space-y-2.5">
            <div className="space-y-1.5">
              <div className="h-3.5 w-11/12 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3.5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
            </div>
            <div className="flex items-center gap-2">
              <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-12 rounded bg-slate-100 dark:bg-slate-800/70" />
              <div className="h-4 w-10 rounded bg-emerald-100 dark:bg-emerald-950/60" />
            </div>
            <div className="h-8 w-full rounded-lg bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      ))}
    </div>
  );
};
