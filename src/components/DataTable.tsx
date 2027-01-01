import React, { useState, useMemo } from 'react';
import {
  MagnifyingGlass as Search,
  CaretUp,
  CaretDown,
  CaretLeft,
  CaretRight,
  Funnel } from
'@phosphor-icons/react';

export interface Column<T> {
  header: string;
  accessor: keyof T | string;
  render?: (item: T, index: number) => React.ReactNode;
  sortable?: boolean;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  searchPlaceholder?: string;
  searchFields?: (keyof T)[];
  itemsPerPage?: number;
  emptyMessage?: string;
  emptyIcon?: React.ReactNode;
  onEmptyAction?: () => void;
  emptyActionLabel?: string;
  hideHeader?: boolean;
  renderMobileCard?: (item: T, index: number) => React.ReactNode;
}

export function DataTable<T extends Record<string, any>>({
  data,
  columns,
  searchPlaceholder = "Buscar...",
  searchFields,
  itemsPerPage = 10,
  emptyMessage = "No hay datos disponibles.",
  emptyIcon,
  onEmptyAction,
  emptyActionLabel,
  hideHeader = false,
  renderMobileCard
}: DataTableProps<T>) {

  const [searchTerm, setSearchTerm] = useState("");
  const [sortConfig, setSortConfig] = useState<{key: keyof T | string | null;direction: 'ascending' | 'descending';}>({
    key: null,
    direction: 'ascending'
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [isMobile, setIsMobile] = useState(false);

  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Sorting
  const requestSort = (key: keyof T | string) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  // Filter & Sort Data
  const processedData = useMemo(() => {
    let sortableItems = [...data];

    // Filter
    if (searchTerm) {
      sortableItems = sortableItems.filter((item) => {
        if (searchFields && searchFields.length > 0) {
          return searchFields.some((field) => {
            const val = item[field];
            return val?.toString().toLowerCase().includes(searchTerm.toLowerCase());
          });
        } else {
          // generic search (fallback)
          return Object.values(item).some((val) =>
          val?.toString().toLowerCase().includes(searchTerm.toLowerCase())
          );
        }
      });
    }

    // Sort
    if (sortConfig.key !== null) {
      sortableItems.sort((a, b) => {
        const aVal = a[sortConfig.key!];
        const bVal = b[sortConfig.key!];

        if (aVal < bVal) return sortConfig.direction === 'ascending' ? -1 : 1;
        if (aVal > bVal) return sortConfig.direction === 'ascending' ? 1 : -1;
        return 0;
      });
    }

    return sortableItems;
  }, [data, searchTerm, sortConfig, searchFields]);

  // Pagination Compute
  const totalPages = Math.ceil(processedData.length / itemsPerPage);
  const paginatedData = useMemo(() => {
    const startIdx = (currentPage - 1) * itemsPerPage;
    return processedData.slice(startIdx, startIdx + itemsPerPage);
  }, [processedData, currentPage, itemsPerPage]);

  // Reset page when search changes
  useMemo(() => {setCurrentPage(1);}, [searchTerm]);

  if (data.length === 0) {
    return (
      <div style={{ padding: isMobile ? '2rem 1rem' : '3.5rem 2rem' }} className="text-center text-[var(--color-text-muted)] bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)]">
        {emptyIcon && <div className="opacity-[0.25] mb-[0.75rem] flex justify-center">{emptyIcon}</div>}
        <p style={{ fontSize: isMobile ? '0.9rem' : '0.95rem' }} className="mb-[1.25rem] font-semibold">{emptyMessage}</p>
        {onEmptyAction && emptyActionLabel &&
        <button
          onClick={onEmptyAction}
          style={{ background: '#F59E0B', color: '#0B0D10', borderColor: '#F59E0B' }}
          className="px-4 py-2 rounded-md border text-xs font-extrabold cursor-pointer hover:brightness-95 transition-all"
        >
            {emptyActionLabel}
          </button>
        }
      </div>);

  }

  return (
    <div
      className={
        isMobile && renderMobileCard
          ? 'flex flex-col w-full'
          : 'bg-[var(--color-surface)] rounded-lg border border-[var(--color-border)] overflow-x-clip flex flex-col'
      }
      style={{ touchAction: 'pan-y' }}
    >
      {/* Table Header Controls */}
      {!hideHeader && (
        <div style={{
          padding: isMobile ? '0.85rem' : '1rem 1.25rem',
          flexDirection: isMobile ? 'column' : 'row',
          alignItems: isMobile ? 'stretch' : 'center'
        }} className="flex justify-between border-b border-[var(--color-border)] gap-[0.85rem] bg-[var(--color-surface)]">
          <div style={{ maxWidth: isMobile ? 'none' : '380px' }} className="relative flex-[1_1_auto] h-[38px]">
            <Search 
              size={16} 
              color="var(--color-text-muted)" 
              className="pointer-events-none z-10" 
              style={{ 
                position: 'absolute', 
                left: '0.75rem', 
                top: 0, 
                bottom: 0, 
                marginTop: 'auto', 
                marginBottom: 'auto', 
                display: 'block' 
              }} 
            />
            <input
              type="text"
              placeholder={searchPlaceholder}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)} 
              style={{ width: '100%', height: '38px', paddingLeft: '2.35rem', paddingRight: '0.85rem', boxSizing: 'border-box', outline: 'none' }}
              className="rounded-md border border-[var(--color-border)] bg-[var(--color-background)] text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] text-xs font-medium focus:border-[#F59E0B] transition-colors" 
            />
          </div>
          <div style={{
            justifyContent: isMobile ? 'flex-end' : 'flex-start'
          }} className="flex items-center gap-[0.45rem] text-[var(--color-text-muted)] font-mono font-bold text-[11px] uppercase">
            <Funnel size={14} />
            <span>{processedData.length} {processedData.length === 1 ? 'resultado' : 'resultados'}</span>
          </div>
        </div>
      )}

      {/* Table / Card Content */}
      {isMobile && renderMobileCard ? (
        <div className="flex flex-col gap-3 w-full" style={{ touchAction: 'pan-y' }}>
          {paginatedData.length > 0 ? (
            paginatedData.map((row, rowIndex) => (
              <React.Fragment key={row.id ?? rowIndex}>
                {renderMobileCard(row, (currentPage - 1) * itemsPerPage + rowIndex)}
              </React.Fragment>
            ))
          ) : (
            <div className="p-8 text-center text-[var(--color-text-muted)] bg-[var(--color-background)] rounded-lg border border-[var(--color-border)]">
              No se encontraron coincidencias para "{searchTerm}"
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            overflowX: 'auto',
            width: '100%',
            WebkitOverflowScrolling: 'touch',
            touchAction: 'pan-x pan-y',
            overscrollBehaviorX: 'contain'
          }}
          className="overflow-x-auto w-full scrollbar-thin"
        >

          <table className="w-[100%] border-collapse text-left">
            <thead>
              <tr className="bg-[var(--color-background)] border-b border-[var(--color-border)]">
                {columns.map((col, i) => (
                  <th
                    key={i}
                    style={{ cursor: col.sortable ? 'pointer' : 'default' }}
                    onClick={() => col.sortable && requestSort(col.accessor)}
                    className="py-2.5 px-3.5 font-mono text-[11px] uppercase tracking-wider font-bold text-[var(--color-text-muted)] whitespace-nowrap"
                  >
                    <div className="flex items-center gap-[0.35rem]">
                      {col.header}
                      {col.sortable && (
                        <div style={{ opacity: sortConfig.key === col.accessor ? 1 : 0.35 }} className="flex flex-col">
                          <CaretUp size={10} weight={sortConfig.key === col.accessor && sortConfig.direction === 'ascending' ? 'bold' : 'regular'} color={sortConfig.key === col.accessor && sortConfig.direction === 'ascending' ? '#F59E0B' : 'currentColor'} />
                          <CaretDown size={10} weight={sortConfig.key === col.accessor && sortConfig.direction === 'descending' ? 'bold' : 'regular'} color={sortConfig.key === col.accessor && sortConfig.direction === 'descending' ? '#F59E0B' : 'currentColor'} className="mt-[-4px]" />
                        </div>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginatedData.length > 0 ? (
                paginatedData.map((row, rowIndex) => (
                  <tr key={rowIndex} className="border-b border-[var(--color-border)] last:border-b-0 hover:bg-[var(--color-surface-hover)] transition-colors">
                    {columns.map((col, colIndex) => (
                      <td key={colIndex} className="py-2.5 px-3.5 text-[var(--color-text)] text-xs sm:text-[0.84rem] align-middle font-medium">
                        {col.render ? col.render(row, (currentPage - 1) * itemsPerPage + rowIndex) : row[col.accessor as keyof T] as unknown as string || '—'}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={columns.length} className="p-[2.5rem] text-center text-[var(--color-text-muted)] text-xs font-medium">
                    No se encontraron coincidencias para "{searchTerm}"
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}


      {/* Pagination Footer */}
      {totalPages > 1 &&
      <div style={{



        justifyContent: isMobile ? 'center' : 'space-between'




      }} className="p-[1rem_1.25rem] border-t border-[var(--color-border)] flex items-center bg-[rgba(255,_255,_255,_0.02)] gap-[1rem] flex-wrap">
          {!isMobile &&
        <div className="text-[0.85rem] text-[var(--color-text-muted)]">
              Mostrando {(currentPage - 1) * itemsPerPage + 1} a {Math.min(currentPage * itemsPerPage, processedData.length)} de {processedData.length}
            </div>
        }
          <div className="flex gap-[0.5rem] items-center">
            <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            style={{



              background: currentPage === 1 ? 'transparent' : 'var(--color-surface)',
              color: currentPage === 1 ? 'var(--color-text-muted)' : 'var(--color-text)',
              cursor: currentPage === 1 ? 'not-allowed' : 'pointer'

            }} className="p-[0.5rem] rounded-[var(--radius-md)] border-[1px_solid_var(--color-border)] flex items-center">
            
              <CaretLeft size={18} />
            </button>
            <div className="flex items-center p-[0_1rem] text-[0.85rem] font-black text-slate-900 dark:text-white">
              {currentPage} <span className="text-slate-600 dark:text-slate-400 m-[0_0.4rem] font-bold">de</span> {totalPages}
            </div>
            <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            style={{



              background: currentPage === totalPages ? 'transparent' : 'var(--color-surface)',
              color: currentPage === totalPages ? 'var(--color-text-muted)' : 'var(--color-text)',
              cursor: currentPage === totalPages ? 'not-allowed' : 'pointer'

            }} className="p-[0.5rem] rounded-[var(--radius-md)] border-[1px_solid_var(--color-border)] flex items-center">
            
              <CaretRight size={18} />
            </button>
          </div>
        </div>
      }
    </div>);

}