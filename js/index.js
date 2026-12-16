let currentAudio = null;
let currentAudioId = null;
let isPlaying = false;
let currentMode = 'words';
let currentSortOrder = 'old-first';
let currentCards = [];
let audioRegistry = new Map();
let audioSourceRegistry = new Map();
let playbackResetTimer = null;

const AUDIO_RESET_TIMEOUT = 12000;

function clearPlaybackResetTimer() {
  if (playbackResetTimer) {
    clearTimeout(playbackResetTimer);
    playbackResetTimer = null;
  }
}

function setPlayingState(playing, activeCardKey = null) {
  isPlaying = playing;

  const buttons = document.querySelectorAll('.play-btn');
  buttons.forEach((button) => {
    const buttonCardKey = button.dataset.cardKey;
    const isActiveButton = playing && activeCardKey && buttonCardKey === activeCardKey;

    button.disabled = playing;
    button.classList.toggle('is-playing', isActiveButton);
    button.textContent = isActiveButton
      ? 'Playing...'
      : currentMode === 'words'
        ? 'Play Word'
        : 'Play Sentence';
  });
}

function cleanupPlayback(audio = currentAudio) {
  clearPlaybackResetTimer();

  if (audio) {
    audio.onended = null;
    audio.onpause = null;
    audio.onerror = null;
    audio.onstalled = null;
    audio.onabort = null;
    audio.onwaiting = null;
    audio.oncanplay = null;
  }

  currentAudio = null;
  currentAudioId = null;
  setPlayingState(false);
}

function stopCurrentAudio() {
  if (!currentAudio) {
    cleanupPlayback(null);
    return;
  }

  const audioToStop = currentAudio;
  currentAudio = null;
  currentAudioId = null;

  audioToStop.onended = null;
  audioToStop.onpause = null;
  audioToStop.onerror = null;
  audioToStop.onstalled = null;
  audioToStop.onabort = null;
  audioToStop.onwaiting = null;
  audioToStop.oncanplay = null;

  audioToStop.pause();
  audioToStop.currentTime = 0;

  clearPlaybackResetTimer();
  setPlayingState(false);
}

function getAudioId(cardKey) {
  return `audio-${cardKey}-${currentMode}`;
}

function getAudioElement(audioId) {
  const existingAudio = audioRegistry.get(audioId);
  if (existingAudio) return existingAudio;

  const source = audioSourceRegistry.get(audioId);
  if (!source) return null;

  const audio = createAudioElement(audioId, source);
  audioRegistry.set(audioId, audio);
  document.body.appendChild(audio);
  return audio;
}

function playSound(audioId, cardKey) {
  const audio = getAudioElement(audioId);
  const playbackStatus = document.getElementById('audio-status');
  if (!audio) return;

  if (isPlaying) {
    if (currentAudioId === audioId) return;
    stopCurrentAudio();
  }

  currentAudio = audio;
  currentAudioId = audioId;
  currentAudio.currentTime = 0;

  setPlayingState(true, cardKey);
  const activeCard = currentCards.find((card) => card.key === cardKey);
  if (playbackStatus) {
    playbackStatus.textContent = 'Playing ' + (activeCard?.title || 'review audio') + '.';
  }

  playbackResetTimer = setTimeout(() => {
    cleanupPlayback(audio);
  }, AUDIO_RESET_TIMEOUT);

  audio.onended = () => {
    if (playbackStatus) playbackStatus.textContent = 'Playback finished.';
    cleanupPlayback(audio);
  };

  audio.onpause = () => {
    if (!audio.ended && currentAudioId === audioId) {
      cleanupPlayback(audio);
    }
  };

  audio.onerror = () => {
    if (playbackStatus) playbackStatus.textContent = 'This recording is unavailable.';
    cleanupPlayback(audio);
  };

  audio.onstalled = () => {
    clearPlaybackResetTimer();
    playbackResetTimer = setTimeout(() => {
      cleanupPlayback(audio);
    }, 3000);
  };

  audio.onabort = () => {
    cleanupPlayback(audio);
  };

  audio.onwaiting = () => {
    const activeButton = document.querySelector(`.play-btn[data-card-key="${cardKey}"]`);
    if (activeButton) {
      activeButton.textContent = 'Loading...';
    }
  };

  audio.oncanplay = () => {
    if (currentAudioId === audioId) {
      const activeButton = document.querySelector(`.play-btn[data-card-key="${cardKey}"]`);
      if (activeButton) {
        activeButton.textContent = 'Playing...';
      }
    }
  };

  audio.play().catch(() => {
    cleanupPlayback(audio);
  });
}

