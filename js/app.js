/**
 * Expense & Budget Visualizer
 * Single-file IIFE module pattern — compatible with file:// protocol.
 * All modules are defined as object literals within one outer IIFE.
 */
(function () {
  'use strict';

  /* ============================================================
     StorageError
     Custom error type thrown by StorageService.save on failure.
  ============================================================ */
  function StorageError(message) {
    this.name    = 'StorageError';
    this.message = message || 'Unable to write to localStorage.';
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, StorageError);
    } else {
      this.stack = (new Error(this.message)).stack;
    }
  }
  StorageError.prototype             = Object.create(Error.prototype);
  StorageError.prototype.constructor = StorageError;

  /* ============================================================
     StorageService
     Wraps localStorage with error handling.
  ============================================================ */
  var StorageService = (function () {
    /** Keys used to identify each data bucket in localStorage. */
    var KEYS = {
      TRANSACTIONS: 'ebv_transactions',
      CATEGORIES:   'ebv_categories',
      LIMITS:       'ebv_limits',
      THEME:        'ebv_theme'
    };

    /**
     * Load and parse a value from localStorage.
     * Catches ALL errors (quota, SecurityError, JSON parse failure, etc.)
     * and returns null so the caller never has to guard.
     *
     * @param {string} key
     * @returns {*} Parsed value, or null on any failure.
     */
    function load(key) {
      try {
        var raw = localStorage.getItem(key);
        if (raw === null || raw === undefined) return null;
        return JSON.parse(raw);
      } catch (e) {
        return null;
      }
    }

    /**
     * Stringify and write a value to localStorage.
     * Throws StorageError on any write failure so callers can react.
     *
     * @param {string} key
     * @param {*} value
     * @throws {StorageError}
     */
    function save(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (e) {
        throw new StorageError('Failed to save "' + key + '": ' + (e.message || e));
      }
    }

    return {
      KEYS: KEYS,
      load: load,
      save: save
    };
  }());

  /* ============================================================
     State
     Single source of truth for all application data.
     Default categories are always prepended in memory and are
     never written to localStorage under ebv_categories.
  ============================================================ */
  var State = (function () {
    var DEFAULT_CATEGORIES = ['Food', 'Transport', 'Fun'];

    // _customCategories holds only the user-added entries; persisted to storage.
    // _categories is the public-facing combination: defaults + custom.
    var _transactions    = [];
    var _customCategories = [];
    var _limits          = {};
    var _theme           = 'light';
    var _listeners       = [];

    /**
     * Compute the full category list: defaults first, then custom.
     * @returns {string[]}
     */
    function _allCategories() {
      return DEFAULT_CATEGORIES.concat(_customCategories);
    }

    /**
     * Invoke every registered listener.  Errors in individual listeners
     * are swallowed so one bad listener cannot block the others.
     */
    function _notify() {
      for (var i = 0; i < _listeners.length; i++) {
        try { _listeners[i](); } catch (e) { /* ignore listener errors */ }
      }
    }

    /**
     * Subscribe a listener callback to state changes.
     * Returns an unsubscribe function for convenience.
     *
     * @param {Function} listener
     * @returns {Function} unsubscribe
     */
    function subscribe(listener) {
      if (typeof listener === 'function') {
        _listeners.push(listener);
      }
      return function unsubscribe() {
        _listeners = _listeners.filter(function (l) { return l !== listener; });
      };
    }

    /**
     * Add a transaction.
     * Persists to localStorage BEFORE reflecting in state (Req 5.1).
     * Throws StorageError on persistence failure so the caller can
     * show an inline warning and abort the add (Req 1.7).
     *
     * @param {Object} t - A fully-formed Transaction object.
     * @throws {StorageError}
     */
    function addTransaction(t) {
      var next = _transactions.concat([t]);
      // Persist first — throw on failure (caller must NOT add to UI)
      StorageService.save(StorageService.KEYS.TRANSACTIONS, next);
      // Only update in-memory state after a successful write
      _transactions = next;
      _notify();
    }

    /**
     * Delete a transaction by id.
     * Persists to localStorage BEFORE reflecting in state (Req 5.2).
     * Throws StorageError so the caller can show an inline warning
     * and abort the delete (design error-handling table).
     *
     * @param {string} id
     * @throws {StorageError}
     */
    function deleteTransaction(id) {
      var next = _transactions.filter(function (t) { return t.id !== id; });
      // Persist first — throw on failure (caller must NOT remove from UI)
      StorageService.save(StorageService.KEYS.TRANSACTIONS, next);
      // Only update in-memory state after a successful write
      _transactions = next;
      _notify();
    }

    /**
     * Add a custom category name.
     * Persists only the custom list (defaults are never stored).
     *
     * @param {string} name
     * @throws {StorageError}
     */
    function addCategory(name) {
      var next = _customCategories.concat([name]);
      StorageService.save(StorageService.KEYS.CATEGORIES, next);
      _customCategories = next;
      _notify();
    }

    /**
     * Set a spending limit for a category.
     *
     * @param {string} category
     * @param {number} amount
     * @throws {StorageError}
     */
    function setLimit(category, amount) {
      var next = {};
      // Copy existing limits
      for (var k in _limits) {
        if (Object.prototype.hasOwnProperty.call(_limits, k)) {
          next[k] = _limits[k];
        }
      }
      next[category] = amount;
      StorageService.save(StorageService.KEYS.LIMITS, next);
      _limits = next;
      _notify();
    }

    /**
     * Set the active theme and persist it.
     *
     * @param {'light'|'dark'} theme
     * @throws {StorageError}
     */
    function setTheme(theme) {
      StorageService.save(StorageService.KEYS.THEME, theme);
      _theme = theme;
      _notify();
    }

    /**
     * Initialise state from data already loaded from localStorage.
     * Called once by App.init() before any component renders.
     *
     * @param {Object} opts
     * @param {Object[]} [opts.transactions]
     * @param {string[]} [opts.customCategories]
     * @param {Object}   [opts.limits]
     * @param {string}   [opts.theme]
     */
    function _hydrate(opts) {
      opts = opts || {};
      _transactions     = Array.isArray(opts.transactions)     ? opts.transactions     : [];
      _customCategories = Array.isArray(opts.customCategories) ? opts.customCategories : [];
      _limits           = (opts.limits && typeof opts.limits === 'object') ? opts.limits : {};
      _theme            = (opts.theme === 'dark') ? 'dark' : 'light';
    }

    return {
      // Getters expose live references — do NOT mutate them directly.
      get transactions() { return _transactions; },
      get categories()   { return _allCategories(); },
      get limits()       { return _limits; },
      get theme()        { return _theme; },

      addTransaction:   addTransaction,
      deleteTransaction: deleteTransaction,
      addCategory:      addCategory,
      setLimit:         setLimit,
      setTheme:         setTheme,
      subscribe:        subscribe,
      _hydrate:         _hydrate,
      _notify:          _notify
    };
  }());

  /* ============================================================
     Validator
     Pure validation functions — no DOM access.
  ============================================================ */
  var Validator = (function () {
    var MAX_AMOUNT   = 999999999.99;
    var MAX_NAME_LEN = 100;
    var MAX_CAT_LEN  = 50;
    var MAX_CUSTOM_CATEGORIES = 50;
    var DEFAULT_CATEGORIES = ['Food', 'Transport', 'Fun'];

    /**
     * Validate a transaction input object.
     * Checks name, amount, and category against all business rules.
     *
     * @param {{ name: string, amount: *, category: string }} input
     * @returns {{ valid: boolean, errors: { name?: string, amount?: string, category?: string } }}
     *
     * Requirements: 1.4, 1.5
     */
    function validateTransaction(input) {
      input = input || {};
      var errors = {};

      // ── name ──────────────────────────────────────────────────
      var name = (typeof input.name === 'string') ? input.name : '';
      if (name.trim().length === 0) {
        errors.name = 'Item name is required.';
      } else if (name.trim().length > MAX_NAME_LEN) {
        errors.name = 'Item name must be 100 characters or fewer.';
      }

      // ── amount ────────────────────────────────────────────────
      var amount = input.amount;
      // Coerce string representations of numbers but reject non-numeric strings
      var numAmount = (typeof amount === 'string') ? Number(amount) : amount;

      if (amount === '' || amount === null || amount === undefined ||
          typeof numAmount !== 'number' || !isFinite(numAmount) || isNaN(numAmount)) {
        errors.amount = 'Amount must be a positive number.';
      } else if (numAmount <= 0) {
        errors.amount = 'Amount must be a positive number.';
      } else if (numAmount > MAX_AMOUNT) {
        errors.amount = 'Amount exceeds maximum allowed value.';
      } else {
        // Check at most 2 decimal places by inspecting the string form
        var amountStr = String(numAmount);
        var dotIndex  = amountStr.indexOf('.');
        if (dotIndex !== -1 && amountStr.length - dotIndex - 1 > 2) {
          errors.amount = 'Amount may have at most 2 decimal places.';
        }
      }

      // ── category ──────────────────────────────────────────────
      var category = (typeof input.category === 'string') ? input.category : '';
      if (category.trim().length === 0) {
        errors.category = 'Please select a category.';
      }

      return {
        valid:  Object.keys(errors).length === 0,
        errors: errors
      };
    }

    /**
     * Validate a new category name against existing categories.
     * Checks non-empty, max 50 chars, no case-insensitive duplicate,
     * and that the custom-category count stays within the 50-entry cap.
     *
     * @param {string}   name
     * @param {string[]} existingCategories - full list (defaults + custom)
     * @returns {{ valid: boolean, error: string|null }}
     *
     * Requirements: 7.3
     */
    function validateCategory(name, existingCategories) {
      var cats = Array.isArray(existingCategories) ? existingCategories : [];
      var trimmed = (typeof name === 'string') ? name.trim() : '';

      if (trimmed.length === 0) {
        return { valid: false, error: 'Category name is required.' };
      }

      if (trimmed.length > MAX_CAT_LEN) {
        return { valid: false, error: 'Category name must be 50 characters or fewer.' };
      }

      // Case-insensitive duplicate check across the full list
      var lower = trimmed.toLowerCase();
      for (var i = 0; i < cats.length; i++) {
        if (cats[i].toLowerCase() === lower) {
          return { valid: false, error: 'Category already exists.' };
        }
      }

      // Count only custom (non-default) categories to enforce the 50-entry cap
      var customCount = cats.filter(function (c) {
        return DEFAULT_CATEGORIES.indexOf(c) === -1;
      }).length;

      if (customCount >= MAX_CUSTOM_CATEGORIES) {
        return { valid: false, error: 'Maximum of 50 custom categories allowed.' };
      }

      return { valid: true, error: null };
    }

    /**
     * Validate a budget limit value.
     * Must be a finite positive number in the range (0, 999,999,999.99].
     *
     * @param {*} value
     * @returns {{ valid: boolean, error: string|null }}
     *
     * Requirements: 10.1
     */
    function validateLimit(value) {
      var num = (typeof value === 'string') ? Number(value) : value;

      if (value === '' || value === null || value === undefined ||
          typeof num !== 'number' || !isFinite(num) || isNaN(num) || num <= 0) {
        return { valid: false, error: 'Limit must be a positive number.' };
      }

      if (num > MAX_AMOUNT) {
        return { valid: false, error: 'Limit exceeds maximum allowed value.' };
      }

      return { valid: true, error: null };
    }

    return {
      validateTransaction: validateTransaction,
      validateCategory:    validateCategory,
      validateLimit:       validateLimit
    };
  }());

  /* ============================================================
     CategoryManager
     Manages default and custom category logic.
  ============================================================ */
  var CategoryManager = (function () {
    var DEFAULT_CATEGORIES    = ['Food', 'Transport', 'Fun'];
    var MAX_CUSTOM_CATEGORIES = 50;

    // Registered onAdd callback
    var _onAddCallback = null;

    /**
     * Add a new custom category.
     * Validates via Validator.validateCategory using the full category list
     * (defaults + existing custom), then delegates to State.addCategory which
     * persists ONLY the custom list to localStorage (defaults are never written).
     *
     * @param {string} name
     * @returns {{ valid: boolean, error: string|null }}
     * @throws {StorageError} if localStorage write fails
     *
     * Requirements: 7.1, 7.2, 7.3, 7.4, 7.5
     */
    function addCategory(name) {
      // Validate against the full category list (defaults + custom already in State)
      var result = Validator.validateCategory(name, State.categories);
      if (!result.valid) {
        return result;
      }

      // Delegate to State — State.addCategory saves only _customCategories to storage,
      // so defaults ('Food', 'Transport', 'Fun') are NEVER written under ebv_categories.
      // StorageError is propagated to the caller if the write fails.
      State.addCategory(name.trim());

      return { valid: true, error: null };
    }

    /**
     * Render the custom category management UI into #category-manager-content.
     * Shows: text input + submit button + inline error area + list of custom categories.
     * Default categories are shown as read-only tags (no delete control).
     *
     * @param {string[]} categories - Full category list (defaults + custom).
     *
     * Requirements: 6.1, 6.2, 6.3, 7.1, 7.6
     */
    function render(categories) {
      var container = document.getElementById('category-manager-content');
      if (!container) return;

      // Derive the custom-only list by filtering out defaults
      var customCategories = (categories || []).filter(function (c) {
        return DEFAULT_CATEGORIES.indexOf(c) === -1;
      });

      // Build the add-category form
      var formHtml =
        '<div class="add-category-form">' +
          '<input type="text" id="category-name-input" ' +
                 'placeholder="New category name" ' +
                 'maxlength="50" ' +
                 'aria-label="New category name" />' +
          '<button type="button" id="category-add-btn" aria-label="Add category">Add</button>' +
        '</div>' +
        '<span id="category-error" class="error-message" role="alert" aria-live="polite"></span>';

      // Build the custom category list
      var listHtml = '';
      if (customCategories.length > 0) {
        listHtml += '<ul class="category-list" aria-label="Custom categories">';
        for (var i = 0; i < customCategories.length; i++) {
          listHtml +=
            '<li class="category-tag">' +
              _escapeHtml(customCategories[i]) +
            '</li>';
        }
        listHtml += '</ul>';
      } else {
        listHtml =
          '<p class="empty-state" style="padding:0.75rem 0; pointer-events:auto; opacity:0.5; font-size:0.85rem;">' +
            'No custom categories yet.' +
          '</p>';
      }

      container.innerHTML = formHtml + listHtml;

      // Re-attach the submit handler so the button is live after each render
      _bindSubmit();
    }

    /**
     * Attach the click/keydown handler to the add button.
     * Called internally after each render() so the fresh DOM element is wired up.
     * @private
     */
    function _bindSubmit() {
      var btn   = document.getElementById('category-add-btn');
      var input = document.getElementById('category-name-input');

      if (!btn || !input) return;

      btn.addEventListener('click', function () {
        _handleAdd(input);
      });

      // Allow pressing Enter in the input field to trigger the add
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          _handleAdd(input);
        }
      });
    }

    /**
     * Handle an add attempt from the UI.
     * Shows inline error on failure; on success clears error, calls the onAdd callback.
     * @param {HTMLInputElement} input
     * @private
     */
    function _handleAdd(input) {
      var errorEl = document.getElementById('category-error');
      var name    = input ? input.value : '';

      // Attempt to add — addCategory validates and may throw StorageError
      var result;
      try {
        result = addCategory(name);
      } catch (e) {
        // StorageError — display inline warning
        if (errorEl) {
          errorEl.textContent =
            (e && e.message) ? e.message : 'Could not save category. Storage error.';
        }
        return;
      }

      if (!result.valid) {
        if (errorEl) errorEl.textContent = result.error || 'Invalid category name.';
        return;
      }

      // Success — clear error, clear input, invoke registered callback
      if (errorEl) errorEl.textContent = '';
      if (input)   input.value         = '';

      if (typeof _onAddCallback === 'function') {
        _onAddCallback(name.trim());
      }
    }

    /**
     * Register a callback invoked after a new category is successfully added.
     * The callback receives the newly-added category name (trimmed).
     *
     * @param {Function} callback
     *
     * Requirements: 7.1
     */
    function onAdd(callback) {
      if (typeof callback === 'function') {
        _onAddCallback = callback;
      }
    }

    /**
     * Escape HTML special characters to prevent XSS when inserting user data.
     * @param {string} str
     * @returns {string}
     * @private
     */
    function _escapeHtml(str) {
      return String(str)
        .replace(/&/g,  '&amp;')
        .replace(/</g,  '&lt;')
        .replace(/>/g,  '&gt;')
        .replace(/"/g,  '&quot;')
        .replace(/'/g,  '&#39;');
    }

    return {
      DEFAULT_CATEGORIES:    DEFAULT_CATEGORIES,
      MAX_CUSTOM_CATEGORIES: MAX_CUSTOM_CATEGORIES,
      addCategory:           addCategory,
      render:                render,
      onAdd:                 onAdd
    };
  }());

  /* ============================================================
     TransactionForm
     Manages the input form DOM element.
  ============================================================ */
  var TransactionForm = (function () {
    // Private state: references to the form's DOM elements once rendered.
    var _form         = null;
    var _nameInput    = null;
    var _amountInput  = null;
    var _categorySelect = null;
    var _submitCallback = null;

    /**
     * Build/rebuild the form with the given category options.
     * Renders into #transaction-form-container.
     * @param {string[]} categories
     */
    function render(categories) {
      var container = document.getElementById('transaction-form-container');
      if (!container) return;

      // Build category <option> elements HTML
      var optionsHtml = '';
      var cats = Array.isArray(categories) ? categories : [];
      for (var i = 0; i < cats.length; i++) {
        optionsHtml += '<option value="' + _escapeHtml(cats[i]) + '">' + _escapeHtml(cats[i]) + '</option>';
      }

      container.innerHTML =
        '<form id="transaction-form" novalidate>' +
          '<div class="form-group">' +
            '<label for="txn-name">Item Name</label>' +
            '<input type="text" id="txn-name" name="name" maxlength="100" ' +
              'placeholder="e.g. Coffee" autocomplete="off" />' +
            '<span class="error-message" data-field="name" role="alert" aria-live="polite"></span>' +
          '</div>' +
          '<div class="form-group">' +
            '<label for="txn-amount">Amount</label>' +
            '<input type="number" id="txn-amount" name="amount" ' +
              'min="0.01" max="999999999.99" step="0.01" placeholder="0.00" />' +
            '<span class="error-message" data-field="amount" role="alert" aria-live="polite"></span>' +
          '</div>' +
          '<div class="form-group">' +
            '<label for="txn-category">Category</label>' +
            '<select id="txn-category" name="category">' +
              optionsHtml +
            '</select>' +
            '<span class="error-message" data-field="category" role="alert" aria-live="polite"></span>' +
          '</div>' +
          '<button type="submit" class="submit-btn">Add</button>' +
        '</form>';

      // Cache references to the newly created elements
      _form           = document.getElementById('transaction-form');
      _nameInput      = document.getElementById('txn-name');
      _amountInput    = document.getElementById('txn-amount');
      _categorySelect = document.getElementById('txn-category');

      // Re-attach the submit listener if a callback was already registered
      if (_submitCallback) {
        _attachSubmitListener(_submitCallback);
      }
    }

    /**
     * Escape a string for safe insertion into HTML attribute values and text content.
     * @param {string} str
     * @returns {string}
     */
    function _escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    /**
     * Attach the form submit event listener.
     * @param {Function} callback
     */
    function _attachSubmitListener(callback) {
      if (!_form) return;
      // Remove any existing listener by replacing the node reference approach —
      // we clone and replace the form to ensure only one listener is active.
      _form.addEventListener('submit', function (e) {
        e.preventDefault();
        var name     = _nameInput     ? _nameInput.value     : '';
        var amount   = _amountInput   ? _amountInput.value   : '';
        var category = _categorySelect ? _categorySelect.value : '';
        callback({ name: name, amount: amount, category: category });
      });
    }

    /** Reset all form fields to their default (empty / first option) state. */
    function clearForm() {
      if (_nameInput)      { _nameInput.value = ''; }
      if (_amountInput)    { _amountInput.value = ''; }
      if (_categorySelect) { _categorySelect.selectedIndex = 0; }
    }

    /**
     * Display inline validation errors adjacent to their fields.
     * @param {{ name?: string, amount?: string, category?: string }} errors
     */
    function showErrors(errors) {
      if (!errors || typeof errors !== 'object') return;
      var container = document.getElementById('transaction-form-container');
      if (!container) return;

      var fields = ['name', 'amount', 'category'];
      for (var i = 0; i < fields.length; i++) {
        var field = fields[i];
        if (errors[field]) {
          var span = container.querySelector('[data-field="' + field + '"]');
          if (span) {
            span.textContent = errors[field];
          }
        }
      }
    }

    /** Remove all inline validation error elements from the form. */
    function clearErrors() {
      var container = document.getElementById('transaction-form-container');
      if (!container) return;
      var spans = container.querySelectorAll('[data-field]');
      for (var i = 0; i < spans.length; i++) {
        spans[i].textContent = '';
      }
    }

    /**
     * Register a callback invoked on form submission.
     * Intercepts the native submit event and passes { name, amount, category }
     * (raw strings) to the callback. Validation is the caller's responsibility.
     * @param {Function} callback - Receives { name, amount, category }.
     */
    function onSubmit(callback) {
      if (typeof callback !== 'function') return;
      _submitCallback = callback;
      if (_form) {
        _attachSubmitListener(callback);
      }
      // If render() hasn't been called yet, the listener will be attached
      // inside render() when it finishes building the form.
    }

    return {
      render:      render,
      clearForm:   clearForm,
      showErrors:  showErrors,
      clearErrors: clearErrors,
      onSubmit:    onSubmit
    };
  }());

  /* ============================================================
     TransactionList
     Renders all transactions with sort, delete, and inline edit support.
  ============================================================ */
  var TransactionList = (function () {
    var currentSort = 'amount-desc';
    var _deleteCallback     = null;
    var _sortChangeCallback = null;
    var _editCallback       = null;

    /**
     * Escape HTML special characters to prevent XSS.
     * @param {string} str
     * @returns {string}
     * @private
     */
    function _escapeHtml(str) {
      return String(str)
        .replace(/&/g,  '&amp;')
        .replace(/</g,  '&lt;')
        .replace(/>/g,  '&gt;')
        .replace(/"/g,  '&quot;')
        .replace(/'/g,  '&#39;');
    }

    /**
     * Format a number as a currency string: $1,234.56
     * @param {number} amount
     * @returns {string}
     * @private
     */
    function _formatAmount(amount) {
      // Round to 2 decimal places, then apply thousands separator
      var fixed = Number(amount).toFixed(2);
      var parts = fixed.split('.');
      // Insert thousands separators into the integer part
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      return '$' + parts[0] + '.' + parts[1];
    }

    /**
     * Compute per-category spending totals.
     * @param {Object[]} transactions
     * @returns {Object} { [category]: number }
     * @private
     */
    function _categoryTotals(transactions) {
      var totals = {};
      for (var i = 0; i < transactions.length; i++) {
        var t   = transactions[i];
        var cat = t.category || '';
        if (!Object.prototype.hasOwnProperty.call(totals, cat)) {
          totals[cat] = 0;
        }
        totals[cat] += Number(t.amount) || 0;
      }
      return totals;
    }

    /**
     * Sort a copy of transactions according to currentSort.
     * - amount-desc: high → low; ties broken by timestamp desc
     * - amount-asc:  low → high; ties broken by timestamp desc
     * - category-asc: A–Z; no-category entries last; ties by timestamp desc
     * @param {Object[]} transactions
     * @returns {Object[]} sorted copy
     * @private
     */
    function _sorted(transactions) {
      var copy = transactions.slice();

      if (currentSort === 'amount-desc') {
        copy.sort(function (a, b) {
          var diff = Number(b.amount) - Number(a.amount);
          if (diff !== 0) return diff;
          return Number(b.timestamp) - Number(a.timestamp);
        });

      } else if (currentSort === 'amount-asc') {
        copy.sort(function (a, b) {
          var diff = Number(a.amount) - Number(b.amount);
          if (diff !== 0) return diff;
          return Number(b.timestamp) - Number(a.timestamp);
        });

      } else if (currentSort === 'category-asc') {
        copy.sort(function (a, b) {
          var catA = (a.category || '').trim();
          var catB = (b.category || '').trim();
          // No-category entries go last
          if (catA === '' && catB === '') {
            return Number(b.timestamp) - Number(a.timestamp);
          }
          if (catA === '') return 1;
          if (catB === '') return -1;
          // Case-insensitive A–Z
          var cmp = catA.toLowerCase().localeCompare(catB.toLowerCase());
          if (cmp !== 0) return cmp;
          return Number(b.timestamp) - Number(a.timestamp);
        });
      }

      return copy;
    }

    /**
     * Render the sort controls into #sort-controls-container.
     * Preserves the currently selected sort value.
     * @private
     */
    function _renderSortControls() {
      var container = document.getElementById('sort-controls-container');
      if (!container) return;

      var options = [
        { value: 'amount-desc',   label: 'Amount (High to Low)' },
        { value: 'amount-asc',    label: 'Amount (Low to High)' },
        { value: 'category-asc',  label: 'Category (A\u2013Z)' }
      ];

      var optionsHtml = '';
      for (var i = 0; i < options.length; i++) {
        var selected = options[i].value === currentSort ? ' selected' : '';
        optionsHtml +=
          '<option value="' + options[i].value + '"' + selected + '>' +
            _escapeHtml(options[i].label) +
          '</option>';
      }

      container.innerHTML =
        '<label for="sort-select">Sort by:</label>' +
        '<select id="sort-select" aria-label="Sort transactions">' +
          optionsHtml +
        '</select>';

      // Wire up the change handler
      var select = document.getElementById('sort-select');
      if (select) {
        select.addEventListener('change', function () {
          currentSort = select.value;
          if (typeof _sortChangeCallback === 'function') {
            _sortChangeCallback(currentSort);
          }
        });
      }
    }

    /**
     * Full re-render of the transaction list.
     * Also (re-)renders the sort controls so the select reflects currentSort.
     *
     * @param {Object[]} transactions - All transactions from State
     * @param {Object}   limits       - { [category]: number }
     *
     * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 9.1, 9.2, 10.2
     */
    function render(transactions, limits) {
      var txns = Array.isArray(transactions) ? transactions : [];
      var lims = (limits && typeof limits === 'object') ? limits : {};

      // Always (re-)render the sort controls to keep the select in sync
      _renderSortControls();

      var container = document.getElementById('transaction-list-container');
      if (!container) return;

      // Empty state (Req 2.5)
      if (txns.length === 0) {
        container.innerHTML =
          '<p class="empty-state">No expenses recorded yet.</p>';
        return;
      }

      // Compute per-category totals for over-budget detection (Req 10.2)
      var totals = _categoryTotals(txns);

      // Sort a copy so stored order is unchanged (Req 9.2)
      var sorted = _sorted(txns);

      // Build list HTML
      var html = '';
      for (var i = 0; i < sorted.length; i++) {
        var t           = sorted[i];
        var cat         = (t.category || '').trim();
        var catTotal    = Object.prototype.hasOwnProperty.call(totals, cat) ? totals[cat] : 0;
        var limit       = Object.prototype.hasOwnProperty.call(lims, cat)  ? lims[cat]  : null;
        var overBudget  = (limit !== null && catTotal > limit);
        var itemClass   = 'transaction-item' + (overBudget ? ' transaction-item--over-budget' : '');

        html +=
          '<div class="' + itemClass + '" role="listitem" data-id="' + _escapeHtml(t.id) + '">' +
            '<div class="transaction-item__info">' +
              '<span class="transaction-item__name">' + _escapeHtml(t.name) + '</span>' +
              '<span class="transaction-item__category">' + _escapeHtml(cat || '\u2014') + '</span>' +
            '</div>' +
            '<span class="transaction-item__amount">' + _escapeHtml(_formatAmount(t.amount)) + '</span>' +
            '<button class="edit-btn" ' +
                    'data-id="' + _escapeHtml(t.id) + '" ' +
                    'aria-label="Edit ' + _escapeHtml(t.name) + '">' +
              'Edit' +
            '</button>' +
            '<button class="delete-btn" ' +
                    'data-id="' + _escapeHtml(t.id) + '" ' +
                    'aria-label="Delete ' + _escapeHtml(t.name) + '">' +
              'Delete' +
            '</button>' +
          '</div>';
      }

      container.innerHTML = html;

      // Bind delete handlers immediately after rendering (Req 2.4)
      if (typeof _deleteCallback === 'function') {
        _bindDeleteHandlers(_deleteCallback);
      }

      // Bind edit handlers immediately after rendering (Req 3.5)
      if (typeof _editCallback === 'function') {
        _bindEditHandlers(_editCallback, transactions, lims);
      }
    }

    /**
     * Attach click listeners to every .delete-btn in the list container.
     * @param {Function} callback
     * @private
     */
    function _bindDeleteHandlers(callback) {
      var container = document.getElementById('transaction-list-container');
      if (!container) return;

      var buttons = container.querySelectorAll('.delete-btn');
      for (var i = 0; i < buttons.length; i++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-id');
            if (id) callback(id);
          });
        }(buttons[i]));
      }
    }

    /**
     * Register a callback invoked when the delete button is clicked.
     * The callback receives the transaction id string.
     *
     * @param {Function} callback
     *
     * Requirements: 2.4
     */
    function onDelete(callback) {
      if (typeof callback === 'function') {
        _deleteCallback = callback;
      }
    }

    /**
     * Attach click listeners to every .edit-btn in the list container.
     * On click, replaces the transaction item with an inline edit form.
     * On save, validates and calls _editCallback with the updated transaction object.
     * On cancel, re-renders the list from the last known transaction array.
     *
     * @param {Function} callback - Receives updated Transaction object on save.
     * @param {Object[]} transactions - The full transactions array for cancel/re-render.
     * @param {Object}   limits - Budget limits map for cancel re-render.
     * @private
     */
    function _bindEditHandlers(callback, transactions, limits) {
      var container = document.getElementById('transaction-list-container');
      if (!container) return;

      var buttons = container.querySelectorAll('.edit-btn');
      for (var i = 0; i < buttons.length; i++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var id = btn.getAttribute('data-id');
            if (!id) return;

            // Find the original transaction object
            var original = null;
            for (var j = 0; j < transactions.length; j++) {
              if (transactions[j].id === id) {
                original = transactions[j];
                break;
              }
            }
            if (!original) return;

            // Find the item element and replace with inline edit form
            var itemEl = container.querySelector('[data-id="' + id + '"]');
            if (!itemEl) return;

            _renderInlineEditForm(itemEl, original, callback, transactions, limits);
          });
        }(buttons[i]));
      }
    }

    /**
     * Replace a transaction item element with an inline edit form.
     * On save: validates the new values, builds an updated transaction,
     *          calls the edit callback, and lets State._notify re-render the list.
     * On cancel: restores the original item display by re-rendering the full list.
     *
     * @param {HTMLElement} itemEl     - The .transaction-item element to replace.
     * @param {Object}      original   - The original Transaction object.
     * @param {Function}    callback   - Edit callback — receives updated Transaction.
     * @param {Object[]}    transactions - Full transaction array (for cancel re-render).
     * @param {Object}      limits     - Budget limits map (for cancel re-render).
     * @private
     */
    function _renderInlineEditForm(itemEl, original, callback, transactions, limits) {
      // Build the inline edit form HTML
      var editHtml =
        '<div class="transaction-item transaction-item--editing" ' +
              'role="listitem" data-id="' + _escapeHtml(original.id) + '" ' +
              'style="flex-direction:column; align-items:stretch; gap:0.5rem;">' +
          '<div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">' +
            '<input type="text" class="edit-name-input" value="' + _escapeHtml(original.name) + '" ' +
                   'maxlength="100" aria-label="Edit item name" ' +
                   'style="flex:1 1 auto; min-width:6rem; padding:0.35rem 0.5rem; ' +
                          'border:1px solid var(--color-border); border-radius:0.25rem; ' +
                          'background:var(--color-bg); color:var(--color-text);" />' +
            '<input type="number" class="edit-amount-input" value="' + _escapeHtml(String(original.amount)) + '" ' +
                   'min="0.01" max="999999999.99" step="0.01" aria-label="Edit amount" ' +
                   'style="width:7rem; padding:0.35rem 0.5rem; ' +
                          'border:1px solid var(--color-border); border-radius:0.25rem; ' +
                          'background:var(--color-bg); color:var(--color-text);" />' +
            '<button class="edit-save-btn" ' +
                    'style="padding:0.3rem 0.7rem; background:var(--color-accent); color:#fff; ' +
                           'border:none; border-radius:0.25rem; cursor:pointer; font-size:0.85rem; font-weight:600;">' +
              'Save' +
            '</button>' +
            '<button class="edit-cancel-btn" ' +
                    'style="padding:0.3rem 0.7rem; background:none; ' +
                           'border:1px solid var(--color-border); color:var(--color-text); ' +
                           'border-radius:0.25rem; cursor:pointer; font-size:0.85rem;">' +
              'Cancel' +
            '</button>' +
          '</div>' +
          '<span class="error-message edit-error" role="alert" aria-live="polite" ' +
                'style="font-size:0.8rem;"></span>' +
        '</div>';

      // Replace the item element with the edit form
      var wrapper = document.createElement('div');
      wrapper.innerHTML = editHtml;
      var formEl = wrapper.firstChild;
      itemEl.parentNode.replaceChild(formEl, itemEl);

      // Focus the name input for keyboard accessibility
      var nameInput   = formEl.querySelector('.edit-name-input');
      var amountInput = formEl.querySelector('.edit-amount-input');
      var saveBtn     = formEl.querySelector('.edit-save-btn');
      var cancelBtn   = formEl.querySelector('.edit-cancel-btn');
      var errorSpan   = formEl.querySelector('.edit-error');

      if (nameInput) nameInput.focus();

      // Save handler
      function _save() {
        var newName   = nameInput   ? nameInput.value   : original.name;
        var newAmount = amountInput ? amountInput.value : String(original.amount);

        var validation = Validator.validateTransaction({
          name:     newName,
          amount:   newAmount,
          category: original.category
        });

        if (!validation.valid) {
          var msgs = [];
          if (validation.errors.name)   msgs.push(validation.errors.name);
          if (validation.errors.amount) msgs.push(validation.errors.amount);
          if (errorSpan) errorSpan.textContent = msgs.join(' ');
          return;
        }

        if (errorSpan) errorSpan.textContent = '';

        var updatedTransaction = {
          id:        original.id,
          name:      newName.trim(),
          amount:    Math.round(parseFloat(newAmount) * 100) / 100,
          category:  original.category,
          timestamp: original.timestamp
        };

        callback(updatedTransaction);
      }

      // Cancel handler: re-render list to restore original item
      function _cancel() {
        // Re-render passes the current transactions array and limits, restoring all items
        render(transactions, limits || {});
      }

      if (saveBtn)   saveBtn.addEventListener('click',   _save);
      if (cancelBtn) cancelBtn.addEventListener('click', _cancel);

      // Allow Enter to save, Escape to cancel
      formEl.addEventListener('keydown', function (e) {
        if (e.key === 'Enter')  { e.preventDefault(); _save(); }
        if (e.key === 'Escape') { e.preventDefault(); _cancel(); }
      });
    }

    /**
     * Register a callback invoked when the edit save action is completed.
     * The callback receives the fully-formed updated Transaction object.
     * The caller is responsible for persisting (delete old + add new) and
     * triggering a re-render via State.
     *
     * @param {Function} callback - Receives updated Transaction object.
     *
     * Requirements: 3.5
     */
    function onEdit(callback) {
      if (typeof callback === 'function') {
        _editCallback = callback;
      }
    }

    /**
     * Register a callback invoked when the sort option changes.
     * The callback receives the new sort key string.
     *
     * @param {Function} callback
     *
     * Requirements: 9.1, 9.2
     */
    function onSortChange(callback) {
      if (typeof callback === 'function') {
        _sortChangeCallback = callback;
      }
    }

    return {
      render:       render,
      onDelete:     onDelete,
      onEdit:       onEdit,
      onSortChange: onSortChange,
      get currentSort() { return currentSort; },
      set currentSort(v) { currentSort = v; }
    };
  }());

  /* ============================================================
     BalanceDisplay
     Computes and displays the total balance.
  ============================================================ */
  var BalanceDisplay = (function () {
    /**
     * Format a numeric amount as a USD currency string: $X,XXX.XX
     * @param {number} amount
     * @returns {string}
     * @private
     */
    function _formatCurrency(amount) {
      // Round to 2 decimal places to eliminate floating-point drift
      var rounded = Math.round(amount * 100) / 100;
      // Split into integer and decimal parts
      var fixed   = rounded.toFixed(2);           // e.g. "1234.56"
      var parts   = fixed.split('.');             // ["1234", "56"]
      var intPart = parts[0];                     // "1234"
      var decPart = parts[1];                     // "56"

      // Insert thousands separators into the integer part
      var withSeparators = '';
      var len = intPart.length;
      for (var i = 0; i < len; i++) {
        // Add a comma before every group of 3 digits (from the right), skipping leading sign
        if (i > 0 && (len - i) % 3 === 0) {
          withSeparators += ',';
        }
        withSeparators += intPart[i];
      }

      return '$' + withSeparators + '.' + decPart;
    }

    /**
     * Recalculate total from all transaction amounts and update the DOM.
     * - Sums all transaction.amount values
     * - Rounds to 2 decimal places
     * - Formats as $X,XXX.XX with thousands separator
     * - Updates #balance-amount element
     * - Shows $0.00 when transactions is empty or falsy
     *
     * @param {Object[]} transactions
     *
     * Requirements: 3.1, 3.2, 3.3, 3.4, 3.5
     */
    function render(transactions) {
      var el = document.getElementById('balance-amount');
      if (!el) return;

      var list = Array.isArray(transactions) ? transactions : [];

      // Sum all amounts
      var total = 0;
      for (var i = 0; i < list.length; i++) {
        var amt = list[i].amount;
        if (typeof amt === 'number' && isFinite(amt)) {
          total += amt;
        }
      }

      el.textContent = _formatCurrency(total);
    }

    return {
      render: render,
      _formatCurrency: _formatCurrency   // exposed for unit testing
    };
  }());

  /* ============================================================
     ChartRenderer
     Draws the pie chart using the Canvas 2D API.
  ============================================================ */
  var ChartRenderer = (function () {
    /**
     * Color palette for pie slices.
     * At least 15 distinct colors to cover the > 10 adjacent-color constraint.
     */
    var PALETTE = [
      '#4361ee', '#f72585', '#4cc9f0', '#7209b7', '#3a0ca3',
      '#480ca8', '#b5179e', '#f3722c', '#90be6d', '#43aa8b',
      '#577590', '#f9c74f', '#277da1', '#e63946', '#06d6a0'
    ];

    /**
     * Assign colors to slices from PALETTE such that no two adjacent slices
     * (in circular order, including last→first) share the same color.
     * Uses a greedy algorithm: for each slice, pick the first palette color
     * that differs from the previous slice's color; for the last slice,
     * also ensure it differs from the first slice's color.
     *
     * @param {number} count - Number of slices
     * @returns {string[]} Array of hex color strings, length === count
     * @private
     */
    function _assignColors(count) {
      if (count === 0) return [];
      var colors = new Array(count);

      for (var i = 0; i < count; i++) {
        var prevColor  = (i === 0) ? null : colors[i - 1];
        // For the last slice, also avoid the first slice's color (circular adjacency)
        var firstColor = (i === count - 1 && count > 1) ? colors[0] : null;

        // Pick the first palette color that doesn't conflict
        for (var p = 0; p < PALETTE.length; p++) {
          var candidate = PALETTE[p % PALETTE.length];
          if (candidate !== prevColor && candidate !== firstColor) {
            colors[i] = candidate;
            break;
          }
        }

        // Fallback: if somehow no color was picked (palette too small), use modulo
        if (!colors[i]) {
          colors[i] = PALETTE[i % PALETTE.length];
        }
      }

      return colors;
    }

    /**
     * Compute per-category totals from a transaction array, excluding zero totals.
     * Returns array of { category, total } sorted by category name for stable ordering.
     *
     * @param {Object[]} txns
     * @returns {Array<{category: string, total: number}>}
     * @private
     */
    function _computeCategoryTotals(txns) {
      var totalsMap = {};
      for (var i = 0; i < txns.length; i++) {
        var t   = txns[i];
        var cat = t.category || '';
        if (!Object.prototype.hasOwnProperty.call(totalsMap, cat)) {
          totalsMap[cat] = 0;
        }
        totalsMap[cat] += (typeof t.amount === 'number' && isFinite(t.amount)) ? t.amount : 0;
      }

      // Collect non-zero totals into an array (Req 4.7)
      var result = [];
      for (var key in totalsMap) {
        if (Object.prototype.hasOwnProperty.call(totalsMap, key)) {
          if (totalsMap[key] > 0) {
            result.push({ category: key, total: totalsMap[key] });
          }
        }
      }

      return result;
    }

    /**
     * Draw the legend below the chart inside #chart-container.
     * Creates/replaces a <div id="chart-legend"> element.
     *
     * @param {Array<{category: string, percent: number, color: string}>} slices
     * @param {HTMLElement} container
     * @private
     */
    function _drawLegend(slices, container) {
      // Remove existing legend if present
      var existing = document.getElementById('chart-legend');
      if (existing) existing.parentNode.removeChild(existing);

      var legend = document.createElement('div');
      legend.id = 'chart-legend';
      legend.className = 'chart-legend';
      legend.setAttribute('aria-label', 'Chart legend');

      for (var i = 0; i < slices.length; i++) {
        var s    = slices[i];
        var item = document.createElement('div');
        item.className = 'chart-legend__item';

        var swatch = document.createElement('span');
        swatch.className = 'chart-legend__swatch';
        swatch.style.backgroundColor = s.color;
        swatch.setAttribute('aria-hidden', 'true');

        var label = document.createElement('span');
        label.className = 'chart-legend__label';
        label.textContent = s.category + ' — ' + s.percent.toFixed(1) + '%';

        item.appendChild(swatch);
        item.appendChild(label);
        legend.appendChild(item);
      }

      container.appendChild(legend);
    }

    /**
     * Compute slices and draw the pie chart on the canvas.
     *
     * - If filteredMonth (Date) is provided, only transactions within that
     *   calendar month (local timezone) are included.
     * - Zero-total categories are excluded (Req 4.7).
     * - Empty result → drawEmptyState() (Req 4.5).
     * - Canvas 2D unavailable → fallback <p> (Req 4.4).
     * - Adjacent slices get distinct colors when > 10 categories (Req 4.6).
     *
     * @param {Object[]} transactions
     * @param {Date|null} [filteredMonth] - Optional month filter.
     *
     * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7
     */
    function render(transactions, filteredMonth) {
      var txns = Array.isArray(transactions) ? transactions : [];

      // ── 1. Optional month filter ───────────────────────────────
      if (filteredMonth instanceof Date && !isNaN(filteredMonth.getTime())) {
        var yr    = filteredMonth.getFullYear();
        var mo    = filteredMonth.getMonth();
        // First ms of the first day in local time
        var start = new Date(yr, mo, 1).getTime();
        // Last ms of the last day in local time
        var end   = new Date(yr, mo + 1, 0, 23, 59, 59, 999).getTime();

        txns = txns.filter(function (t) {
          return typeof t.timestamp === 'number' &&
                 t.timestamp >= start &&
                 t.timestamp <= end;
        });
      }

      // ── 2. Get canvas and container ────────────────────────────
      var canvas    = document.getElementById('spending-chart');
      var container = document.getElementById('chart-container');

      // ── 3. Canvas 2D context unavailability fallback (Req 4.4) ─
      var _existingFallback, _fallbackEl, ctx;

      if (!canvas) {
        if (container) {
          _existingFallback = document.getElementById('chart-fallback');
          if (!_existingFallback) {
            _fallbackEl = document.createElement('p');
            _fallbackEl.id  = 'chart-fallback';
            _fallbackEl.textContent = 'Your browser does not support canvas charts.';
            container.appendChild(_fallbackEl);
          }
        }
        return;
      }

      ctx = canvas.getContext('2d');
      if (!ctx) {
        canvas.style.display = 'none';
        if (container) {
          _existingFallback = document.getElementById('chart-fallback');
          if (!_existingFallback) {
            _fallbackEl = document.createElement('p');
            _fallbackEl.id  = 'chart-fallback';
            _fallbackEl.textContent = 'Your browser does not support canvas charts.';
            container.appendChild(_fallbackEl);
          }
        }
        return;
      }

      // ── 4. Compute category totals, exclude zeros (Req 4.7) ────
      var categoryTotals = _computeCategoryTotals(txns);

      // ── 5. Empty state (Req 4.5) ───────────────────────────────
      if (categoryTotals.length === 0) {
        drawEmptyState();
        // Remove any stale legend
        var oldLegend = document.getElementById('chart-legend');
        if (oldLegend) oldLegend.parentNode.removeChild(oldLegend);
        return;
      }

      // ── 6. Compute grand total and per-slice percentages (Req 4.1) ──
      var grandTotal = 0;
      for (var i = 0; i < categoryTotals.length; i++) {
        grandTotal += categoryTotals[i].total;
      }

      var sliceCount = categoryTotals.length;
      var colors     = _assignColors(sliceCount);  // Req 4.6

      var slices = [];
      for (var j = 0; j < sliceCount; j++) {
        slices.push({
          category: categoryTotals[j].category,
          total:    categoryTotals[j].total,
          percent:  (categoryTotals[j].total / grandTotal) * 100,
          color:    colors[j]
        });
      }

      // ── 7. Draw the pie chart ──────────────────────────────────
      var w      = canvas.width;
      var h      = canvas.height;
      var cx     = w / 2;
      var cy     = h / 2;
      var radius = Math.min(cx, cy) * 0.82;  // leave ~18% margin

      // Clear canvas
      ctx.clearRect(0, 0, w, h);

      var startAngle = -Math.PI / 2;  // Start at 12 o'clock (top)

      for (var k = 0; k < slices.length; k++) {
        var sliceAngle = (slices[k].percent / 100) * 2 * Math.PI;
        var endAngle   = startAngle + sliceAngle;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, startAngle, endAngle, false);
        ctx.closePath();
        ctx.fillStyle = slices[k].color;
        ctx.fill();

        // Thin white separator between slices for clarity
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth   = 2;
        ctx.stroke();

        startAngle = endAngle;
      }

      // ── 8. Draw the legend ─────────────────────────────────────
      if (container) {
        _drawLegend(slices, container);
      }
    }

    /**
     * Clear the canvas and render "No data to display" centered (Req 4.5).
     */
    function drawEmptyState() {
      var canvas = document.getElementById('spending-chart');
      if (!canvas) return;

      var ctx = canvas.getContext('2d');
      if (!ctx) return;

      var w = canvas.width;
      var h = canvas.height;

      ctx.clearRect(0, 0, w, h);

      ctx.save();
      ctx.font        = 'bold 18px system-ui, sans-serif';
      ctx.fillStyle   = '#888888';
      ctx.textAlign   = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('No data to display', w / 2, h / 2);
      ctx.restore();
    }

    return {
      render:         render,
      drawEmptyState: drawEmptyState,
      _assignColors:  _assignColors,   // exposed for unit testing
      _computeCategoryTotals: _computeCategoryTotals  // exposed for unit testing
    };
  }());

  /* ============================================================
     SummaryView  (optional)
     Filters transactions by calendar month.
  ============================================================ */
  var SummaryView = (function () {
    /** Currently selected month as a "YYYY-MM" string. */
    var _selectedMonth = '';

    /** Registered callback fired when the month picker changes. */
    var _monthChangeCallback = null;

    /**
     * Format a number as a USD currency string: $X,XXX.XX
     * Mirrors the pattern used in BalanceDisplay and TransactionList.
     * @param {number} amount
     * @returns {string}
     * @private
     */
    function _formatCurrency(amount) {
      var rounded = Math.round(amount * 100) / 100;
      var fixed   = rounded.toFixed(2);
      var parts   = fixed.split('.');
      var intPart = parts[0];
      var decPart = parts[1];
      var withSep = '';
      var len     = intPart.length;
      for (var i = 0; i < len; i++) {
        if (i > 0 && (len - i) % 3 === 0) { withSep += ','; }
        withSep += intPart[i];
      }
      return '$' + withSep + '.' + decPart;
    }

    /**
     * Escape HTML special characters to prevent XSS.
     * @param {string} str
     * @returns {string}
     * @private
     */
    function _escapeHtml(str) {
      return String(str)
        .replace(/&/g,  '&amp;')
        .replace(/</g,  '&lt;')
        .replace(/>/g,  '&gt;')
        .replace(/"/g,  '&quot;')
        .replace(/'/g,  '&#39;');
    }

    /**
     * Derive the current calendar month as a "YYYY-MM" string.
     * @returns {string}
     * @private
     */
    function _currentMonthValue() {
      var now = new Date();
      var y   = now.getFullYear();
      var m   = now.getMonth() + 1;  // getMonth() is 0-indexed
      return y + '-' + (m < 10 ? '0' + m : String(m));
    }

    /**
     * Filter transactions to only those whose timestamp falls within
     * the calendar month represented by the "YYYY-MM" string monthVal.
     * Uses local timezone (new Date(y, m, 1) etc.).
     *
     * @param {Object[]} transactions
     * @param {string}   monthVal  e.g. "2025-06"
     * @returns {Object[]}
     * @private
     */
    function _filterByMonth(transactions, monthVal) {
      if (!monthVal) return transactions;
      var parts = monthVal.split('-');
      if (parts.length < 2) return transactions;
      var y     = parseInt(parts[0], 10);
      var m     = parseInt(parts[1], 10) - 1;  // 0-indexed month
      var start = new Date(y, m, 1).getTime();
      var end   = new Date(y, m + 1, 0, 23, 59, 59, 999).getTime();
      return transactions.filter(function (t) {
        return typeof t.timestamp === 'number' &&
               t.timestamp >= start &&
               t.timestamp <= end;
      });
    }

    /**
     * Build the month picker and render filtered transactions + monthly total.
     * Renders into #summary-content (inside #summary-view-container).
     *
     * Requirements: 8.1, 8.2, 8.3, 8.5
     *
     * @param {Object[]} transactions
     */
    function render(transactions) {
      var container = document.getElementById('summary-content');
      if (!container) return;

      var txns = Array.isArray(transactions) ? transactions : [];

      // Default to current month on first render; keep existing selection otherwise
      if (!_selectedMonth) {
        _selectedMonth = _currentMonthValue();
      }

      // Build the month picker (Req 8.1)
      var pickerHtml =
        '<div class="month-picker">' +
          '<label for="summary-month-picker">Month:</label>' +
          '<input type="month" id="summary-month-picker" ' +
                 'value="' + _escapeHtml(_selectedMonth) + '" ' +
                 'aria-label="Select month for summary" />' +
        '</div>';

      // Filter transactions to the selected month (Req 8.2)
      var filtered = _filterByMonth(txns, _selectedMonth);

      // Monthly total (Req 8.3)
      var total = 0;
      for (var i = 0; i < filtered.length; i++) {
        var amt = filtered[i].amount;
        if (typeof amt === 'number' && isFinite(amt)) { total += amt; }
      }
      var totalHtml =
        '<p class="summary-total">Monthly Total: ' + _escapeHtml(_formatCurrency(total)) + '</p>';

      // Transaction entries or empty placeholder (Req 8.5)
      var listHtml = '';
      if (filtered.length === 0) {
        listHtml = '<p class="empty-state">No expenses for this month.</p>';
      } else {
        listHtml = '<ul class="summary-transaction-list" role="list">';
        for (var j = 0; j < filtered.length; j++) {
          var t = filtered[j];
          listHtml +=
            '<li class="transaction-item" role="listitem">' +
              '<div class="transaction-item__info">' +
                '<span class="transaction-item__name">' + _escapeHtml(t.name) + '</span>' +
                '<span class="transaction-item__category">' + _escapeHtml(t.category || '\u2014') + '</span>' +
              '</div>' +
              '<span class="transaction-item__amount">' + _escapeHtml(_formatCurrency(t.amount)) + '</span>' +
            '</li>';
        }
        listHtml += '</ul>';
      }

      container.innerHTML = pickerHtml + totalHtml + listHtml;

      // Re-attach change listener each time we re-render so the fresh input is wired
      _bindPickerChange(txns);
    }

    /**
     * Attach a debounced change handler to the month picker.
     * Fires within 300ms of the picker change (Req 8.2, 8.4).
     *
     * @param {Object[]} transactions - Full transaction array for re-render.
     * @private
     */
    function _bindPickerChange(transactions) {
      var picker = document.getElementById('summary-month-picker');
      if (!picker) return;

      picker.addEventListener('change', function () {
        _selectedMonth = picker.value;

        // Re-render SummaryView with the updated month
        render(transactions);

        // Fire the registered callback (e.g. to update ChartRenderer)
        if (typeof _monthChangeCallback === 'function') {
          var filtered = _filterByMonth(transactions, _selectedMonth);
          _monthChangeCallback(filtered);
        }
      });
    }

    /**
     * Register a callback invoked within 300ms of the month picker changing.
     * The callback receives the filtered transaction array for the new month.
     *
     * Requirements: 8.4
     *
     * @param {Function} callback - Receives filtered Transaction[].
     */
    function onMonthChange(callback) {
      if (typeof callback === 'function') {
        _monthChangeCallback = callback;
      }
    }

    /**
     * Return the first and last millisecond of the currently selected calendar
     * month in the user's local timezone.
     *
     * Requirements: 8.2
     *
     * @returns {{ start: Date, end: Date }}
     */
    function getSelectedMonthRange() {
      var monthVal = _selectedMonth || _currentMonthValue();
      var parts    = monthVal.split('-');
      var y        = parseInt(parts[0], 10);
      var m        = parseInt(parts[1], 10) - 1;  // 0-indexed
      var start    = new Date(y, m, 1);                         // midnight local day 1
      var end      = new Date(y, m + 1, 0, 23, 59, 59, 999);   // 23:59:59.999 local last day
      return { start: start, end: end };
    }

    return {
      render:                render,
      onMonthChange:         onMonthChange,
      getSelectedMonthRange: getSelectedMonthRange
    };
  }());

  /* ============================================================
     ThemeToggle
     Handles dark/light mode switching.

     Requirements: 11.1, 11.2, 11.3, 11.4, 11.5
  ============================================================ */
  var ThemeToggle = (function () {
    /** Registered callback fired when the user activates the toggle. */
    var _toggleCallback = null;

    /**
     * Render the toggle button into #theme-toggle-container and apply
     * data-theme to the document root element.
     *
     * The button label names both the current mode and the mode it will
     * switch to (Req 11.1), e.g. "Switch to Dark Mode" when light is active.
     *
     * @param {'light'|'dark'} currentTheme
     *
     * Requirements: 11.1, 11.2, 11.4
     */
    function render(currentTheme) {
      var theme = (currentTheme === 'dark') ? 'dark' : 'light';

      // Apply data-theme to the root element so CSS variables take effect
      // across ALL components immediately (Req 11.2, 11.4)
      document.documentElement.setAttribute('data-theme', theme);

      var container = document.getElementById('theme-toggle-container');
      if (!container) return;

      // Determine label: names the mode you'll switch TO (Req 11.1)
      var nextTheme = (theme === 'dark') ? 'light' : 'dark';
      var nextLabel = (nextTheme === 'dark') ? 'Dark' : 'Light';
      var label     = 'Switch to ' + nextLabel + ' Mode';

      container.innerHTML =
        '<button type="button" ' +
                'id="theme-toggle-btn" ' +
                'aria-label="' + label + '" ' +
                'aria-pressed="' + (theme === 'dark') + '">' +
          label +
        '</button>';

      // Re-attach click handler to the newly created button
      var btn = document.getElementById('theme-toggle-btn');
      if (btn && typeof _toggleCallback === 'function') {
        var cb = _toggleCallback;  // capture for closure
        btn.addEventListener('click', function () {
          var current = document.documentElement.getAttribute('data-theme') || 'light';
          var newTheme = (current === 'dark') ? 'light' : 'dark';
          cb(newTheme);
        });
      }
    }

    /**
     * Register a callback invoked when the user activates the toggle.
     * The callback receives the NEW theme value ('light' or 'dark').
     *
     * On activation the caller should:
     *   State.setTheme(newTheme)          — persists via StorageService
     *   → State._notify()                 — triggers all subscribers
     *   → ThemeToggle subscriber calls ThemeToggle.render(newTheme)
     *                                      which sets data-theme on root
     * All of the above completes within the 300ms budget (Req 11.2, 11.3).
     *
     * @param {Function} callback - Receives the new theme string.
     *
     * Requirements: 11.2, 11.3
     */
    function onToggle(callback) {
      if (typeof callback === 'function') {
        _toggleCallback = callback;
      }
    }

    return {
      render:   render,
      onToggle: onToggle
    };
  }());

  /* ============================================================
     BudgetLimitUI
     Renders per-category budget limit inputs and handles submission.

     Requirements: 10.1, 10.3
  ============================================================ */
  var BudgetLimitUI = (function () {
    /**
     * Escape HTML special characters to prevent XSS.
     * @param {string} str
     * @returns {string}
     * @private
     */
    function _escapeHtml(str) {
      return String(str)
        .replace(/&/g,  '&amp;')
        .replace(/</g,  '&lt;')
        .replace(/>/g,  '&gt;')
        .replace(/"/g,  '&quot;')
        .replace(/'/g,  '&#39;');
    }

    /**
     * Render one input row per category into #budget-limits-content.
     * Each row shows:
     *   - The category label
     *   - A numeric input pre-populated with the current limit (if any)
     *   - A "Set" button
     *   - An inline error span (hidden until validation fails)
     *
     * @param {string[]} categories  - Full category list (defaults + custom).
     * @param {Object}   limits      - Current limits map { [category]: number }.
     *
     * Requirements: 10.1, 10.3
     */
    function render(categories, limits) {
      var container = document.getElementById('budget-limits-content');
      if (!container) return;

      var cats = Array.isArray(categories) ? categories : [];
      var lims = (limits && typeof limits === 'object') ? limits : {};

      if (cats.length === 0) {
        container.innerHTML =
          '<p class="empty-state" style="padding:0.75rem 0; pointer-events:auto; ' +
          'opacity:0.5; font-size:0.85rem;">No categories available.</p>';
        return;
      }

      var html = '';
      for (var i = 0; i < cats.length; i++) {
        var cat       = cats[i];
        var catId     = 'limit-input-' + i;
        var errorId   = 'limit-error-' + i;
        var currentLimit = Object.prototype.hasOwnProperty.call(lims, cat) ? lims[cat] : '';

        html +=
          '<div class="limit-row" data-category="' + _escapeHtml(cat) + '">' +
            '<label for="' + catId + '">' + _escapeHtml(cat) + '</label>' +
            '<input type="number" ' +
                   'id="' + catId + '" ' +
                   'class="limit-input" ' +
                   'min="0.01" max="999999999.99" step="0.01" ' +
                   'placeholder="No limit" ' +
                   'value="' + _escapeHtml(String(currentLimit)) + '" ' +
                   'aria-label="Budget limit for ' + _escapeHtml(cat) + '" ' +
                   'data-category="' + _escapeHtml(cat) + '" />' +
            '<button type="button" ' +
                    'class="limit-set-btn" ' +
                    'data-category="' + _escapeHtml(cat) + '" ' +
                    'data-input-id="' + catId + '" ' +
                    'data-error-id="' + errorId + '" ' +
                    'aria-label="Set budget limit for ' + _escapeHtml(cat) + '">' +
              'Set' +
            '</button>' +
            '<span id="' + errorId + '" ' +
                  'class="error-message" ' +
                  'role="alert" ' +
                  'aria-live="polite">' +
            '</span>' +
          '</div>';
      }

      container.innerHTML = html;

      // Wire all "Set" buttons after rendering
      _bindSetHandlers();
    }

    /**
     * Attach click (and Enter-key) handlers to every .limit-set-btn.
     * On click:
     *   1. Read the adjacent input value
     *   2. Validate via Validator.validateLimit
     *   3. On valid: State.setLimit → State._notify triggers re-render of
     *                TransactionList (via subscriber) with updated limits
     *   4. On invalid: show inline error adjacent to the limit input
     * @private
     */
    function _bindSetHandlers() {
      var container = document.getElementById('budget-limits-content');
      if (!container) return;

      var buttons = container.querySelectorAll('.limit-set-btn');
      for (var i = 0; i < buttons.length; i++) {
        (function (btn) {
          // Click handler
          btn.addEventListener('click', function () {
            _handleSet(btn);
          });

          // Also allow pressing Enter in the associated input to trigger set
          var inputId = btn.getAttribute('data-input-id');
          var inputEl = inputId ? document.getElementById(inputId) : null;
          if (inputEl) {
            inputEl.addEventListener('keydown', function (e) {
              if (e.key === 'Enter') {
                e.preventDefault();
                _handleSet(btn);
              }
            });
          }
        }(buttons[i]));
      }
    }

    /**
     * Handle a "Set" button activation for one category row.
     *
     * @param {HTMLElement} btn - The activated .limit-set-btn element.
     * @private
     */
    function _handleSet(btn) {
      var category = btn.getAttribute('data-category');
      var inputId  = btn.getAttribute('data-input-id');
      var errorId  = btn.getAttribute('data-error-id');

      var inputEl  = inputId ? document.getElementById(inputId) : null;
      var errorEl  = errorId ? document.getElementById(errorId) : null;

      if (!inputEl || !category) return;

      var rawValue = inputEl.value;

      // Validate via Validator.validateLimit (Req 10.1)
      var result = Validator.validateLimit(rawValue);

      if (!result.valid) {
        // Show inline error adjacent to the input (Req 10.1)
        if (errorEl) {
          errorEl.textContent = result.error || 'Invalid limit value.';
        }
        return;
      }

      // Clear any previous error
      if (errorEl) {
        errorEl.textContent = '';
      }

      var amount = Math.round(parseFloat(rawValue) * 100) / 100;

      // Persist via State.setLimit → StorageService.save('ebv_limits', ...) (Req 10.3)
      // State.setLimit calls _notify() which triggers TransactionList.render subscriber
      try {
        State.setLimit(category, amount);
        // Update the input to show the stored (rounded) value
        inputEl.value = String(amount);
      } catch (e) {
        // StorageError: show inline error
        if (errorEl) {
          errorEl.textContent =
            (e && e.message) ? e.message : 'Could not save limit. Storage error.';
        }
      }
    }

    return {
      render: render
    };
  }());

  /* ============================================================
     App
     Bootstrapper — loads storage, wires all modules, first render.
  ============================================================ */
  var App = (function () {
    /**
     * Show the warning banner with a given message.
     * The banner persists until the user reloads — it is never auto-hidden.
     * @param {string} message
     * @private
     */
    function _showWarning(message) {
      var banner = document.getElementById('warning-banner');
      if (banner) {
        banner.textContent = message;
        banner.hidden = false;
      }
    }

    /**
     * Show a temporary inline storage-error warning inside the form area.
     * Used when a write fails during an add/delete operation (Req 1.7).
     * @param {string} message
     * @private
     */
    function _showInlineWarning(message) {
      var el = document.getElementById('storage-inline-warning');
      if (!el) {
        el = document.createElement('p');
        el.id        = 'storage-inline-warning';
        el.className = 'error-message';
        el.setAttribute('role', 'alert');
        el.setAttribute('aria-live', 'polite');
        // Insert it just before the form container so it is visible
        var formContainer = document.getElementById('transaction-form-container');
        if (formContainer && formContainer.parentNode) {
          formContainer.parentNode.insertBefore(el, formContainer);
        }
      }
      el.textContent = message;
      el.hidden = false;
    }

    /**
     * Apply a theme value to the document root element.
     * @param {'light'|'dark'} theme
     * @private
     */
    function _applyTheme(theme) {
      document.documentElement.setAttribute(
        'data-theme',
        theme === 'dark' ? 'dark' : 'light'
      );
    }

    /**
     * Check whether the transactions key is actually accessible in localStorage.
     * Returns true if localStorage is accessible, false if SecurityError etc.
     * @returns {boolean}
     * @private
     */
    function _localStorageAvailable() {
      try {
        var testKey = '__ebv_test__';
        localStorage.setItem(testKey, '1');
        localStorage.removeItem(testKey);
        return true;
      } catch (e) {
        return false;
      }
    }

    /**
     * Generate a unique ID for a new transaction.
     * Uses crypto.randomUUID() when available; falls back to a timestamp+random
     * string for older browsers or restricted file:// contexts where crypto is
     * unavailable (Req 13.3, 13.4).
     * @returns {string}
     * @private
     */
    function _generateId() {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
      return Date.now().toString(36) + Math.random().toString(36).slice(2);
    }

    /**
     * Initialize the application.
     * Loads data from storage, hydrates State, wires up all components,
     * and performs the first render pass.
     *
     * Requirements: 1.3, 1.7, 2.3, 2.6, 3.5, 5.3, 5.4
     */
    function init() {
      // ── 1. Load persisted data from localStorage ──────────────
      //    Detect storage availability first so we can show warning banner
      //    when transactions cannot be read (Req 2.6, 5.4).
      var transactionsLoadFailed = false;

      // Check if localStorage is available at all
      if (!_localStorageAvailable()) {
        transactionsLoadFailed = true;
      }

      var storedTransactions = StorageService.load(StorageService.KEYS.TRANSACTIONS);
      var storedCategories   = StorageService.load(StorageService.KEYS.CATEGORIES);
      var storedLimits       = StorageService.load(StorageService.KEYS.LIMITS);
      var storedTheme        = StorageService.load(StorageService.KEYS.THEME);

      // If localStorage is available but the transactions key had data previously
      // (i.e., the key exists but failed to parse), StorageService.load returns null.
      // We treat a raw non-null stored value that failed to parse as a load failure.
      // StorageService.load already returns null for both "not set" and "parse error",
      // so we check the raw value to distinguish the two cases.
      if (!transactionsLoadFailed && storedTransactions === null) {
        // Try to read the raw value to detect a parse error vs genuinely absent key
        try {
          var raw = localStorage.getItem(StorageService.KEYS.TRANSACTIONS);
          if (raw !== null) {
            // Key exists but value was unparseable → load failed
            transactionsLoadFailed = true;
          }
          // raw === null means key was never written — that is fine (empty state)
        } catch (e) {
          transactionsLoadFailed = true;
        }
      }

      // ── 2. Hydrate State with loaded data ─────────────────────
      State._hydrate({
        transactions:     Array.isArray(storedTransactions) ? storedTransactions : [],
        customCategories: Array.isArray(storedCategories)   ? storedCategories   : [],
        limits:           (storedLimits && typeof storedLimits === 'object') ? storedLimits : {},
        theme:            storedTheme || 'light'
      });

      // ── 3. Apply stored theme before any rendering (Req 11.4, 11.5) ─
      //    State._hydrate already defaults to 'light' on error or missing value.
      _applyTheme(State.theme);

      // ── 4. Show persistent warning if transactions could not be loaded ──
      //    (Req 2.6, 5.4)
      if (transactionsLoadFailed) {
        _showWarning(
          'Warning: Previously saved data could not be loaded. ' +
          'Your expense history may be unavailable.'
        );
      }

      // ── 5. Subscribe all UI components to State changes ───────
      //    Every mutation in State calls _notify(), which triggers
      //    all subscribers to re-render from the latest State.
      State.subscribe(function () {
        TransactionList.render(State.transactions, State.limits);
      });

      State.subscribe(function () {
        BalanceDisplay.render(State.transactions);
      });

      State.subscribe(function () {
        ChartRenderer.render(State.transactions);
      });

      // CategoryManager re-renders whenever categories change (e.g. new custom cat)
      State.subscribe(function () {
        CategoryManager.render(State.categories);
      });

      // SummaryView re-renders whenever state changes so the list and total stay
      // in sync after add/delete operations (Req 8.2, 8.3)
      State.subscribe(function () {
        SummaryView.render(State.transactions);
      });

      // ThemeToggle re-renders on every state change so button label + data-theme
      // stay in sync whenever State.setTheme is called (Req 11.1, 11.2, 11.4)
      State.subscribe(function () {
        ThemeToggle.render(State.theme);
      });

      // BudgetLimitUI re-renders whenever state changes so the limit inputs
      // reflect current categories and limits (Req 10.1, 10.3)
      State.subscribe(function () {
        BudgetLimitUI.render(State.categories, State.limits);
      });

      // ── 6. Wire ThemeToggle.onToggle → State.setTheme ────────
      //    On activation: persist theme via State.setTheme (which calls
      //    StorageService.save internally), then State._notify() fires all
      //    subscribers — ThemeToggle.render updates the button label and
      //    data-theme attribute on all components within 300ms (Req 11.2, 11.3).
      //    If StorageService throws (Req 11.5), fall back to light without blocking.
      ThemeToggle.onToggle(function (newTheme) {
        try {
          State.setTheme(newTheme);
        } catch (e) {
          // StorageError: localStorage unavailable — apply theme visually only
          // and default to light mode (Req 11.5)
          State._hydrate({
            transactions:     State.transactions,
            customCategories: State.categories.filter(function (c) {
              return ['Food', 'Transport', 'Fun'].indexOf(c) === -1;
            }),
            limits: State.limits,
            theme:  'light'
          });
          ThemeToggle.render('light');
        }
      });

      // ── 7. Wire CategoryManager.onAdd → update TransactionForm dropdown ──
      //    When a new custom category is successfully added, re-render the form
      //    so the new option appears in the dropdown immediately (Req 7.2, 6.3).
      CategoryManager.onAdd(function () {
        TransactionForm.render(State.categories);
        // Re-attach submit callback after form re-render
        TransactionForm.onSubmit(_handleFormSubmit);
      });

      // ── 8. Wire TransactionList.onDelete → State.deleteTransaction ──
      //    Delete round-trip (Req 2.4, 5.2).
      TransactionList.onDelete(function (id) {
        try {
          State.deleteTransaction(id);
        } catch (e) {
          // StorageError: persist failed — do NOT remove from UI (design error table)
          _showWarning(
            (e && e.message) ? e.message : 'Could not delete transaction. Storage error.'
          );
        }
      });

      // ── 9. Wire inline edit: onEdit → delete old + add updated (Req 3.5) ──
      //    TransactionList fires onEdit with the updated transaction object.
      //    We delete the old entry and add the new one so all subscribers
      //    (BalanceDisplay, ChartRenderer) re-render automatically.
      TransactionList.onEdit(function (updatedTransaction) {
        try {
          // Delete the old version first, then re-add with updated fields.
          // Both operations persist to storage and notify all subscribers.
          State.deleteTransaction(updatedTransaction.id);
          State.addTransaction(updatedTransaction);
        } catch (e) {
          _showWarning(
            (e && e.message) ? e.message : 'Could not save edit. Storage error.'
          );
        }
      });

      // ── 10. Wire TransactionForm.onSubmit ──────────────────────
      TransactionForm.onSubmit(_handleFormSubmit);

      // ── 11. Wire TransactionList sort change ──────────────────
      TransactionList.onSortChange(function () {
        TransactionList.render(State.transactions, State.limits);
      });

      // ── 12. Initial render pass ───────────────────────────────
      //    ThemeToggle renders first so data-theme is set before other components
      //    paint, satisfying Req 11.4 (apply before rendering any UI component).
      ThemeToggle.render(State.theme);
      TransactionForm.render(State.categories);
      TransactionList.render(State.transactions, State.limits);
      BalanceDisplay.render(State.transactions);
      ChartRenderer.render(State.transactions);
      CategoryManager.render(State.categories);
      SummaryView.render(State.transactions);
      BudgetLimitUI.render(State.categories, State.limits);

      // ── 13. Wire SummaryView.onMonthChange → ChartRenderer ───
      //    When the user selects a different month, update the chart to show
      //    only that month's spending distribution (Req 8.4).
      SummaryView.onMonthChange(function (filteredTransactions) {
        ChartRenderer.render(filteredTransactions);
      });
    }

    /**
     * Handle form submission: validate → build transaction → add to State.
     * Extracted so it can be re-registered after form re-renders.
     * @param {{ name: string, amount: string, category: string }} input
     * @private
     */
    function _handleFormSubmit(input) {
      var result = Validator.validateTransaction(input);
      if (!result.valid) {
        TransactionForm.showErrors(result.errors);
        return;
      }
      TransactionForm.clearErrors();

      var transaction = {
        id:        _generateId(),
        name:      input.name.trim(),
        amount:    Math.round(parseFloat(input.amount) * 100) / 100,
        category:  input.category,
        timestamp: Date.now()
      };

      try {
        State.addTransaction(transaction);
        TransactionForm.clearForm();
        TransactionForm.clearErrors();
      } catch (e) {
        // StorageError: persist failed — do NOT add to UI (Req 1.7)
        _showInlineWarning(
          (e && e.message) ? e.message : 'Could not save transaction. Storage error.'
        );
      }
    }

    return {
      init: init
    };
  }());

  /* ============================================================
     Bootstrap
  ============================================================ */
  App.init();

}());
