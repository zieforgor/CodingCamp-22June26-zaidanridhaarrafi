# Requirements Document

## Introduction

The Expense & Budget Visualizer is a client-side web application that allows users to track personal expenses, manage budget categories, and visualize spending distribution through interactive charts. The app runs entirely in the browser using HTML, CSS, and Vanilla JavaScript, with data persisted via the browser's LocalStorage API. It requires no backend server and can function as a standalone web page or browser extension.

## Glossary

- **App**: The Expense & Budget Visualizer web application
- **Transaction**: A single expense record consisting of an item name, amount, and category
- **Transaction_List**: The scrollable UI component displaying all saved transactions
- **Input_Form**: The UI form component used to enter new transactions
- **Category**: A label grouping transactions (e.g., Food, Transport, Fun, or a custom label)
- **Balance_Display**: The UI component showing the total sum of all transaction amounts
- **Chart**: The pie chart UI component visualizing spending distribution by category
- **LocalStorage**: The browser-native key-value storage API used to persist transaction data
- **Validator**: The client-side logic that checks whether form inputs meet required conditions
- **Category_Manager**: The component responsible for managing default and custom categories
- **Summary_View**: The UI component displaying a monthly breakdown of transactions
- **Theme_Toggle**: The UI control that switches between dark and light display modes

---

## Requirements

### Requirement 1: Transaction Input

**User Story:** As a user, I want to fill in a form with an item name, amount, and category so that I can record a new expense transaction.

#### Acceptance Criteria

1. THE Input_Form SHALL display three input fields: item name (text, max 100 characters), amount (number, positive decimal up to 2 decimal places, max value 999,999,999.99), and category (dropdown).
2. THE Input_Form SHALL include a submit button labeled "Add".
3. WHEN the user submits the Input_Form with all fields filled and a valid positive number in the amount field, THE App SHALL add the transaction to the Transaction_List and persist it to LocalStorage.
4. WHEN the user submits the Input_Form with one or more empty or whitespace-only fields, THE Validator SHALL display an inline error message adjacent to each offending field identifying the missing field(s) and prevent submission.
5. WHEN the user submits the Input_Form with a non-positive, non-numeric, or out-of-range value in the amount field, THE Validator SHALL display an inline error message adjacent to the amount field and prevent submission.
6. WHEN a transaction is successfully added, THE Input_Form SHALL clear all fields, reset the category dropdown to its first default option, and remove any previously displayed validation error messages.
7. IF LocalStorage throws an error when attempting to persist a transaction, THE App SHALL display an inline warning indicating the transaction could not be saved and SHALL NOT add it to the Transaction_List.

---

### Requirement 2: Transaction List

**User Story:** As a user, I want to see all my recorded transactions in a scrollable list so that I can review my expense history.

#### Acceptance Criteria

1. THE Transaction_List SHALL display all persisted transactions, each showing item name (max 100 characters), amount formatted to 2 decimal places with a currency symbol, and category label.
2. IF the total height of transaction entries exceeds the visible container height, THE Transaction_List SHALL be vertically scrollable via standard scroll input (mouse wheel, touch swipe, scrollbar drag).
3. WHEN the App is loaded, THE Transaction_List SHALL render all transactions previously saved in LocalStorage in the order they were recorded (most recent first).
4. WHEN the user clicks the delete control on a transaction entry, THE App SHALL remove that transaction from the Transaction_List and from LocalStorage within 300 milliseconds.
5. WHILE the Transaction_List contains no transactions, THE App SHALL display a non-interactive placeholder message reading "No expenses recorded yet." in place of the list.
6. IF LocalStorage cannot be read on load, THE Transaction_List SHALL render with an empty state and display a persistent warning banner indicating that previously saved data is unavailable.

---

### Requirement 3: Total Balance Display

**User Story:** As a user, I want to see the total sum of all my expenses at the top of the page so that I can know my overall spending at a glance.

#### Acceptance Criteria

1. THE Balance_Display SHALL show the net sum of all transaction amounts formatted as a currency symbol followed by a value rounded to 2 decimal places (e.g., $1,234.56), positioned at the top of the page.
2. WHEN a transaction is added, THE Balance_Display SHALL update to reflect the new total without requiring a page reload.
3. WHEN a transaction is deleted, THE Balance_Display SHALL update to reflect the new total without requiring a page reload.
4. WHILE the Transaction_List contains no transactions, THE Balance_Display SHALL display a value of zero (e.g., $0.00).
5. WHEN a transaction is edited, THE Balance_Display SHALL update to reflect the revised total without requiring a page reload.

---

### Requirement 4: Spending Distribution Chart

**User Story:** As a user, I want to see a pie chart of my spending by category so that I can understand where my money is going.

#### Acceptance Criteria

