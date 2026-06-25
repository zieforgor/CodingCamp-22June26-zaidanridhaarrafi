# Design Document

## Overview

The Expense & Budget Visualizer is a fully client-side web application built with HTML, CSS, and Vanilla JavaScript. It runs directly from the local filesystem via the `file://` protocol, requires no server, no build tools, and no external dependencies. All data is persisted through the browser's `localStorage` API.

The application allows users to:
- Record expense transactions (name, amount, category)
- Review and delete transactions from a scrollable list
- See a live total balance
- Visualize spending distribution as a pie chart
- Optionally: add custom categories, view monthly summaries, sort transactions, set budget limits per category, and toggle dark/light mode

The design prioritizes simplicity, minimal dependencies, and broad browser compatibility (latest Chrome, Firefox, Edge, Safari). The entire app is delivered as three files: one HTML, one CSS, and one JS.

---

## Architecture

The app follows a **single-page, module-pattern architecture** with no frameworks. All logic is organized into clearly separated JavaScript modules using the **Revealing Module Pattern** (IIFE-based or ES Module syntax where `file://` allows — note: native ES Modules require a server for `file://` in some browsers, so IIFEs will be used for maximum compatibility).

### High-Level Architecture

```
index.html
├── css/style.css
└── js/app.js
    ├── StorageService    — read/write LocalStorage
    ├── State             — single source of truth (transactions, categories, limits, theme)
    ├── Validator         — input validation logic
    ├── CategoryManager   — default + custom category logic
    ├── TransactionForm   — form rendering & submission handling
    ├── TransactionList   — list rendering, delete, sort, budget highlighting
    ├── BalanceDisplay    — total balance calculation & rendering
    ├── ChartRenderer     — pie chart drawing via Canvas API
    ├── SummaryView       — monthly filter & summary (optional)
    ├── ThemeToggle       — dark/light mode switching (optional)
    └── App               — bootstrapper; wires all modules together
```

### Data Flow

```
User Input
    │
    ▼
Validator ──(invalid)──► Error Display
    │ (valid)
    ▼
State.update()
    │
    ├──► StorageService.save()
    │
    ├──► TransactionList.render()
    ├──► BalanceDisplay.render()
    └──► ChartRenderer.render()
```

All UI updates are driven by a central `State` object. When state changes, all dependent UI components re-render. There is no virtual DOM — components directly manipulate the DOM.

### File Structure

```
/
├── index.html
├── css/
│   └── style.css
└── js/
    └── app.js
```

---

## Components and Interfaces

### StorageService

Wraps `localStorage` with error handling. All reads/writes go through this service.

```javascript
StorageService = {
  load(key)        // returns parsed value or null; catches errors
  save(key, value) // stringifies and writes; throws StorageError on failure
  KEYS: {
    TRANSACTIONS: 'ebv_transactions',
    CATEGORIES:   'ebv_categories',
    LIMITS:       'ebv_limits',
    THEME:        'ebv_theme'
  }
}
```

### State

Single source of truth for all app data. Components read from `State` and mutate it through defined methods.

```javascript
State = {
  transactions: Transaction[],
  categories:   string[],          // default + custom combined
  limits:       { [category]: number },
  theme:        'light' | 'dark',
  addTransaction(t)    // validates, calls StorageService.save, notifies listeners
  deleteTransaction(id)
  addCategory(name)
  setLimit(category, amount)
  setTheme(theme)
  subscribe(listener)  // observer pattern for UI updates
}
```

### Validator

Pure functions — no DOM access. Returns structured error objects.

```javascript
Validator = {
  validateTransaction({ name, amount, category }) // returns { valid: bool, errors: { field: message } }
  validateCategory(name, existingCategories)       // returns { valid: bool, error: string }
  validateLimit(value)                             // returns { valid: bool, error: string }
}
```

### TransactionForm

Manages the input form DOM. Renders inline errors, listens for submit.

