# Implementation Plan: Expense & Budget Visualizer

## Overview

Build a fully client-side Expense & Budget Visualizer using HTML, CSS, and Vanilla JavaScript. The app runs from `file://` with no build tools or external dependencies. Implementation is broken into incremental steps — each step produces working, integrated code. All modules are written as IIFEs in a single `js/app.js` file for maximum browser compatibility.

---

## Tasks

- [x] 1. Set up project structure and HTML skeleton
  - Create `index.html` with semantic structure: header (Balance_Display), main (Input_Form, Transaction_List), chart section (ChartRenderer), and placeholder containers for optional components
  - Create `css/style.css` with CSS custom properties (variables) for light/dark theme colors, base reset, responsive layout (flexbox/grid), and all component class names referenced by JS
  - Create `js/app.js` as an empty IIFE scaffold with named module stubs for each module: `StorageService`, `State`, `Validator`, `CategoryManager`, `TransactionForm`, `TransactionList`, `BalanceDisplay`, `ChartRenderer`, `SummaryView`, `ThemeToggle`, `App`
  - _Requirements: 13.1, 13.2, 13.3, 13.4_

- [x] 2. Implement StorageService and State
  - [x] 2.1 Implement StorageService
    - Write `StorageService.KEYS` constants (`ebv_transactions`, `ebv_categories`, `ebv_limits`, `ebv_theme`)
    - Implement `StorageService.load(key)` — parses JSON, catches all errors, returns `null` on failure
    - Implement `StorageService.save(key, value)` — stringifies and writes, throws `StorageError` on failure
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 13.5_


  - [x] 2.3 Implement State
    - Write `State` with fields: `transactions`, `categories` (defaults prepended), `limits`, `theme`
    - Implement `State.addTransaction(t)`, `State.deleteTransaction(id)`, `State.addCategory(name)`, `State.setLimit(category, amount)`, `State.setTheme(theme)`
    - Implement observer pattern: `State.subscribe(listener)` and `State._notify()` called after every mutation
    - On `addTransaction` / `deleteTransaction`, call `StorageService.save`; propagate `StorageError` to caller
    - _Requirements: 1.3, 1.7, 2.4, 5.1, 5.2_

- [x] 3. Implement Validator
  - [x] 3.1 Implement transaction validation
    - Write `Validator.validateTransaction({ name, amount, category })` — checks name non-empty/non-whitespace (max 100 chars), amount is a positive finite number ≤ 999,999,999.99 with at most 2 decimal places, category is non-empty string
    - Returns `{ valid: bool, errors: { name?, amount?, category? } }` with human-readable messages
    - _Requirements: 1.4, 1.5_


  - [x] 3.4 Implement category and limit validation
    - Write `Validator.validateCategory(name, existingCategories)` — checks non-empty, non-whitespace, ≤ 50 chars, no case-insensitive duplicate, custom count ≤ 50
    - Write `Validator.validateLimit(value)` — checks positive finite number ≤ 999,999,999.99
    - _Requirements: 7.3, 10.1_


- [x] 4. Implement CategoryManager and TransactionForm
  - [x] 4.1 Implement CategoryManager
    - Set `CategoryManager.DEFAULT_CATEGORIES = ['Food', 'Transport', 'Fun']` and `MAX_CUSTOM_CATEGORIES = 50`
    - Implement `CategoryManager.addCategory(name)` — validates via `Validator.validateCategory`, updates `State.addCategory`, writes to `StorageService`
    - Implement `CategoryManager.render(categories)` — renders the custom category management UI (text input + submit control + list of custom categories)
    - Implement `CategoryManager.onAdd(callback)` event binding
    - Ensure default categories are never passed to `StorageService.save` under `ebv_categories`
    - _Requirements: 6.1, 6.2, 6.3, 7.1, 7.2, 7.4, 7.5, 7.6_


  - [x] 4.5 Implement TransactionForm
    - Implement `TransactionForm.render(categories)` — builds form HTML with item name text input, amount number input, and category `<select>` populated from `categories`, plus "Add" submit button
    - Implement `TransactionForm.clearForm()` — resets all fields and resets dropdown to first option
    - Implement `TransactionForm.showErrors(errors)` — renders inline error `<span>` adjacent to each offending field
    - Implement `TransactionForm.clearErrors()` — removes all inline error elements
    - Implement `TransactionForm.onSubmit(callback)` — intercepts form submit, passes `{ name, amount, category }` to callback
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.6_