function hasSentenceAudio(card) {
  return Boolean(card.sentenceAudio);
}

function hasSentenceMode(cards) {
  return cards.some(hasSentenceAudio);
}

function playCard(cardKey) {
  const audioId = getAudioId(cardKey);
  playSound(audioId, cardKey);
}

function updateTabUI(mode) {
  const wordsTab = document.getElementById('tab-words');
  const sentencesTab = document.getElementById('tab-sentences');
  const cardContainer = document.getElementById('card-container');
  const sentenceModeAvailable = hasSentenceMode(currentCards);

  if (wordsTab) {
    const isActive = mode === 'words';
    wordsTab.classList.toggle('active', isActive);
    wordsTab.setAttribute('aria-selected', String(isActive));
    wordsTab.tabIndex = isActive ? 0 : -1;
  }

  if (sentencesTab) {
    const isActive = mode === 'sentences' && sentenceModeAvailable;
    sentencesTab.disabled = !sentenceModeAvailable || isPlaying;
    sentencesTab.setAttribute('aria-disabled', String(!sentenceModeAvailable || isPlaying));
    sentencesTab.classList.toggle('active', isActive);
    sentencesTab.setAttribute('aria-selected', String(isActive));
    sentencesTab.tabIndex = isActive ? 0 : -1;
  }

  if (wordsTab) {
    wordsTab.disabled = isPlaying;
    wordsTab.setAttribute('aria-disabled', String(isPlaying));
  }

  if (cardContainer) {
    cardContainer.setAttribute('aria-labelledby', mode === 'sentences' ? 'tab-sentences' : 'tab-words');
  }
}

function setMode(mode) {
  if (mode !== 'words' && mode !== 'sentences') return;
  if (mode === 'sentences' && !hasSentenceMode(currentCards)) return;
  if (mode === currentMode) return;
  if (isPlaying) return;

  stopCurrentAudio();
  currentMode = mode;
  updateTabUI(mode);
  renderCards();
}

function createCardButton(card) {
  const button = document.createElement('button');
  button.className = 'play-btn';
  button.type = 'button';
  button.dataset.cardKey = card.key;

  const hasAudio = currentMode === 'words'
    ? Boolean(card.wordAudio)
    : Boolean(card.sentenceAudio);

  button.textContent = currentMode === 'words' ? 'Play Word' : 'Play Sentence';
  button.disabled = !hasAudio || isPlaying;

  button.addEventListener('click', () => {
    if (!hasAudio) return;
    playCard(card.key);
  });

  return button;
}

function createCardImage(card) {
  const frame = document.createElement('div');
  frame.className = 'image-frame is-loading';
  frame.setAttribute('aria-busy', 'true');

  const image = document.createElement('img');
  image.alt = card.alt || card.title;
  image.loading = 'lazy';
  image.decoding = 'async';

  const placeholder = document.createElement('span');
  placeholder.className = 'image-placeholder';
  placeholder.textContent = 'Loading image...';
  placeholder.setAttribute('aria-hidden', 'true');

  const showError = () => {
    frame.classList.remove('is-loading');
    frame.setAttribute('aria-busy', 'false');
    placeholder.textContent = 'Image unavailable.';
    placeholder.removeAttribute('aria-hidden');
  };

  image.addEventListener('error', showError, { once: true });
  image.addEventListener('load', async () => {
    try {
      await image.decode();
      frame.classList.replace('is-loading', 'is-loaded');
      frame.setAttribute('aria-busy', 'false');
      placeholder.remove();
    } catch {
      showError();
    }
  }, { once: true });

  frame.append(image, placeholder);
  image.src = card.image;
  return frame;
}

function renderCards() {
  const container = document.getElementById('card-container');
  if (!container) return;

  container.innerHTML = '';

  const cardsToRender = currentMode === 'sentences'
    ? currentCards.filter(hasSentenceAudio)
    : currentCards.slice();

  // Each group is stored oldest first; leave the source data in that order.
  if (currentSortOrder === 'new-first') cardsToRender.reverse();

  if (cardsToRender.length === 0) {
    const emptyCard = document.createElement('article');
    emptyCard.className = 'card empty-review-card';

    const title = document.createElement('h2');
    title.className = 'card-title';
    title.textContent = 'No review cards available yet.';

    const message = document.createElement('p');
    message.className = 'card-text';
    message.textContent = 'Please choose another class or check back later.';

    emptyCard.append(title, message);
    container.appendChild(emptyCard);
    updateTabUI(currentMode);
    return;
  }

  cardsToRender.forEach((card) => {
    const article = document.createElement('article');
    article.className = 'card';

    if (card.image) {
      article.appendChild(createCardImage(card));
    }

    const body = document.createElement('div');
    body.className = 'card-body';

    const title = document.createElement('h2');
    title.className = 'card-title';

    const displayTitle = currentMode === 'words'
      ? card.title
      : (card.sentenceTitle || card.sentenceText || card.title);

    title.textContent = displayTitle;
    body.appendChild(title);

    if (
      currentMode === 'sentences' &&
      card.sentenceText &&
      card.sentenceText !== displayTitle
    ) {
      const sentence = document.createElement('p');
      sentence.className = 'card-text';
      sentence.textContent = card.sentenceText;
      body.appendChild(sentence);
    }

    body.appendChild(createCardButton(card));
    article.appendChild(body);
    container.appendChild(article);
  });

  updateTabUI(currentMode);
}