```javascript
TransactionForm = {
  render(categories)          // rebuilds the dropdown options
  clearForm()                 // resets all fields
  showErrors(errors)          // renders inline error messages
  clearErrors()               // removes all inline error messages
  onSubmit(callback)          // registers submit handler
}
```

### TransactionList

Renders all transactions. Supports sorting and optional budget highlighting.

```javascript
TransactionList = {
  render(transactions, limits)  // full re-render from state
  onDelete(callback)            // registers delete handler
  onSortChange(callback)        // registers sort change handler
  currentSort: 'amount-desc' | 'amount-asc' | 'category-asc'
}
```

### BalanceDisplay

Computes and displays total sum.

```javascript
BalanceDisplay = {
  render(transactions)  // recalculates total and updates DOM
}
```

### ChartRenderer

Draws the pie chart on a `<canvas>` element using the Canvas 2D API. No external chart library.

```javascript
ChartRenderer = {
  render(transactions, filteredMonth?)  // calculates slices, draws on canvas
  drawEmptyState()                      // draws "No data to display" text
}
```

### CategoryManager

Handles default and custom category logic.

```javascript
CategoryManager = {
  DEFAULT_CATEGORIES: ['Food', 'Transport', 'Fun'],
  MAX_CUSTOM_CATEGORIES: 50,
  addCategory(name)       // validates, writes to State and Storage
  render(categories)      // renders custom category management UI
  onAdd(callback)
}
```

### SummaryView (Optional)

Filters transactions by calendar month.

```javascript
SummaryView = {
  render(transactions)       // builds month picker, renders filtered view
  onMonthChange(callback)    // fires when picker changes
  getSelectedMonthRange()    // returns { start: Date, end: Date }
}
```

### ThemeToggle (Optional)

```javascript
ThemeToggle = {
  render(currentTheme)    // sets button label and data-theme on root element
  onToggle(callback)
}
```

### App (Bootstrapper)

```javascript
App = {
  init()  // loads storage, initializes State, wires all components, first render
}
```

---

## Data Models

### Transaction

```javascript
{
  id:        string,   // crypto.randomUUID() or Date.now().toString() fallback
  name:      string,   // 1–100 characters, trimmed
  amount:    number,   // positive, up to 2 decimal places, max 999999999.99
  category:  string,   // must match a value in State.categories
  timestamp: number    // Date.now() at time of creation
}
```

### Category

Stored as a plain `string[]` in `localStorage` under `ebv_categories`. Default categories (`Food`, `Transport`, `Fun`) are never written to storage — they are always prepended in memory.

### BudgetLimit

```javascript
{
  [categoryName: string]: number  // spending cap; stored under 'ebv_limits'
}
```

### Theme Preference

Stored as a plain string (`'light'` or `'dark'`) under `ebv_theme`.

### LocalStorage Schema

| Key | Type | Description |
|---|---|---|
| `ebv_transactions` | `Transaction[]` (JSON) | All recorded transactions |
| `ebv_categories` | `string[]` (JSON) | Custom categories only |
| `ebv_limits` | `{ [cat]: number }` (JSON) | Per-category budget limits |
| `ebv_theme` | `string` | `'light'` or `'dark'` |

### Chart Slice Calculation

```
For each category C in State.categories:
  categoryTotal(C) = sum of transaction.amount where transaction.category === C
  if categoryTotal(C) > 0:
    slice(C) = { label: C, value: categoryTotal(C), percent: categoryTotal(C) / grandTotal * 100 }
```

Adjacent-color constraint (when categories > 10): slices are assigned colors from a palette in order; if the palette repeats, adjacent slices are checked and the next non-conflicting color from the palette is used.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

---

### Property 1: Transaction Add Round-Trip

*For any* valid transaction (non-empty name, positive amount ≤ 999,999,999.99, valid category), after it is submitted, it SHALL appear in the rendered Transaction_List AND be present in the data loaded from LocalStorage under the fixed key `ebv_transactions`.

**Validates: Requirements 1.3, 5.1**