1. THE Chart SHALL render as a pie chart where each slice represents a category's percentage share of total spending, calculated as (category total / grand total) × 100.
2. WHEN a transaction is added, THE Chart SHALL update automatically to reflect the new spending distribution within 300 milliseconds.
3. WHEN a transaction is deleted, THE Chart SHALL update automatically to reflect the revised spending distribution within 300 milliseconds.
4. WHEN the App is loaded, THE Chart SHALL render based on the transactions currently stored in LocalStorage.
5. WHILE the Transaction_List contains no transactions, THE Chart SHALL display a message reading "No data to display" in place of a pie chart.
6. THE Chart SHALL assign a distinct color to each category; when the number of categories exceeds 10, colors may be reused but no two adjacent slices shall share the same color.
7. THE Chart SHALL exclude any category with a total spending of zero from the pie chart render.

---

### Requirement 5: Data Persistence

**User Story:** As a user, I want my transactions to be saved between browser sessions so that I do not lose my expense history when I close the tab.

#### Acceptance Criteria

1. WHEN a transaction is added, THE App SHALL write the updated transaction list to LocalStorage under a fixed key before the add operation is reflected in the UI.
2. WHEN a transaction is deleted, THE App SHALL write the updated transaction list to LocalStorage under the same fixed key before the delete operation is reflected in the UI.
3. WHEN the App is loaded, THE App SHALL read and restore all transactions from LocalStorage before rendering the Transaction_List, Balance_Display, and Chart.
4. IF LocalStorage is unavailable or throws an error during a read or write operation, THE App SHALL display a non-blocking warning banner informing the user that data cannot be saved, and SHALL render the UI using an empty transaction list as a fallback.

---

### Requirement 6: Default Categories

**User Story:** As a user, I want a set of predefined categories available by default so that I can start recording expenses immediately without setup.

#### Acceptance Criteria

1. WHEN the application initializes, THE Input_Form SHALL include exactly the categories Food, Transport, and Fun as selectable options in the category dropdown.
2. THE Category_Manager SHALL treat default categories (Food, Transport, and Fun) as non-deletable, such that they cannot be removed by the user.
3. WHILE custom categories have been added, THE Input_Form SHALL display both the default categories (Food, Transport, and Fun) and all custom categories as selectable options in the category dropdown.

---

### Requirement 7: Custom Categories (Optional Feature)

**User Story:** As a user, I want to add my own expense categories so that I can organize spending beyond the default options.

#### Acceptance Criteria

1. WHERE custom categories are supported, THE Category_Manager SHALL provide a dedicated text input and submit control for the user to enter and add a new category name.
2. WHERE custom categories are supported, WHEN the user submits a new category name that is non-empty, contains at most 50 characters, and does not duplicate an existing category (comparison is case-insensitive), THE Category_Manager SHALL add it to the category dropdown immediately.
3. WHERE custom categories are supported, IF the user submits an empty, whitespace-only, duplicate (case-insensitive), or over-50-character category name, THE Validator SHALL display an inline error adjacent to the category input, retain the entered text in the input field, and prevent the addition; additionally, the total number of custom categories SHALL NOT exceed 50.
4. WHERE custom categories are supported, WHEN a custom category is successfully added, THE App SHALL write the updated category list to LocalStorage.
5. WHERE custom categories are supported, WHEN the App is loaded, THE App SHALL read and restore all custom categories from LocalStorage before rendering the category dropdown.
6. WHERE custom categories are supported, IF LocalStorage is unavailable or throws an error when reading or writing custom categories, THE App SHALL display a non-blocking warning and fall back to displaying only the default categories.

---

### Requirement 8: Monthly Summary View (Optional Feature)

**User Story:** As a user, I want to filter and view my transactions by month so that I can review my spending on a monthly basis.

#### Acceptance Criteria