function createAudioElement(id, src) {
  const audio = document.createElement('audio');
  audio.id = id;
  audio.src = src;
  audio.preload = 'none';
  audio.dataset.cardAudio = 'true';
  return audio;
}

function renderAudioElements() {
  stopCurrentAudio();
  audioRegistry.clear();
  audioSourceRegistry.clear();

  document.querySelectorAll('audio[data-card-audio]').forEach((audio) => {
    audio.remove();
  });

  currentCards.forEach((card) => {
    if (card.wordAudio) {
      const wordId = `audio-${card.key}-words`;
      audioSourceRegistry.set(wordId, card.wordAudio);
    }

    if (card.sentenceAudio) {
      const sentenceId = `audio-${card.key}-sentences`;
      audioSourceRegistry.set(sentenceId, card.sentenceAudio);
    }
  });
}

function handleTabKeydown(event) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;

  const tabList = event.currentTarget;
  const tabs = Array.from(tabList.querySelectorAll('[role="tab"]'))
    .filter((tab) => !tab.disabled);
  const currentIndex = tabs.indexOf(document.activeElement);
  if (currentIndex === -1 || tabs.length === 0) return;

  event.preventDefault();

  let nextIndex = currentIndex;
  if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
  if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  if (event.key === 'Home') nextIndex = 0;
  if (event.key === 'End') nextIndex = tabs.length - 1;

  tabs[nextIndex].focus();
  tabs[nextIndex].click();
}

function initTabs() {
  const wordsTab = document.getElementById('tab-words');
  const sentencesTab = document.getElementById('tab-sentences');
  const tabList = wordsTab?.closest('[role="tablist"]');

  if (wordsTab) {
    wordsTab.onclick = () => setMode('words');
  }

  if (sentencesTab) {
    sentencesTab.onclick = () => setMode('sentences');
  }

  if (tabList && tabList.dataset.tabsReady !== 'true') {
    tabList.addEventListener('keydown', handleTabKeydown);
    tabList.dataset.tabsReady = 'true';
  }
}