---

### Property 2: Invalid Name Rejection

*For any* string composed entirely of whitespace characters (spaces, tabs, newlines) or the empty string, submitting it as the transaction name SHALL cause the Validator to return an error for the name field and the transaction count SHALL remain unchanged.

**Validates: Requirements 1.4**

---

### Property 3: Invalid Amount Rejection

*For any* amount value that is zero, negative, non-numeric (NaN/string), or greater than 999,999,999.99, submitting it in the amount field SHALL cause the Validator to return an error for the amount field and no transaction SHALL be added.

**Validates: Requirements 1.5**

---

### Property 4: Form Cleared After Successful Add

*For any* valid transaction, after it is successfully submitted, all Input_Form fields SHALL be empty and no validation error messages SHALL be present in the form.

**Validates: Requirements 1.6**

---

### Property 5: Transaction List Formatting

*For any* collection of transactions rendered in the Transaction_List, each rendered entry SHALL include the transaction's item name, the amount formatted to exactly 2 decimal places prefixed by a currency symbol, and the category label.

**Validates: Requirements 2.1**

---

### Property 6: Transaction List Load Order

*For any* set of transactions stored in LocalStorage, when the App is loaded, the Transaction_List SHALL render them in descending order of their `timestamp` field (most recent first).

**Validates: Requirements 2.3**

---

### Property 7: Transaction Delete Round-Trip

*For any* transaction present in the Transaction_List, after its delete control is activated, that transaction SHALL no longer appear in the rendered Transaction_List AND SHALL no longer be present in the data stored under `ebv_transactions` in LocalStorage.

**Validates: Requirements 2.4, 5.2**

---

### Property 8: Balance Reflects Current Transaction Set

*For any* collection of transactions (including the empty collection), the Balance_Display SHALL show the value equal to the sum of all transaction amounts rounded to 2 decimal places, prefixed by a currency symbol. This property SHALL hold after every add and every delete operation without a page reload.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

---

### Property 9: Chart Slice Percentages Are Correct and Complete

*For any* non-empty collection of transactions spanning one or more categories, the computed chart slices SHALL satisfy: (a) each slice's percentage equals `(categoryTotal / grandTotal) × 100`, and (b) the sum of all slice percentages equals 100% (within a floating-point tolerance of ±0.01%).

**Validates: Requirements 4.1**

---

### Property 10: Zero-Total Categories Excluded from Chart

*For any* transaction set that includes categories with zero total spending (e.g., a category exists but no transactions have that category, or all such transactions were deleted), those categories SHALL NOT appear in the chart's computed slice list.

**Validates: Requirements 4.7**

---

### Property 11: Adjacent Chart Slices Have Distinct Colors

*For any* transaction set that results in more than 10 distinct category slices, no two slices that are adjacent in the circular pie order SHALL be assigned the same color.

**Validates: Requirements 4.6**

---

### Property 12: Storage Restore Round-Trip

*For any* array of transactions written to LocalStorage under `ebv_transactions`, when the App is initialized from that storage state, `State.transactions` SHALL contain exactly the same transactions (same ids, names, amounts, categories, timestamps) in the same order.

**Validates: Requirements 5.3**

---

### Property 13: Default Categories Are Non-Deletable

*For any* attempt to remove one of the default categories (`Food`, `Transport`, `Fun`) via the Category_Manager, the category SHALL remain present in `State.categories` and in the dropdown after the operation.

**Validates: Requirements 6.2**

---

### Property 14: Dropdown Contains All Active Categories

*For any* set of valid custom categories that have been added to the Category_Manager, the Input_Form category dropdown SHALL contain exactly the three default categories (`Food`, `Transport`, `Fun`) plus all added custom categories and no others.

**Validates: Requirements 6.3, 7.2**

---

### Property 15: Custom Category Validation

*For any* category name input that is empty, composed entirely of whitespace, longer than 50 characters, a case-insensitive duplicate of an existing category, or would push the custom category count past 50, the Validator SHALL return an error and the category SHALL NOT be added to the dropdown.

