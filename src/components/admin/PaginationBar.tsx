import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  totalItems: number;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  itemLabel?: string;
}

export function PaginationBar({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [15, 25, 50],
  itemLabel = 'records',
}: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, safePage * pageSize);

  const pageNumbers: number[] = [];
  const windowStart = Math.max(1, safePage - 2);
  const windowEnd = Math.min(totalPages, safePage + 2);
  for (let p = windowStart; p <= windowEnd; p += 1) {
    pageNumbers.push(p);
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#F4F5F0]/[0.09] bg-[#151715] px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3 text-[#92978F]">
        <span className="tabular-nums">
          Showing <strong className="text-[#F4F5F0]">{startIdx}</strong>–
          <strong className="text-[#F4F5F0]">{endIdx}</strong> of{' '}
          <strong className="text-[#AEDD00]">{totalItems}</strong> {itemLabel}
        </span>

        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5">
            <span>Rows:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                onPageSizeChange(Number(e.target.value));
                onPageChange(1);
              }}
              aria-label="Rows per page"
              className="rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-2 py-1 text-xs text-[#F4F5F0] focus:border-[#AEDD00] focus:outline-none"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-2.5 py-1 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Prev</span>
        </button>

        {windowStart > 1 && (
          <>
            <button
              type="button"
              onClick={() => onPageChange(1)}
              className="min-h-[32px] min-w-[32px] rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-2 font-sans text-xs font-semibold text-[#92978F] transition-colors hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0] tabular-nums"
            >
              1
            </button>
            {windowStart > 2 && <span className="px-1 text-[#92978F]">…</span>}
          </>
        )}

        {pageNumbers.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            aria-current={p === safePage ? 'page' : undefined}
            className={`min-h-[32px] min-w-[32px] rounded-lg border px-2 font-sans text-xs font-semibold tabular-nums transition-colors ${
              p === safePage
                ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
                : 'border-[#F4F5F0]/[0.14] bg-[#080A08] text-[#92978F] hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0]'
            }`}
          >
            {p}
          </button>
        ))}

        {windowEnd < totalPages && (
          <>
            {windowEnd < totalPages - 1 && (
              <span className="px-1 text-[#92978F]">…</span>
            )}
            <button
              type="button"
              onClick={() => onPageChange(totalPages)}
              className="min-h-[32px] min-w-[32px] rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-2 font-sans text-xs font-semibold text-[#92978F] transition-colors hover:border-[#F4F5F0]/30 hover:text-[#F4F5F0] tabular-nums"
            >
              {totalPages}
            </button>
          </>
        )}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#F4F5F0]/[0.14] bg-[#080A08] px-2.5 py-1 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:border-[#AEDD00] hover:text-[#AEDD00] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