1. WHERE monthly summary is supported, THE Summary_View SHALL display a month-and-year picker control (e.g., a `<select>` or `<input type="month">`) allowing the user to select any calendar month for which at least one transaction exists, defaulting to the current calendar month on initial render.
2. WHERE monthly summary is supported, WHEN the user selects a month and year using the picker control, THE Summary_View SHALL display only transactions whose recorded timestamp falls within that calendar month (from the first millisecond of the first day to the last millisecond of the last day, in the user's local timezone) within 300 milliseconds of selection.
3. WHERE monthly summary is supported, THE Summary_View SHALL display the total spending for the selected month as a currency-formatted value (e.g., $1,234.56), recalculated each time the selected month changes.
4. WHERE monthly summary is supported, WHEN the user selects a month and year, THE Chart SHALL update to reflect only the spending distribution of transactions within that selected calendar month within 300 milliseconds of selection.
5. WHERE monthly summary is supported, WHILE no transactions exist for the selected month, THE Summary_View SHALL display the placeholder message "No expenses for this month." and THE Chart SHALL display its standard empty state message "No data to display".

---

### Requirement 9: Transaction Sorting (Optional Feature)

**User Story:** As a user, I want to sort my transactions by amount or category so that I can find and compare entries easily.

#### Acceptance Criteria

1. WHERE sorting is supported, THE Transaction_List SHALL provide a sort control with the following explicit options: Amount (High to Low) as the default sort, Amount (Low to High), and Category (A–Z); the default sort SHALL be applied on initial render and after any navigation away from and back to the list view.
2. WHERE sorting is supported, WHEN the user selects a sort option, THE Transaction_List SHALL re-render in the specified order within 300 milliseconds without modifying the underlying stored data; for Amount sorts, transactions with equal amounts SHALL be ordered by recorded date descending (most recent first) as a tie-breaker; for Category sort, transactions with no assigned category SHALL be listed last.
3. WHERE sorting is supported, WHEN the user navigates away from the Transaction_List view and returns, THE Transaction_List SHALL reset to the default sort order (Amount High to Low).

---

### Requirement 10: Budget Limit Highlighting (Optional Feature)

**User Story:** As a user, I want to set a spending limit per category so that I can be warned when I exceed my budget.

#### Acceptance Criteria

1. WHERE budget limits are supported, THE App SHALL provide a numeric input control per category allowing the user to enter a spending limit in the range 0.01 to 999,999,999.99; WHEN the user submits an out-of-range, non-numeric, or empty value, THE Validator SHALL display an inline error and prevent the limit from being set.
2. WHERE budget limits are supported, WHILE a category's total spending exceeds its defined limit, THE Transaction_List SHALL apply a distinct visual indicator (e.g., a colored border or background) to all transaction entries belonging to that category; WHEN the category's total spending drops back to or below the limit (e.g., after a deletion), THE Transaction_List SHALL remove the visual indicator from those entries within 300 milliseconds.
3. WHERE budget limits are supported, WHEN a spending limit is set or updated for a category, THE App SHALL write the updated limits map to LocalStorage; WHEN the App is loaded, THE App SHALL read and restore all category limits from LocalStorage; IF the stored data for a category limit is missing or corrupt, THE App SHALL default to no limit for that category.

---

### Requirement 11: Dark/Light Mode Toggle (Optional Feature)

**User Story:** As a user, I want to switch between dark and light display modes so that I can use the app comfortably in different lighting conditions.

#### Acceptance Criteria

1. WHERE dark/light mode is supported, THE Theme_Toggle SHALL provide a visible control labeled with the current active mode and the mode it will switch to (e.g., "Switch to Dark Mode" when light mode is active), so that the control's effect is unambiguous without relying on icon-only affordance.
2. WHERE dark/light mode is supported, WHEN the user activates the Theme_Toggle, THE App SHALL apply the selected theme to all Glossary-defined UI components (Input_Form, Transaction_List, Balance_Display, Chart, Category_Manager, Summary_View, Theme_Toggle) within 300 milliseconds, with no component remaining in the previous theme's visual state.
3. WHERE dark/light mode is supported, WHEN the user activates the Theme_Toggle, THE App SHALL write the selected theme preference to LocalStorage.
4. WHERE dark/light mode is supported, WHEN the App is loaded, THE App SHALL read the theme preference from LocalStorage and apply it before rendering any UI component; IF no preference is stored, THE App SHALL default to light mode.
5. WHERE dark/light mode is supported, IF LocalStorage is unavailable or throws an error when reading or writing the theme preference, THE App SHALL fall back to light mode and continue operating without blocking the user.

---

### Requirement 12: Performance and Responsiveness

**User Story:** As a user, I want the app to load quickly and respond to interactions without noticeable lag so that my workflow is not disrupted.

#### Acceptance Criteria

1. THE App SHALL render the initial view, including the Transaction_List, Balance_Display, and Chart, within 2 seconds in the two most recent major versions of Chrome, Firefox, Safari, and Edge when all static assets are already present in the browser cache.
2. WHEN the user adds or deletes a transaction, THE App SHALL update the Transaction_List, Balance_Display, and Chart within 300 milliseconds.
3. THE App SHALL remain fully operable (all interactive controls respond to user input) on viewport widths between 320px and 1920px.
4. THE App SHALL render without horizontal overflow, element overlap, or content clipping on viewport widths between 320px and 1920px.

---

### Requirement 13: Technical Constraints

**User Story:** As a developer, I want the app to be built with only HTML, CSS, and Vanilla JavaScript so that it has no build dependencies and can run as a standalone file or browser extension.

#### Acceptance Criteria

1. THE App SHALL be implemented using only HTML, CSS, and Vanilla JavaScript with no front-end frameworks, transpilers, preprocessors, or bundlers required.
2. THE App SHALL include exactly one CSS file and exactly one JavaScript file, each in their respective single-purpose directories.
3. THE App SHALL be openable directly in a browser by loading the HTML file from the local filesystem (file:// protocol) without requiring a local development server or build step.
4. THE App SHALL load without JavaScript console errors, missing-resource failures, or CORS errors, and all defined UI components SHALL render in the latest stable versions of Chrome, Firefox, Edge, and Safari.
5. THE App SHALL use the browser LocalStorage API as the sole data persistence mechanism.