**Validates: Requirements 7.3**

---

### Property 16: Custom Category Persistence Round-Trip

*For any* set of valid custom categories added during a session, after they are added, the category list stored under `ebv_categories` in LocalStorage SHALL reflect only the custom categories (not defaults); when the App is re-initialized from that storage, `State.categories` SHALL include the three defaults plus all stored custom categories.

**Validates: Requirements 7.4, 7.5**

---

### Property 17: Monthly Filter Correctness

*For any* set of transactions with varying timestamps and any selected calendar month M, the Summary_View SHALL display only those transactions whose `timestamp` falls within the closed interval `[start of first day of M, end of last day of M]` in the user's local timezone, and no transactions outside that interval.

**Validates: Requirements 8.2**

---

### Property 18: Monthly Summary Total Is Correct

*For any* selected calendar month M and any transaction set, the total displayed in the Summary_View SHALL equal the sum of amounts of all transactions whose timestamps fall within month M, formatted as a currency-prefixed value rounded to 2 decimal places.

**Validates: Requirements 8.3**

---

### Property 19: Sort Order Correctness

*For any* non-empty transaction list and any selected sort option, the Transaction_List SHALL render transactions in the correct order for that option — (a) Amount High-to-Low: descending amount, tie-broken by descending timestamp; (b) Amount Low-to-High: ascending amount, tie-broken by descending timestamp; (c) Category A–Z: ascending category string, transactions with no category last. In all cases, the underlying stored data SHALL remain unchanged.

**Validates: Requirements 9.2**

---

### Property 20: Budget Limit Validation

*For any* limit value that is zero, negative, greater than 999,999,999.99, or non-numeric, the Validator SHALL return an error and the limit SHALL NOT be set for the category.

**Validates: Requirements 10.1**

---

### Property 21: Budget Limit Visual Indicator Correctness

*For any* transaction set and any defined budget limits, each transaction entry in the Transaction_List SHALL have the over-budget visual indicator applied if and only if its category's total spending exceeds the defined limit for that category.

**Validates: Requirements 10.2**

---

### Property 22: Budget Limit Persistence Round-Trip

*For any* map of category-to-limit values set during a session, the limits stored under `ebv_limits` in LocalStorage SHALL match the set values; when the App is re-initialized from that storage, all limits SHALL be restored exactly.

**Validates: Requirements 10.3**

---

### Property 23: Theme Toggle Label Reflects Current State

*For any* active theme (`light` or `dark`), the Theme_Toggle control's label SHALL indicate the current mode and the mode it will switch to (e.g., when theme is `light`, label contains "Dark Mode" as the destination).

**Validates: Requirements 11.1**

---

### Property 24: Theme Persistence Round-Trip

*For any* theme value (`light` or `dark`) activated by the user, the value SHALL be written to LocalStorage under `ebv_theme`; when the App is re-initialized, that theme SHALL be applied before any UI component renders. If no theme is stored, the App SHALL default to `light`.

**Validates: Requirements 11.3, 11.4**

---

## Error Handling

### LocalStorage Errors

All `localStorage` access is wrapped in try/catch via `StorageService`. Errors produce a non-blocking warning banner rendered at the top of the page. The app continues operating with in-memory state as a fallback.

| Scenario | Behavior |
|---|---|
| `localStorage` unavailable on load | Empty transaction list, warning banner |
| Write fails on transaction add | Transaction NOT added to list or state, inline warning shown |
| Write fails on transaction delete | Delete NOT applied, inline warning shown |
| `localStorage` unavailable for categories | Only default categories shown, warning banner |
| `localStorage` unavailable for limits | All limits default to none, warning banner |
| `localStorage` unavailable for theme | Defaults to light mode, no blocking error |

### Validation Errors

All validation errors are inline — displayed adjacent to the offending field. The form is not submitted until all errors are resolved. On successful submission, all errors are cleared.

