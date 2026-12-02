'use client';

import { useState, type ReactNode } from 'react';
import { format } from '@/lib/stats';
import { TableScroll } from './table-scroll';

const ROWS_PER_PAGE = 50;

export function PaginatedTable<Row>({
  label, rows, filterKey, emptyMessage, header, renderRow,
}: {
  label: string;
  rows: readonly Row[];
  filterKey: string;
  emptyMessage: string;
  header: ReactNode;
  renderRow: (row: Row, index: number) => ReactNode;
}) {
  const [selection, setSelection] = useState({ filterKey, page: 0 });
  const lastPage = Math.max(0, Math.ceil(rows.length / ROWS_PER_PAGE) - 1);
  const filtersChanged = filterKey !== selection.filterKey;
  const page = filtersChanged ? 0 : Math.min(selection.page, lastPage);
  // Reset on filter changes and keep the clamped position if a live report removes pages.
  if (filtersChanged || page !== selection.page) setSelection({ filterKey, page });

  const start = page * ROWS_PER_PAGE;
  const end = Math.min(start + ROWS_PER_PAGE, rows.length);
  const status = rows.length === 0
    ? emptyMessage
    : `Showing ${format(start + 1)}–${format(end)} of ${format(rows.length)}`;
  return <>
    <div className={rows.length === 0 ? undefined : 'table-pagination'}>
      <p className={rows.length === 0 ? 'empty' : 'table-status'} role="status">{status}</p>
      {lastPage > 0 && <div className="table-page-buttons" role="group" aria-label={`${label} pages`}>
        <button type="button" aria-disabled={page === 0} onClick={() => {
          if (page > 0) setSelection({ filterKey, page: page - 1 });
        }}>Previous</button>
        <button type="button" aria-disabled={page === lastPage} onClick={() => {
          if (page < lastPage) setSelection({ filterKey, page: page + 1 });
        }}>Next</button>
      </div>}
    </div>
    {rows.length > 0 && <TableScroll label={label}>
      {header}
      <tbody>{rows.slice(start, end).map((row, index) => renderRow(row, start + index))}</tbody>
    </TableScroll>}
  </>;
}