function initSort() {
  const select = document.getElementById('review-sort');
  if (!select || select.dataset.sortReady === 'true') return;

  select.value = currentSortOrder;
  const picker = document.createElement('div');
  picker.className = 'sort-picker';
  picker.innerHTML = `
    <button id='review-sort-trigger' class='sort-trigger' type='button'
      aria-haspopup='listbox' aria-expanded='false' aria-controls='review-sort-options'
      aria-labelledby='review-sort-label review-sort-current'>
      <span class='sort-trigger-symbol' aria-hidden='true'>&uarr;</span>
      <span id='review-sort-current'>Old first</span>
      <svg class='sort-chevron' aria-hidden='true' viewBox='0 0 16 16' fill='none'>
        <path d='m4 6 4 4 4-4' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/>
      </svg>
    </button>
    <div id='review-sort-options' class='sort-menu' role='listbox' aria-labelledby='review-sort-label' hidden>
      <div class='sort-menu-heading' aria-hidden='true'>Card order <span>&#10022;</span></div>
      <button class='sort-option' type='button' role='option' data-sort-order='old-first' aria-selected='true' tabindex='-1'>
        <span class='sort-option-icon' aria-hidden='true'>
          <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'>
            <circle cx='12' cy='12' r='8.5'/><path d='M12 7v5l3 2'/>
          </svg>
        </span>
        <span class='sort-option-copy'>
          <span class='sort-option-title'>Old first</span>
          <span class='sort-option-description'>Earlier favorites</span>
        </span>
        <span class='sort-option-check' aria-hidden='true'>&check;</span>
      </button>
      <button class='sort-option' type='button' role='option' data-sort-order='new-first' aria-selected='false' tabindex='-1'>
        <span class='sort-option-icon' aria-hidden='true'>
          <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'>
            <path d='m10 3 2.5 6.5L19 12l-6.5 2.5L10 21l-2.5-6.5L1 12l6.5-2.5L10 3ZM19 2v6m-3-3h6'/>
          </svg>
        </span>
        <span class='sort-option-copy'>
          <span class='sort-option-title'>New first</span>
          <span class='sort-option-description'>Latest additions</span>
        </span>
        <span class='sort-option-check' aria-hidden='true'>&check;</span>
      </button>
    </div>
  `;

  select.after(picker);
  select.hidden = true;
  const label = document.querySelector('label[for="review-sort"]');
  label.id = 'review-sort-label';
  label.htmlFor = 'review-sort-trigger';

  const trigger = picker.querySelector('.sort-trigger');
  const menu = picker.querySelector('.sort-menu');
  const options = Array.from(picker.querySelectorAll('.sort-option'));
  const updatePicker = () => {
    picker.querySelector('#review-sort-current').textContent = select.selectedOptions[0].textContent;
    picker.querySelector('.sort-trigger-symbol').textContent = select.value === 'new-first' ? '\u2193' : '\u2191';
    options.forEach((option) => {
      option.setAttribute('aria-selected', String(option.dataset.sortOrder === select.value));
    });
  };
  const closeMenu = (returnFocus = false) => {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    picker.classList.remove('is-open');
    if (returnFocus) trigger.focus({ preventScroll: true });
  };
  const openMenu = (index = options.findIndex((option) => option.dataset.sortOrder === select.value)) => {
    menu.hidden = false;
    const triggerBounds = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - triggerBounds.bottom;
    picker.classList.toggle('opens-up', spaceBelow < menu.offsetHeight + 16 && triggerBounds.top > spaceBelow);
    trigger.setAttribute('aria-expanded', 'true');
    picker.classList.add('is-open');
    options[index].focus({ preventScroll: true });
  };

  trigger.addEventListener('click', () => {
    if (menu.hidden) openMenu();
    else closeMenu();
  });
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      closeMenu(true);
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openMenu(event.key === 'ArrowUp' ? options.length - 1 : undefined);
    }
  });
  options.forEach((option) => {
    option.addEventListener('click', () => {
      select.value = option.dataset.sortOrder;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      closeMenu(true);
    });
  });
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      closeMenu(true);
      return;
    }

    const index = options.indexOf(document.activeElement);
    let nextIndex;
    if (event.key === 'ArrowDown') nextIndex = (index + 1) % options.length;
    if (event.key === 'ArrowUp') nextIndex = (index - 1 + options.length) % options.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = options.length - 1;
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const match = options.findIndex((option) => option.querySelector('.sort-option-title').textContent.toLowerCase().startsWith(event.key.toLowerCase()));
      if (match !== -1) nextIndex = match;
    }
    if (nextIndex !== undefined) {
      event.preventDefault();
      options[nextIndex].focus();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!picker.contains(event.target) && event.target !== label) closeMenu();
  });
  picker.addEventListener('focusout', (event) => {
    if (!picker.contains(event.relatedTarget)) closeMenu();
  });

  select.addEventListener('change', () => {
    const order = select.value;
    if (!['old-first', 'new-first'].includes(order)) return;
    updatePicker();
    if (order === currentSortOrder) return;

    currentSortOrder = order;
    const container = document.getElementById('card-container');
    if (container) {
      // Move the existing cards so images and active playback stay intact.
      container.append(...Array.from(container.children).reverse());
    }
  });
  updatePicker();
  select.dataset.sortReady = 'true';
}

function updateCardPage(cards, preferredMode = currentMode) {
  const container = document.getElementById('card-container');
  if (!container || !Array.isArray(cards)) return;

  currentCards = cards;
  currentMode = preferredMode === 'sentences' && hasSentenceMode(cards)
    ? 'sentences'
    : 'words';

  renderAudioElements();
  renderCards();
}

function initCardPage(cards, defaultMode = 'words') {
  initTabs();
  initSort();
  updateCardPage(cards, defaultMode);
}

function initBackToTop() {
  const button = document.getElementById('back-to-top');
  if (!button) return;

  const updateVisibility = () => {
    button.hidden = window.scrollY < 300;
  };

  button.addEventListener('click', () => {
    document.getElementById('main-content')?.focus({ preventScroll: true });
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  });

  window.addEventListener('scroll', updateVisibility, { passive: true });
  updateVisibility();
}

document.addEventListener('DOMContentLoaded', initBackToTop);