### Chart Errors

If `<canvas>` 2D context is unavailable (e.g., very old browser), the chart container renders a fallback text message.

### ID Generation

`crypto.randomUUID()` is used for transaction IDs. If unavailable (older browser context), the fallback is `Date.now().toString(36) + Math.random().toString(36).slice(2)`.

---

## Testing Strategy

### Applicability of Property-Based Testing

This feature involves pure business logic functions (Validator, BalanceDisplay calculations, ChartRenderer slice computation, sort logic, filter logic) that are excellent candidates for property-based testing. The input space for transactions, categories, amounts, and timestamps is large and varied — running 100+ iterations finds edge cases that fixed examples miss.

PBT is **not** applied to:
- LocalStorage integration (mocked in unit tests, covered by smoke/integration tests)
- CSS responsiveness (manual/visual testing)
- Canvas rendering output (visual regression testing)
- Timing constraints (manual performance testing)

### Testing Library

Use **[fast-check](https://fast-check.dev/)** for JavaScript property-based testing. Load via CDN in test HTML file (no build tools required):

```html
<script src="https://cdn.jsdelivr.net/npm/fast-check/lib/bundle/fast-check.js"></script>
```

Minimum **100 iterations** per property test (`numRuns: 100` in fc.assert).

### Unit Tests

Use a minimal test harness (plain JavaScript `assert` + console output), or a CDN-loaded `Jest`-compatible runner. Focus on:

- Specific examples for localStorage error scenarios
- Empty state rendering (no transactions)
- Default category initialization
- Individual edge cases for validation

### Property Tests

Each correctness property defined above maps to exactly one property-based test. Tag format:

```javascript
// Feature: expense-budget-visualizer, Property N: <property text>
fc.assert(fc.property(...), { numRuns: 100 });
```

| Property | Test Focus | Arbitraries Needed |
|---|---|---|
| 1 | Transaction add round-trip | Random valid Transaction |
| 2 | Invalid name rejection | Whitespace-only strings, empty string |
| 3 | Invalid amount rejection | Negative numbers, zero, NaN, >999999999.99 |
| 4 | Form cleared after add | Random valid Transaction |
| 5 | List formatting | Random Transaction[] |
| 6 | List load order | Random Transaction[] with varying timestamps |
| 7 | Delete round-trip | Random Transaction[], random index to delete |
| 8 | Balance computation | Random Transaction[] including empty |
| 9 | Slice percentages | Random Transaction[] with 1–10 categories |
| 10 | Zero-total excluded | Transaction[] with some zero-total categories |
| 11 | Adjacent colors distinct | Transaction[] with >10 categories |
| 12 | Storage restore | Random Transaction[] |
| 13 | Default categories non-deletable | No arbitrary needed (3 fixed cases) |
| 14 | Dropdown has all categories | Random valid custom category name[] |
| 15 | Custom category validation | Invalid name strings |
| 16 | Custom category persistence | Random valid custom category name[] |
| 17 | Monthly filter | Random Transaction[], random month |
| 18 | Monthly total | Random Transaction[], random month |
| 19 | Sort correctness | Random Transaction[], each of 3 sort options |
| 20 | Limit validation | Invalid limit values |
| 21 | Budget indicator correctness | Random Transaction[], random limits |
| 22 | Limit persistence | Random category→limit map |
| 23 | Theme label | Two cases: 'light' and 'dark' |
| 24 | Theme persistence | Two cases: 'light' and 'dark' |

### Manual / Smoke Tests

- App opens from `file://` in Chrome, Firefox, Edge, Safari with no console errors
- Responsive layout at 320px, 768px, 1280px, 1920px viewport widths
- No horizontal overflow or element overlap at any supported width
- Initial load time < 2 seconds with cached assets
- UI updates (add/delete) visually complete within 300ms
- Dark mode and light mode visual consistency across all components
- Pie chart renders correctly for 1, 5, 10, and 15 categories