- [x] 5. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Implement TransactionList and BalanceDisplay
  - [x] 6.1 Implement TransactionList
    - Implement `TransactionList.render(transactions, limits)` — generates a list item per transaction showing name, formatted amount (currency symbol + 2 dp), and category; applies over-budget visual indicator class if category total > limit; shows "No expenses recorded yet." placeholder when list is empty; renders list in `currentSort` order
    - Implement `TransactionList.onDelete(callback)` — binds click to delete controls, calls callback with transaction id
    - Implement sort control UI with options "Amount (High to Low)" (default), "Amount (Low to High)", "Category (A–Z)"
    - Implement `TransactionList.onSortChange(callback)` — fires when sort option changes
    - Sort logic: amount ties broken by descending timestamp; category sort puts no-category transactions last
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 9.1, 9.2, 9.3, 10.2_

  - [x] 6.6 Implement BalanceDisplay
    - Implement `BalanceDisplay.render(transactions)` — sums all amounts, rounds to 2 dp, formats as `$X,XXX.XX`, updates DOM; shows `$0.00` for empty list
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_


  - [x] 6.8 Implement transaction delete round-trip
    - Wire `TransactionList.onDelete` to call `State.deleteTransaction(id)`, which triggers `StorageService.save` and then notifies all subscribers (TransactionList, BalanceDisplay, ChartRenderer) to re-render
    - Verify delete completes (DOM update) within 300ms
    - _Requirements: 2.4, 5.2_


- [x] 7. Implement ChartRenderer
  - [x] 7.1 Implement ChartRenderer core
    - Add a `<canvas>` element to `index.html` inside the chart container
    - Implement `ChartRenderer.render(transactions, filteredMonth?)` — computes per-category totals, excludes zero-total categories, calculates slice percentages `(catTotal / grandTotal) × 100`, assigns palette colors with adjacent-color constraint for > 10 categories, draws slices using Canvas 2D arc API
    - Implement `ChartRenderer.drawEmptyState()` — renders "No data to display" text centered in the canvas when no transactions exist
    - Add canvas 2D context unavailability fallback: render a text message inside the chart container
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7_


- [x] 8. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Implement App bootstrapper and wire core modules
  - [x] 9.1 Implement App.init()
    - In `App.init()`: call `StorageService.load` for all four keys; initialize `State` from loaded data (default to empty arrays/objects if null); subscribe `TransactionList.render`, `BalanceDisplay.render`, `ChartRenderer.render` to `State`
    - If `StorageService.load` for transactions fails, render empty list and show persistent warning banner (Requirement 2.6 / 5.4)
    - Call `TransactionForm.render(State.categories)`, `TransactionList.render(State.transactions, State.limits)`, `BalanceDisplay.render(State.transactions)`, `ChartRenderer.render(State.transactions)`
    - Wire `TransactionForm.onSubmit` → `Validator.validateTransaction` → on valid: `State.addTransaction` → on `StorageError`: show inline warning without adding to list; on invalid: `TransactionForm.showErrors`
    - On successful add: `TransactionForm.clearForm()`, `TransactionForm.clearErrors()`
    - Wire `TransactionList.onSortChange` to update `currentSort` and re-render
    - _Requirements: 1.3, 1.7, 2.3, 2.6, 5.3, 5.4_


  - [x] 9.3 Implement transaction edit support for BalanceDisplay
    - If inline editing is supported, wire the edit save path to call `State.deleteTransaction` + `State.addTransaction` (or a dedicated `State.updateTransaction`) so that `BalanceDisplay` and `ChartRenderer` re-render on edit
    - _Requirements: 3.5_

