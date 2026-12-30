(() => {
  'use strict';

  const API_BASE_URL = '/notes';
  const MAX_TITLE_LENGTH = 120;
  const MAX_CONTENT_LENGTH = 2000;
  const CARD_ACCENTS = ['indigo', 'emerald', 'amber', 'sky', 'rose'];

  // DOM References
  const noteForm = document.getElementById('noteForm');
  const noteTitleInput = document.getElementById('noteTitle');
  const noteContentInput = document.getElementById('noteContent');
  const titleCount = document.getElementById('titleCount');
  const contentCount = document.getElementById('contentCount');
  const titleError = document.getElementById('titleError');
  const contentError = document.getElementById('contentError');
  const formErrorBanner = document.getElementById('formErrorBanner');
  const clearFormBtn = document.getElementById('clearFormBtn');
  const submitBtn = document.getElementById('submitBtn');

  const headerNoteCount = document.getElementById('headerNoteCount');
  const filteredCount = document.getElementById('filteredCount');
  const refreshBtn = document.getElementById('refreshBtn');
  const retryBtn = document.getElementById('retryBtn');

  const searchInput = document.getElementById('searchInput');
  const searchClearBtn = document.getElementById('searchClearBtn');

  const loadingState = document.getElementById('loadingState');
  const errorState = document.getElementById('errorState');
  const errorStateMessage = document.getElementById('errorStateMessage');
  const emptyState = document.getElementById('emptyState');
  const emptyStateTitle = document.getElementById('emptyStateTitle');
  const emptyStateMessage = document.getElementById('emptyStateMessage');
  const notesGrid = document.getElementById('notesGrid');

  const deleteModal = document.getElementById('deleteModal');
  const deleteNoteTitle = document.getElementById('deleteNoteTitle');
  const cancelDeleteBtn = document.getElementById('cancelDeleteBtn');
  const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');

  const toastContainer = document.getElementById('toastContainer');

  // Application State
  let notes = [];
  let pendingDeleteNote = null;
  let isDeleting = false;

  // --- API Helpers ---
  async function apiRequest(url, options = {}) {
    const config = {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    };

    let response;
    try {
      response = await fetch(url, config);
    } catch {
      throw new Error('Unable to reach the server. Please verify the backend is running.');
    }

    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await response.json()
      : null;

    if (!response.ok) {
      const error = new Error(
        (data && data.error) || `Request failed with status ${response.status}.`
      );
      error.status = response.status;
      error.details = data && data.details ? data.details : null;
      throw error;
    }

    return data;
  }

  async function fetchNotes({ showToastOnError = false } = {}) {
    setRefreshSpinning(true);
    if (notes.length === 0) {
      showState('loading');
    }

    try {
      const data = await apiRequest(API_BASE_URL, { method: 'GET' });
      notes = Array.isArray(data) ? data : [];
      renderNotes();
    } catch (err) {
      if (notes.length === 0) {
        errorStateMessage.textContent = err.message;
        showState('error');
      } else if (showToastOnError) {
        showToast(err.message, 'error');
      }
    } finally {
      setRefreshSpinning(false);
    }
  }

  async function createNote(payload) {
    return apiRequest(API_BASE_URL, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async function deleteNoteById(id) {
    return apiRequest(`${API_BASE_URL}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  // --- UI Helpers ---
  function showState(state) {
    loadingState.classList.toggle('hidden', state !== 'loading');
    errorState.classList.toggle('hidden', state !== 'error');
    emptyState.classList.toggle('hidden', state !== 'empty');
    notesGrid.classList.toggle('hidden', state !== 'list');
  }

  function setButtonLoading(button, isLoading, defaultLabel, loadingLabel) {
    button.disabled = isLoading;
    const spinner = button.querySelector('.spinner');
    const text = button.querySelector('.btn-text');
    if (spinner) spinner.classList.toggle('hidden', !isLoading);
    if (text) text.textContent = isLoading ? loadingLabel : defaultLabel;
  }

  function setRefreshSpinning(isSpinning) {
    refreshBtn.disabled = isSpinning;
    refreshBtn.classList.toggle('is-spinning', isSpinning);
  }

  function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'status');

    const msgSpan = document.createElement('span');
    msgSpan.textContent = message;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '\u00d7';

    const removeToast = () => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    };

    closeBtn.addEventListener('click', removeToast);
    toast.append(msgSpan, closeBtn);
    toastContainer.appendChild(toast);

    window.setTimeout(removeToast, 3600);
  }

  function updateCounters() {
    const tLen = noteTitleInput.value.length;
    const cLen = noteContentInput.value.length;

    titleCount.textContent = `${tLen} / ${MAX_TITLE_LENGTH}`;
    contentCount.textContent = `${cLen} / ${MAX_CONTENT_LENGTH}`;

    titleCount.classList.toggle('near-limit', tLen >= MAX_TITLE_LENGTH - 15);
    contentCount.classList.toggle('near-limit', cLen >= MAX_CONTENT_LENGTH - 150);
  }

  function clearFieldErrors() {
    titleError.textContent = '';
    titleError.classList.add('hidden');
    contentError.textContent = '';
    contentError.classList.add('hidden');
    noteTitleInput.classList.remove('is-invalid');
    noteContentInput.classList.remove('is-invalid');
    formErrorBanner.textContent = '';
    formErrorBanner.classList.add('hidden');
  }

  function applyFieldErrors(details = {}, generalMessage = '') {
    if (details.title) {
      titleError.textContent = details.title;
      titleError.classList.remove('hidden');
      noteTitleInput.classList.add('is-invalid');
    }
    if (details.content) {
      contentError.textContent = details.content;
      contentError.classList.remove('hidden');
      noteContentInput.classList.add('is-invalid');
    }
    if (generalMessage && !details.title && !details.content) {
      formErrorBanner.textContent = generalMessage;
      formErrorBanner.classList.remove('hidden');
    }
  }

  function validateForm() {
    const title = noteTitleInput.value.trim();
    const content = noteContentInput.value.trim();
    const details = {};

    if (!title) {
      details.title = 'Please enter a note title.';
    } else if (title.length > MAX_TITLE_LENGTH) {
      details.title = `Title must be ${MAX_TITLE_LENGTH} characters or fewer.`;
    }

    if (!content) {
      details.content = 'Please write some content for your note.';
    } else if (content.length > MAX_CONTENT_LENGTH) {
      details.content = `Content must be ${MAX_CONTENT_LENGTH} characters or fewer.`;
    }

    return {
      valid: Object.keys(details).length === 0,
      details,
      payload: { title, content },
    };
  }

  function formatRelativeDate(isoString) {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) {
      return 'Unknown date';
    }

    const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSeconds < 45) return 'Just now';
    if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
    if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;
    if (diffSeconds < 604800) return `${Math.floor(diffSeconds / 86400)}d ago`;

    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function getAccentForNote(noteId) {
    let hash = 0;
    const str = String(noteId || '');
    for (let i = 0; i < str.length; i += 1) {
      hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    return CARD_ACCENTS[hash % CARD_ACCENTS.length];
  }

  function createTrashIcon() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const paths = [
      ['polyline', { points: '3 6 5 6 21 6' }],
      ['path', { d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' }],
      ['path', { d: 'M10 11v6' }],
      ['path', { d: 'M14 11v6' }],
      ['path', { d: 'M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2' }],
    ];

    paths.forEach(([tag, attrs]) => {
      const el = document.createElementNS(svgNS, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      svg.appendChild(el);
    });

    return svg;
  }

  function buildNoteCard(note) {
    const card = document.createElement('article');
    card.className = 'note-card';
    card.dataset.accent = getAccentForNote(note.id);
    card.dataset.id = note.id;

    const header = document.createElement('div');
    header.className = 'note-card-header';

    const title = document.createElement('h3');
    title.className = 'note-title';
    title.textContent = note.title;
    header.appendChild(title);

    const content = document.createElement('p');
    content.className = 'note-content';
    content.textContent = note.content;

    const footer = document.createElement('div');
    footer.className = 'note-card-footer';

    const timeEl = document.createElement('time');
    timeEl.className = 'note-meta';
    timeEl.dateTime = note.createdAt || '';
    timeEl.textContent = formatRelativeDate(note.createdAt);
    const parsedDate = new Date(note.createdAt);
    if (!Number.isNaN(parsedDate.getTime())) {
      timeEl.title = parsedDate.toLocaleString();
    }

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'btn-delete-note';
    deleteBtn.setAttribute('aria-label', `Delete note "${note.title}"`);
    deleteBtn.appendChild(createTrashIcon());
    const deleteLabel = document.createElement('span');
    deleteLabel.textContent = 'Delete';
    deleteBtn.appendChild(deleteLabel);
    deleteBtn.addEventListener('click', () => openDeleteModal(note));

    footer.append(timeEl, deleteBtn);
    card.append(header, content, footer);
    return card;
  }

  function renderNotes() {
    const query = searchInput.value.trim().toLowerCase();
    searchClearBtn.classList.toggle('hidden', query.length === 0);

    headerNoteCount.textContent = `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`;

    const visibleNotes = query
      ? notes.filter(
          (note) =>
            note.title.toLowerCase().includes(query) ||
            note.content.toLowerCase().includes(query)
        )
      : notes;

    filteredCount.textContent = String(visibleNotes.length);

    if (visibleNotes.length === 0) {
      if (query) {
        emptyStateTitle.textContent = 'No matching notes';
        emptyStateMessage.textContent = `No notes matched "${searchInput.value.trim()}". Try a different keyword.`;
      } else {
        emptyStateTitle.textContent = 'No notes yet';
        emptyStateMessage.textContent = 'Create your first note using the form to get started.';
      }
      showState('empty');
      return;
    }

    const fragment = document.createDocumentFragment();
    visibleNotes.forEach((note) => fragment.appendChild(buildNoteCard(note)));
    notesGrid.replaceChildren(fragment);
    showState('list');
  }

  // --- Delete Modal ---
  function openDeleteModal(note) {
    pendingDeleteNote = note;
    deleteNoteTitle.textContent = `"${note.title}"`;
    deleteModal.classList.remove('hidden');
    cancelDeleteBtn.focus();
  }

  function closeDeleteModal() {
    if (isDeleting) return;
    pendingDeleteNote = null;
    deleteModal.classList.add('hidden');
  }

  async function handleConfirmDelete() {
    if (!pendingDeleteNote || isDeleting) return;

    isDeleting = true;
    const noteToDelete = pendingDeleteNote;
    setButtonLoading(confirmDeleteBtn, true, 'Delete Note', 'Deleting...');

    try {
      await deleteNoteById(noteToDelete.id);
      notes = notes.filter((n) => n.id !== noteToDelete.id);
      renderNotes();
      showToast('Note deleted successfully.');
      isDeleting = false;
      closeDeleteModal();
    } catch (err) {
      showToast(err.message, 'error');
      isDeleting = false;
    } finally {
      setButtonLoading(confirmDeleteBtn, false, 'Delete Note', 'Deleting...');
    }
  }

  // --- Event Listeners ---
  noteForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFieldErrors();

    const validation = validateForm();
    if (!validation.valid) {
      applyFieldErrors(validation.details);
      if (validation.details.title) {
        noteTitleInput.focus();
      } else {
        noteContentInput.focus();
      }
      return;
    }

    setButtonLoading(submitBtn, true, 'Add Note', 'Saving...');
    try {
      const createdNote = await createNote(validation.payload);
      notes.unshift(createdNote);
      noteForm.reset();
      updateCounters();
      renderNotes();
      showToast('Note added successfully.');
      noteTitleInput.focus();
    } catch (err) {
      applyFieldErrors(err.details || {}, err.message);
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(submitBtn, false, 'Add Note', 'Saving...');
    }
  });

  noteTitleInput.addEventListener('input', () => {
    updateCounters();
    if (noteTitleInput.classList.contains('is-invalid')) {
      titleError.classList.add('hidden');
      noteTitleInput.classList.remove('is-invalid');
    }
  });

  noteContentInput.addEventListener('input', () => {
    updateCounters();
    if (noteContentInput.classList.contains('is-invalid')) {
      contentError.classList.add('hidden');
      noteContentInput.classList.remove('is-invalid');
    }
  });

  noteContentInput.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      noteForm.requestSubmit();
    }
  });

  clearFormBtn.addEventListener('click', () => {
    noteForm.reset();
    clearFieldErrors();
    updateCounters();
    noteTitleInput.focus();
  });

  searchInput.addEventListener('input', renderNotes);
  searchClearBtn.addEventListener('click', () => {
    searchInput.value = '';
    renderNotes();
    searchInput.focus();
  });

  refreshBtn.addEventListener('click', () => fetchNotes({ showToastOnError: true }));
  retryBtn.addEventListener('click', () => fetchNotes({ showToastOnError: true }));

  cancelDeleteBtn.addEventListener('click', closeDeleteModal);
  confirmDeleteBtn.addEventListener('click', handleConfirmDelete);
  deleteModal.addEventListener('click', (event) => {
    if (event.target === deleteModal) {
      closeDeleteModal();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !deleteModal.classList.contains('hidden')) {
      closeDeleteModal();
    }
  });

  // Initial Load
  updateCounters();
  fetchNotes();
})();
