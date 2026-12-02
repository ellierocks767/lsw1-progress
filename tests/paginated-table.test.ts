import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { PaginatedTable } from '../components/paginated-table';

const header = createElement('thead', null, createElement('tr', null, createElement('th', { scope: 'col' }, 'Item')));

function renderTable(rows: readonly string[]) {
  return renderToString(createElement(PaginatedTable<string>, {
    label: 'Example items',
    rows,
    filterKey: String(rows.length),
    emptyMessage: 'No items match these filters.',
    header,
    renderRow: item => createElement('tr', { key: item }, createElement('td', null, item)),
  }));
}

test('empty filtered tables announce the empty message without rendering an empty table', () => {
  const html = renderTable([]);
  assert.match(html, /<p class="empty" role="status">No items match these filters\.<\/p>/);
  assert.doesNotMatch(html, /<table\b/);
  assert.doesNotMatch(html, /Previous/);
});

test('single-page tables keep a status announcement and omit pagination buttons', () => {
  const html = renderTable(['alpha', 'beta']);
  assert.match(html, /<p class="table-status" role="status">Showing 1–2 of 2<\/p>/);
  assert.match(html, /<table\b[^>]*aria-label="Example items"/);
  assert.doesNotMatch(html, /Previous/);
});

test('multi-page tables render status, page controls, and only the current page of rows', () => {
  const rows = Array.from({ length: 52 }, (_, i) => `item-${i + 1}`);
  const html = renderTable(rows);
  assert.match(html, /<p class="table-status" role="status">Showing 1–50 of 52<\/p>/);
  assert.match(html, /role="group" aria-label="Example items pages"/);
  assert.match(html, /aria-disabled="true"[^>]*>Previous<\/button>/);
  assert.match(html, /aria-disabled="false"[^>]*>Next<\/button>/);
  assert.equal((html.match(/<td>item-\d+<\/td>/g) ?? []).length, 50);
});