- [x] 10. Implement SummaryView (optional)
  - [x] 10.1 Implement SummaryView
    - Implement `SummaryView.render(transactions)` — derives available months from transaction timestamps, builds a `<select>` or `<input type="month">` picker defaulting to current month, renders filtered transaction entries and monthly total (currency-formatted)
    - Implement `SummaryView.getSelectedMonthRange()` — returns `{ start: Date, end: Date }` as first and last millisecond of the selected calendar month in local timezone
    - Show "No expenses for this month." placeholder when no transactions fall in the selected month
    - Implement `SummaryView.onMonthChange(callback)` — fires within 300ms of picker change; callback updates `ChartRenderer.render` with the filtered set
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_


- [x] 11. Implement ThemeToggle (optional)
  - [x] 11.1 Implement ThemeToggle
    - Implement `ThemeToggle.render(currentTheme)` — renders a visible button whose label names the current mode and the mode it will switch to (e.g., "Switch to Dark Mode" when light is active); sets `data-theme` attribute on the root element
    - Implement `ThemeToggle.onToggle(callback)` — on activation, calls callback with the new theme value; callback calls `State.setTheme` → `StorageService.save('ebv_theme', ...)` → `ThemeToggle.render` + updates `data-theme` on all components within 300ms
    - Load stored theme preference in `App.init()` before first render; default to `light` on error or missing preference
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_


- [x] 12. Implement Budget Limit UI (optional)
  - [x] 12.1 Implement budget limit input controls
    - Render a numeric input per category for setting a spending limit (range 0.01 – 999,999,999.99)
    - Wire submit to `Validator.validateLimit` → on valid: `State.setLimit(category, amount)` → `StorageService.save('ebv_limits', ...)` → `TransactionList.render` refresh; on invalid: show inline error adjacent to the limit input
    - On app load, read limits from `StorageService.load('ebv_limits')`; if data is missing or corrupt for a category, default to no limit
    - _Requirements: 10.1, 10.3_

- [x] 13. Apply responsive layout and CSS theming
  - [x] 13.1 Implement responsive CSS
    - Use CSS custom properties (`--color-bg`, `--color-text`, `--color-accent`, etc.) scoped under `[data-theme="light"]` and `[data-theme="dark"]` selectors
    - Implement flexbox/grid layout that renders without horizontal overflow, element overlap, or content clipping on viewport widths 320px – 1920px
    - Ensure `Transaction_List` container is vertically scrollable (`overflow-y: auto`) when content exceeds container height
    - _Requirements: 11.2, 12.3, 12.4_

  - [x] 13.2 Verify cross-browser compatibility
    - Ensure `index.html` opens from `file://` in Chrome, Firefox, Edge, and Safari with no console errors, no missing-resource failures, and no CORS errors
    - Ensure ID generation falls back gracefully when `crypto.randomUUID()` is unavailable
    - _Requirements: 13.3, 13.4_

- [x] 14. Final checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at meaningful milestones
- Property tests validate universal correctness properties using **fast-check** (loaded via CDN — no build tools)
- Unit tests use a minimal plain-JS assert harness or a CDN-loaded runner; no bundler required
- All modules are IIFEs inside a single `js/app.js` for `file://` compatibility
- The `StorageService` is always mocked in property/unit tests; real localStorage is exercised only in manual smoke tests
- Optional features (7, 8, 9, 10, 11) are independent of each other and can be implemented or skipped without breaking core functionality

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["2.1", "3.1"] },
    { "id": 1, "tasks": ["2.2", "2.3", "3.2", "3.3", "3.4"] },
    { "id": 2, "tasks": ["3.5", "3.6", "4.1", "4.5"] },
    { "id": 3, "tasks": ["4.2", "4.3", "4.4", "4.6", "6.1", "6.6"] },
    { "id": 4, "tasks": ["6.2", "6.3", "6.4", "6.5", "6.7", "6.8", "7.1"] },
    { "id": 5, "tasks": ["6.9", "7.2", "7.3", "7.4", "9.1"] },
    { "id": 6, "tasks": ["9.2", "9.3", "10.1", "11.1", "12.1", "13.1"] },
    { "id": 7, "tasks": ["10.2", "10.3", "11.2", "11.3", "12.2", "13.2"] }
  ]
}
```
