// ── /Users/muhammadnoor/Desktop/Code/Summer 2026 KnowFlux/knowflux.github.io/js/reader.js ──
document.addEventListener('DOMContentLoaded', function() {
// reader.js — part 1
(function() {
  // ── Guard: only run on pages with book structure ──
  if (!document.querySelector('.page-title') || !document.getElementById('reader-content')) {
    console.log('reader.js: Not a book page, skipping.');
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const book = params.get('book') || 'exploded';   // default to Exploded
  const pageNum = parseInt(params.get('page'), 10) || 1;

  console.log('Book:', book, 'Page:', pageNum);

  fetch('books.json')
    .then(function(response) {
      if (!response.ok) throw new Error('Failed to load books.json');
      return response.json();
    })
    .then(function(data) {
      window.__booksData = data; // share with script.js
      console.log('Loaded books:', data.books.length);
      // Find the book
      var bookData = data.books.find(function(b) {
        return b.id === book;
      });

      if (!bookData) {
        console.error('Book not found:', book);
        return;
      }

      // Find the page
      var page = bookData.pages.find(function(p) {
        return p.page_number === pageNum;
      });

      if (!page) {
        console.error('Page not found:', pageNum);
        return;
      }

      console.log('Found:', page.chapter_title);

      // Inject page title and subtitle
      var titleEl = document.querySelector('.page-title');
      var subtitleEl = document.querySelector('.page-subtitle');

      titleEl.textContent = 'Page ' + page.page_number;
      subtitleEl.textContent = page.chapter_title;

       var toast = document.getElementById('rdr-complete-toast');
       if (toast) {
        toast.textContent = page.chapter_title + ' \u2014 Complete!';
       }

      // Inject the content
      var contentDiv = document.getElementById('reader-content');
      contentDiv.innerHTML = page.content;

      // Update the browser tab title
      document.title = 'Page ' + page.page_number + ' | ' + bookData.title;

      // Build navigation
      var navDiv = document.querySelector('.page-footer-action');
      navDiv.innerHTML = '';

      // Previous button
      if (pageNum > 1) {
        var prevLink = document.createElement('a');
        prevLink.href = 'reader.html?book=' + book + '&page=' + (pageNum - 1);
        prevLink.className = 'comingSoonButton';
        prevLink.textContent = '⬅️';
        navDiv.appendChild(prevLink);
      }

      // Next button — always visible
      var nextLink = document.createElement('a');
      if (pageNum < bookData.pages.length) {
        nextLink.href = 'reader.html?book=' + book + '&page=' + (pageNum + 1);
        nextLink.textContent = '➡️';
      } else {
        nextLink.href = 'comingsoon.html';
        nextLink.textContent = 'COMING SOON!';
      }
      nextLink.className = 'comingSoonButton';
      navDiv.appendChild(nextLink);

      // ── Chapter-start detection (drop caps) ──
      (function detectChapterStart() {
        if (pageNum === 1) {
          document.body.classList.add('chapter-start');
        } else {
          var prevPg = bookData.pages.find(function(p) {
            return p.page_number === pageNum - 1;
          });
          if (prevPg && prevPg.chapter_title !== page.chapter_title) {
            document.body.classList.add('chapter-start');
          }
        }
        // Mark first paragraph for drop cap if chapter just started
        if (document.body.classList.contains('chapter-start')) {
          var firstP = document.querySelector('.page-content p');
          if (firstP) firstP.classList.add('rdr-drop-cap-target');
        }
      })();

      // ── Chapter-end detection (toast) ──
      var nextPg = bookData.pages.find(function(p) {
        return p.page_number === pageNum + 1;
      });
      window.__chapterEnd = nextPg
        ? (nextPg.chapter_title !== page.chapter_title)
        : true;            // no next page = end of book = end of chapter
      window.__chapterName = page.chapter_title;

      // ── Recalculate word count after content injection ──
      var contentEl = document.getElementById('reader-content');
      if (contentEl) {
        var wordCount = contentEl.innerText.trim().split(/\s+/).filter(Boolean).length;
        var readTime  = Math.max(1, Math.round(wordCount / 200));
        var timeBadge = document.querySelector('.rdr-time-badge');
        var wordBadge = document.querySelector('.rdr-word-badge');
        if (timeBadge) timeBadge.textContent = '\u23F1 ' + readTime + ' min read';
        if (wordBadge) wordBadge.textContent = wordCount.toLocaleString() + ' words';
      }
    })
    .catch(function(error) {
      console.error(error);
    });
})();
});

// ── /Users/muhammadnoor/Desktop/Code/Summer 2026 KnowFlux/knowflux.github.io/js/navigation.js ──
document.addEventListener('DOMContentLoaded', function() {
// ---------------------------------------------------------------------------
// Promo message cycling
// ---------------------------------------------------------------------------
const promoElement = document.getElementById('promo');
const promoMessages = promoElement.querySelectorAll('div');
let currentIndex = 0;

setInterval(function() {
promoMessages[currentIndex].style.display = 'none';
currentIndex = (currentIndex + 1) % promoMessages.length;
promoMessages[currentIndex].style.display = 'block';
}, 5000);

// ---------------------------------------------------------------------------
// Smart Reveal Header (hide on scroll down, show on scroll up)
// ---------------------------------------------------------------------------
const nav = document.getElementById('topMenu');
const promo = document.getElementById('promo');
let lastScrollY = window.scrollY;
let lastScrollTime = performance.now();
let upwardScrollStartedAt = 0;
let upwardIntentTimer = null;
const FAST_UPWARD_SPEED = 0.7;       // pixels per millisecond
const SUSTAINED_UPWARD_TIME = 180;   // reveal after a deliberate slower upward gesture

window.addEventListener('scroll', () => {
const now = performance.now();
const y = window.scrollY;
const deltaY = y - lastScrollY;
const elapsed = Math.max(now - lastScrollTime, 1);
const speed = Math.abs(deltaY) / elapsed;

if (deltaY > 0 && y > 100) {
    // Keep hiding on downward scroll, unchanged.
    nav.classList.add('nav-hidden');
    promo.classList.add('nav-hidden');
    upwardScrollStartedAt = 0;
    clearTimeout(upwardIntentTimer);
} else if (y <= 100) {
    // Always show the header near the top of the page.
    nav.classList.remove('nav-hidden');
    promo.classList.remove('nav-hidden');
    upwardScrollStartedAt = 0;
    clearTimeout(upwardIntentTimer);
} else if (deltaY < 0) {
    if (!upwardScrollStartedAt) upwardScrollStartedAt = now;
    if (speed >= FAST_UPWARD_SPEED || now - upwardScrollStartedAt >= SUSTAINED_UPWARD_TIME) {
    // Reveal immediately for a quick upward gesture, or after a sustained slower one.
    nav.classList.remove('nav-hidden');
    promo.classList.remove('nav-hidden');
    }
    clearTimeout(upwardIntentTimer);
    upwardIntentTimer = setTimeout(() => { upwardScrollStartedAt = 0; }, 140);
} else {
    upwardScrollStartedAt = 0;
}

lastScrollY = y;
lastScrollTime = now;
}, { passive: true });

// ---------------------------------------------------------------------------
// Desktop: Click-to-open navigation for cleaner menu interaction
// ---------------------------------------------------------------------------
function setupClickToOpenMenu() {
if (window.innerWidth <= 600) return;

// Add click handlers to all menu items with submenus
document.querySelectorAll('#topLinks li.has-submenu').forEach(li => {
    const link = li.querySelector(':scope > a');
    if (!link) return;
    
    link.addEventListener('click', function(e) {
    // Prevent navigation if this is just a menu toggle
    if (this.getAttribute('href') === '#') {
        e.preventDefault();
    }
    
    // Stop propagation to prevent triggering the document-level close handler
    e.stopPropagation();
    
    // Toggle this submenu
    li.classList.toggle('submenu-active');
    
    // Close other open submenus at the same level
    li.parentNode.querySelectorAll(':scope > li.has-submenu').forEach(otherLi => {
        if (otherLi !== li && !otherLi.contains(li)) {
        otherLi.classList.remove('submenu-active');
        }
    });
    });
});

// Close submenus when clicking outside the menu
document.addEventListener('click', function(e) {
    if (!e.target.closest('#topLinks')) {
    document.querySelectorAll('#topLinks li.has-submenu').forEach(li => {
        li.classList.remove('submenu-active');
    });
    }
});

// Close submenu when clicking on a navigation link (not a submenu toggle)
document.querySelectorAll('#topLinks li ul a').forEach(link => {
    link.addEventListener('click', function() {
    // Only close if this is NOT a submenu toggle link (href="#")
    if (this.getAttribute('href') !== '#') {
        setTimeout(() => {
        document.querySelectorAll('#topLinks li.has-submenu').forEach(li => {
            li.classList.remove('submenu-active');
        });
        }, 100);
    }
    });
});

// Fix submenu overflow (position left if goes off-screen)
function adjustSubmenuPosition() {
    document.querySelectorAll('#topLinks li.has-submenu.submenu-active > ul').forEach(subUl => {
    subUl.classList.remove('flip-left');
    const rect = subUl.getBoundingClientRect();
    if (rect.right > window.innerWidth - 50) {
        subUl.classList.add('flip-left');
    }
    });
}

document.addEventListener('click', adjustSubmenuPosition);
}
setupClickToOpenMenu();

// ---------------------------------------------------------------------------
// Mobile Nav Overlay System
// ---------------------------------------------------------------------------
const isMobile = () => window.innerWidth <= 768;

// Build a tree of nav items from the existing #topLinks ul
function extractNavItems(ul) {
const items = [];
if (!ul) return items;
ul.querySelectorAll(':scope > li').forEach(li => {
    const a = li.querySelector(':scope > a');
    const subUl = li.querySelector(':scope > ul');
    if (!a) return;
    items.push({
    text: a.textContent.trim(),
    href: a.getAttribute('href'),
    children: subUl ? extractNavItems(subUl) : []
    });
});
return items;
}

const navUl = document.querySelector('#topLinks > ul');
const navTree = extractNavItems(navUl);

// Build the overlay DOM once
const overlay = document.createElement('div');
overlay.id = 'mnav-overlay';
overlay.setAttribute('aria-hidden', 'true');
document.body.appendChild(overlay);

const panelContainer = document.createElement('div');
panelContainer.id = 'mnav-panels';
overlay.appendChild(panelContainer);

let panelStack = [];

function closeMobileNav() {
overlay.classList.remove('open');
overlay.setAttribute('aria-hidden', 'true');
document.body.style.overflow = '';
// Clear panels after transition
setTimeout(() => {
    panelContainer.innerHTML = '';
    panelStack = [];
}, 320);
}

// Tap the dark backdrop to close
overlay.addEventListener('click', function(e) {
if (e.target === overlay) closeMobileNav();
});

function showPanel(items, title) {
// Slide current panel left
if (panelStack.length > 0) {
    const cur = panelStack[panelStack.length - 1];
    cur.classList.remove('mnav-active');
    cur.classList.add('mnav-out');
}

const panel = buildPanel(items, title, panelStack.length === 0);
panelContainer.appendChild(panel);
panelStack.push(panel);

// Trigger slide-in animation
requestAnimationFrame(() => requestAnimationFrame(() => {
    panel.classList.add('mnav-active');
}));
}

function goBack() {
if (panelStack.length <= 1) {
    closeMobileNav();
    return;
}
const dying = panelStack.pop();
dying.classList.remove('mnav-active');
dying.classList.add('mnav-exit');

const prev = panelStack[panelStack.length - 1];
prev.classList.remove('mnav-out');
prev.classList.add('mnav-active');

setTimeout(() => {
    if (dying.parentNode) dying.parentNode.removeChild(dying);
}, 320);
}

function buildPanel(items, title, isRoot) {
const panel = document.createElement('div');
panel.className = 'mnav-panel';

// Header
const header = document.createElement('div');
header.className = 'mnav-header';

const actionBtn = document.createElement('button');
actionBtn.className = 'mnav-action-btn';
if (isRoot) {
    actionBtn.innerHTML = '&#x2715;'; // ✕
    actionBtn.setAttribute('aria-label', 'Close menu');
    actionBtn.addEventListener('click', closeMobileNav);
} else {
    actionBtn.innerHTML = '&#x2190; Back'; // ← Back
    actionBtn.setAttribute('aria-label', 'Back');
    actionBtn.addEventListener('click', goBack);
}
header.appendChild(actionBtn);

if (title) {
    const titleEl = document.createElement('span');
    titleEl.className = 'mnav-title';
    titleEl.textContent = title;
    header.appendChild(titleEl);
}

panel.appendChild(header);

// Items list
const ul = document.createElement('ul');
ul.className = 'mnav-list';

items.forEach(item => {
    const li = document.createElement('li');

    if (item.children.length > 0) {
    // Has sub-items — show as a button that opens the next panel
    const btn = document.createElement('button');
    btn.className = 'mnav-item mnav-has-children';
    const label = document.createElement('span');
    label.textContent = item.text;
    const arrow = document.createElement('span');
    arrow.className = 'mnav-arrow';
    arrow.innerHTML = '›';
    btn.appendChild(label);
    btn.appendChild(arrow);
    btn.addEventListener('click', () => showPanel(item.children, item.text));
    li.appendChild(btn);
    } else {
    // Leaf — navigate directly
    const a = document.createElement('a');
    a.className = 'mnav-item';
    a.href = item.href;
    a.textContent = item.text;
    a.addEventListener('click', closeMobileNav);
    li.appendChild(a);
    }

    ul.appendChild(li);
});

panel.appendChild(ul);
return panel;
}

// Add hamburger button to the nav bar
const topMenuWrap = document.querySelector('#topMenu .wrap');
if (topMenuWrap) {
const hamburger = document.createElement('button');
hamburger.id = 'mnav-hamburger';
hamburger.setAttribute('aria-label', 'Open menu');
hamburger.innerHTML = '<span></span><span></span><span></span>';
topMenuWrap.appendChild(hamburger);

hamburger.addEventListener('click', function() {
    if (!isMobile()) return;
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    // Show ALL top-level nav items as the first panel
    showPanel(navTree, null);
});
}
});

// ── /Users/muhammadnoor/Desktop/Code/Summer 2026 KnowFlux/knowflux.github.io/js/reading.js ──
document.addEventListener('DOMContentLoaded', function() {
// ---------------------------------------------------------------------------
// Scroll Progress Bar
// ---------------------------------------------------------------------------
const progressBar = document.getElementById('scroll-progress-bar');
if (progressBar) {
window.addEventListener('scroll', () => {
    const winScroll = window.pageYOffset || document.documentElement.scrollTop;
    const height = document.documentElement.scrollHeight - window.innerHeight;
    let scrolled = (winScroll / height) * 100;
    const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    if (isTouch && scrolled > 97) scrolled = 100;
    progressBar.style.height = Math.min(100, Math.max(0, scrolled)) + '%';
});
}


// ---------------------------------------------------------------------------
// Save last-read book page
// ---------------------------------------------------------------------------
const pageNum = document.querySelector('.page-title');
if (pageNum && pageNum.textContent.match(/^Page \d+/)) {
localStorage.setItem('lastBookPage', window.location.pathname + window.location.search);
}


// ---------------------------------------------------------------------------
// Reading Experience Controller
// Activates only on pages that contain .page-content (all book pages).
// No HTML files need to be modified — everything is driven from here.
// ---------------------------------------------------------------------------
(function initReadingExperience() {
const bookContent  = document.querySelector('.page-content');
const poetryContent = document.querySelector('.poetry-content');
if (!bookContent && !poetryContent) return;     // Not a reading page

const isPoetryPage = !!poetryContent;
const content = bookContent || poetryContent;   // whichever exists

document.body.classList.add('reading-page');

// ── Restore user preferences from localStorage ──
const FONT_SIZES    = ['rdr-text-sm', 'rdr-text-md', 'rdr-text-lg', 'rdr-text-xl'];
const WIDTHS        = ['rdr-width-narrow', 'rdr-width-normal', 'rdr-width-wide'];
const FONT_FAMILIES = ['rdr-font-normal', 'rdr-font-garamond', 'rdr-font-lora'];

const READING_DARK_MODE_KEY = 'knowflux-reading-dark-mode';
var savedSize  = localStorage.getItem('rdr-font-size')   || 'rdr-text-md';
var savedWidth = localStorage.getItem('rdr-width')       || 'rdr-width-normal';
var savedFont  = localStorage.getItem('rdr-font-family') || 'rdr-font-normal';
var savedFocus = localStorage.getItem('rdr-focus') === 'true';
var savedDark  = localStorage.getItem(READING_DARK_MODE_KEY) === 'true';

if (FONT_SIZES.indexOf(savedSize) === -1) savedSize = 'rdr-text-md';
if (WIDTHS.indexOf(savedWidth) === -1) savedWidth = 'rdr-width-normal';
if (FONT_FAMILIES.indexOf(savedFont) === -1) savedFont = 'rdr-font-normal';

document.body.classList.add(savedSize, savedWidth, savedFont);
if (savedFocus) document.body.classList.add('rdr-focus');
if (savedDark) document.documentElement.setAttribute('data-dark-mode', 'true');

function persistReaderPreferences() {
    var currentSize = FONT_SIZES.find(function(value) { return document.body.classList.contains(value); }) || 'rdr-text-md';
    var currentWidth = WIDTHS.find(function(value) { return document.body.classList.contains(value); }) || 'rdr-width-normal';
    var currentFont = FONT_FAMILIES.find(function(value) { return document.body.classList.contains(value); }) || 'rdr-font-normal';

    localStorage.setItem('rdr-font-size', currentSize);
    localStorage.setItem('rdr-width', currentWidth);
    localStorage.setItem('rdr-font-family', currentFont);
    localStorage.setItem('rdr-focus', document.body.classList.contains('rdr-focus'));
    localStorage.setItem(READING_DARK_MODE_KEY, document.documentElement.getAttribute('data-dark-mode') === 'true');
}

// ── Word count + reading time (only for book pages) ──
if (!isPoetryPage) {
    const words       = content.innerText.trim().split(/\s+/).filter(Boolean).length;
    const readingMins = Math.max(1, Math.round(words / 200));
    const header      = document.querySelector('.page-header-container');
    if (header) {
    const meta = document.createElement('div');
    meta.className = 'rdr-meta';
    const timeBadge = document.createElement('span');
    timeBadge.className = 'rdr-time-badge';
    timeBadge.textContent = '\u23F1 ' + readingMins + ' min read';
    const wordBadge = document.createElement('span');
    wordBadge.className = 'rdr-word-badge';
    wordBadge.textContent = words.toLocaleString() + ' words';
    meta.appendChild(timeBadge);
    meta.appendChild(wordBadge);
    header.appendChild(meta);
    }
}

// ── Three-dots toggle button ──
const toggleBtn = document.createElement('button');
toggleBtn.id = 'rdr-toolbar-toggle';
toggleBtn.setAttribute('aria-label', 'Reading settings');
toggleBtn.setAttribute('aria-expanded', 'false');
toggleBtn.innerHTML = '&#x22EE;';
document.body.appendChild(toggleBtn);

// Standalone bookmark icon: available on book pages without opening Display settings.
if (!isPoetryPage) {
    const bookmarkToggle = document.createElement('button');
    bookmarkToggle.id = 'rdr-bookmark-toggle';
    bookmarkToggle.setAttribute('aria-label', 'Bookmark this page');
    bookmarkToggle.setAttribute('aria-pressed', 'false');
    bookmarkToggle.title = 'Bookmark this page';
    bookmarkToggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.75A1.75 1.75 0 0 1 7.75 2h8.5A1.75 1.75 0 0 1 18 3.75V22l-6-4-6 4V3.75Z"/></svg>';
    document.body.appendChild(bookmarkToggle);
}

// ── Slide-over backdrop overlay ──
const settingsOverlay = document.createElement('div');
settingsOverlay.id = 'rdr-settings-overlay';
document.body.appendChild(settingsOverlay);

// ── Slide-over settings panel ──
const settingsPanel = document.createElement('div');
settingsPanel.id = 'rdr-settings-panel';
settingsPanel.setAttribute('role', 'dialog');
settingsPanel.setAttribute('aria-label', 'Reading settings');
document.body.appendChild(settingsPanel);

const panelHeader = document.createElement('div');
panelHeader.id = 'rdr-settings-header';
panelHeader.innerHTML =
    '<span id="rdr-settings-title">Display</span>' +
    '<button id="rdr-settings-close" aria-label="Close settings">&#x2715;</button>';
settingsPanel.appendChild(panelHeader);

const toolbar = document.createElement('div');
toolbar.id = 'rdr-settings-body';

// Line width section: never for poetry; also hidden on mobile
var widthSection = (isPoetryPage || (window.innerWidth <= 768)) ? '' :
    '<div class="rdr-tb-section rdr-width-section">' +
    '<div class="rdr-tb-label">Line Width</div>' +
    '<div class="rdr-btn-row">' +
        '<button class="rdr-ctrl-btn rdr-width-btn" data-width="rdr-width-narrow" aria-label="Narrow">Narrow</button>' +
        '<button class="rdr-ctrl-btn rdr-width-btn" data-width="rdr-width-normal" aria-label="Normal">Normal</button>' +
        '<button class="rdr-ctrl-btn rdr-width-btn" data-width="rdr-width-wide"   aria-label="Wide">Wide</button>' +
    '</div>' +
    '</div>';

toolbar.innerHTML =
    '<div class="rdr-tb-section">' +
    '<div class="rdr-tb-label">Text Size</div>' +
    '<div class="rdr-btn-row">' +
        '<button class="rdr-ctrl-btn rdr-size-btn" data-size="rdr-text-sm"  aria-label="Small">A\u207B</button>' +
        '<button class="rdr-ctrl-btn rdr-size-btn" data-size="rdr-text-md"  aria-label="Normal">A</button>' +
        '<button class="rdr-ctrl-btn rdr-size-btn" data-size="rdr-text-lg"  aria-label="Large">A\u207A</button>' +
        '<button class="rdr-ctrl-btn rdr-size-btn" data-size="rdr-text-xl"  aria-label="X-Large">A\u207A\u207A</button>' +
    '</div>' +
    '</div>' +
    '<div class="rdr-tb-section">' +
    '<div class="rdr-tb-label">Font</div>' +
    '<div class="rdr-btn-row rdr-font-row">' +
        '<button class="rdr-ctrl-btn rdr-font-btn" data-font="rdr-font-normal"   aria-label="Normal">Normal</button>' +
        '<button class="rdr-ctrl-btn rdr-font-btn" data-font="rdr-font-garamond" aria-label="EB Garamond" style="font-family:\'EB Garamond\',Georgia,serif">Garamond</button>' +
        '<button class="rdr-ctrl-btn rdr-font-btn" data-font="rdr-font-lora"     aria-label="Lora" style="font-family:\'Lora\',Georgia,serif">Lora</button>' +
    '</div>' +
    '</div>' +
    widthSection +
    '<div class="rdr-tb-section">' +
        '<button class="rdr-full-btn" id="rdr-focus-btn">' +
        (savedFocus ? '\u2726 Exit Focus' : '\u2726 Focus Mode') +
        '</button>' +
    '</div>' +
    '<div class="rdr-tb-section">' +
    '<button class="rdr-full-btn" id="rdr-dark-btn">' +
        '\ud83c\udf19 Dark Mode' +
    '</button>' +
    '</div>' +
    '<div class="rdr-tb-section rdr-auto-save-section">' +
    '<div class="rdr-auto-save-note" role="status">Changes save automatically</div>' +
    '<div class="rdr-shortcut-note">Alt/Option+Shift+F: Focus · Alt/Option+Shift+D: Dark</div>' +
    '</div>';

settingsPanel.appendChild(toolbar);

// Mark saved-state buttons as active
const initSizeBtn  = toolbar.querySelector('[data-size="'  + savedSize  + '"]');
const initWidthBtn = toolbar.querySelector('[data-width="' + savedWidth + '"]');
const initFontBtn  = toolbar.querySelector('[data-font="'  + savedFont  + '"]');
if (initSizeBtn)  initSizeBtn.classList.add('rdr-active');
if (initWidthBtn) initWidthBtn.classList.add('rdr-active');
if (initFontBtn)  initFontBtn.classList.add('rdr-active');
if (savedFocus) {
    const focusBtn = document.getElementById('rdr-focus-btn');
    if (focusBtn) focusBtn.classList.add('rdr-active');
}

// Open / close slide-over
function openToolbar() {
    settingsOverlay.classList.add('rdr-open');
    settingsPanel.classList.add('rdr-open');
    toggleBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
}
function closeToolbar() {
    settingsOverlay.classList.remove('rdr-open');
    settingsPanel.classList.remove('rdr-open');
    toggleBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
}

toggleBtn.addEventListener('click', function(e) {
    e.stopPropagation();
    settingsPanel.classList.contains('rdr-open') ? closeToolbar() : openToolbar();
});
settingsOverlay.addEventListener('click', closeToolbar);
document.getElementById('rdr-settings-close').addEventListener('click', closeToolbar);

// Font-family control
toolbar.querySelectorAll('.rdr-font-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
    var f = this.dataset.font;
    FONT_FAMILIES.forEach(function(c) { document.body.classList.remove(c); });
    document.body.classList.add(f);
    toolbar.querySelectorAll('.rdr-font-btn').forEach(function(b) { b.classList.remove('rdr-active'); });
    this.classList.add('rdr-active');
    persistReaderPreferences();
    }.bind(btn));
});

// Font-size control
toolbar.querySelectorAll('.rdr-size-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
    var size = this.dataset.size;
    FONT_SIZES.forEach(function(c) { document.body.classList.remove(c); });
    document.body.classList.add(size);
    toolbar.querySelectorAll('.rdr-size-btn').forEach(function(b) { b.classList.remove('rdr-active'); });
    this.classList.add('rdr-active');
    persistReaderPreferences();
    }.bind(btn));
});

// Line-width control (only if buttons exist)
toolbar.querySelectorAll('.rdr-width-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
    var w = this.dataset.width;
    WIDTHS.forEach(function(c) { document.body.classList.remove(c); });
    document.body.classList.add(w);
    toolbar.querySelectorAll('.rdr-width-btn').forEach(function(b) { b.classList.remove('rdr-active'); });
    this.classList.add('rdr-active');
    persistReaderPreferences();
    }.bind(btn));
});

// Focus mode (only if button exists)
const focusBtn = document.getElementById('rdr-focus-btn');
if (focusBtn) {
    focusBtn.setAttribute('aria-keyshortcuts', 'Alt+Shift+F');
}
function toggleFocusMode() {
    if (focusBtn) {
    var isFocus = document.body.classList.toggle('rdr-focus');
    focusBtn.textContent = isFocus ? '\u2726 Exit Focus' : '\u2726 Focus Mode';
    focusBtn.classList.toggle('rdr-active', isFocus);
    persistReaderPreferences();
    }
}
if (focusBtn) focusBtn.addEventListener('click', toggleFocusMode);

// ── Dark mode ──
const darkBtn = document.getElementById('rdr-dark-btn');
darkBtn.setAttribute('aria-keyshortcuts', 'Alt+Shift+D');
if (savedDark) darkBtn.classList.add('rdr-active');
function toggleDarkMode() {
    const isCurrentlyDark = document.documentElement.getAttribute('data-dark-mode') === 'true';
    const newState = !isCurrentlyDark;
    if (newState) {
    document.documentElement.setAttribute('data-dark-mode', 'true');
    darkBtn.classList.add('rdr-active');
    } else {
    document.documentElement.removeAttribute('data-dark-mode');
    darkBtn.classList.remove('rdr-active');
    }
    persistReaderPreferences();
}
darkBtn.addEventListener('click', toggleDarkMode);

// Alt+Shift works as Option+Shift on macOS and Alt+Shift on Windows/Linux.
document.addEventListener('keydown', function(event) {
    const target = event.target;
    const isTyping = target && (target.isContentEditable || (target.closest && target.closest('input, textarea, select')));
    if (event.repeat || isTyping || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return;

    if (event.code === 'KeyF') {
    event.preventDefault();
    toggleFocusMode();
    } else if (event.code === 'KeyD') {
    event.preventDefault();
    toggleDarkMode();
    }
});

// ── Bookmark button (only for books) ──
if (!isPoetryPage) {
    (function initBookmark() {
    var bookmarkBtn = document.getElementById('rdr-bookmark-toggle');
    if (!bookmarkBtn) return;
    var params = new URLSearchParams(window.location.search);
    var bookName = params.get('book') || '';
    var pageNum  = params.get('page') || '';
    if (!bookName || !pageNum) { bookmarkBtn.remove(); return; }
    var pageUrl = 'reader.html?book=' + bookName + '&page=' + pageNum;
    var storageKey = 'knowflux-bookmark-' + bookName;
    var currentBookmark = localStorage.getItem(storageKey);
    function updateBookmarkBtn() {
        if (currentBookmark === pageUrl) {
        bookmarkBtn.classList.add('rdr-active');
        bookmarkBtn.setAttribute('aria-pressed', 'true');
        bookmarkBtn.setAttribute('aria-label', 'Remove bookmark');
        bookmarkBtn.title = 'Bookmarked';
        } else {
        bookmarkBtn.classList.remove('rdr-active');
        bookmarkBtn.setAttribute('aria-pressed', 'false');
        bookmarkBtn.setAttribute('aria-label', 'Bookmark this page');
        bookmarkBtn.title = 'Bookmark this page';
        }
    }
    updateBookmarkBtn();
    bookmarkBtn.addEventListener('click', function() {
        if (currentBookmark === pageUrl) {
        localStorage.removeItem(storageKey);
        currentBookmark = null;
        } else {
        localStorage.setItem(storageKey, pageUrl);
        currentBookmark = pageUrl;
        }
        updateBookmarkBtn();
    });
    })();
}

// ── Keyboard arrow navigation ──
var nextHref = null;
var prevHref = null;
var footerLinks = document.querySelectorAll('.page-footer-action a');
footerLinks.forEach(function(a) {
    var href = a.getAttribute('href');
    var txt  = a.textContent.trim();
    if (txt.includes('\u27A1') || txt.includes('\u27B6') || txt.includes('\u2192')) {
    nextHref = href;
    } else if (txt.includes('\u2B05') || txt.includes('\u2190')) {
    prevHref = href;
    }
});
if (!nextHref || !prevHref) {
    var fileName  = window.location.pathname.split('/').pop();
    var pageMatch = fileName.match(/^(.+?-page)(\d+)\.html$/);
    if (pageMatch) {
    var prefix = pageMatch[1];
    var num    = parseInt(pageMatch[2], 10);
    if (!prevHref && num > 1) prevHref = prefix + (num - 1) + '.html';
    if (!nextHref)            nextHref = prefix + (num + 1) + '.html';
    }
}
document.addEventListener('keydown', function(e) {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'ArrowRight' && nextHref) window.location.href = nextHref;
    if (e.key === 'ArrowLeft'  && prevHref) window.location.href = prevHref;
});

// Chapter-start detection is now handled by reader.js

function markFirstParagraphForDropCap() {
    var pageContent = document.querySelector('.page-content');
    if (!pageContent) return;
    var firstPara = pageContent.querySelector('p');
    if (firstPara) firstPara.classList.add('rdr-drop-cap-target');
}

// Keyboard hint
var hintShown = sessionStorage.getItem('rdr-kbd-shown');
if (!hintShown && (nextHref || prevHref)) {
    var hint = document.createElement('div');
    hint.id  = 'rdr-kbd-hint';
    var parts = [];
    if (prevHref) parts.push('<kbd>\u2190</kbd> Previous');
    if (nextHref) parts.push('Next <kbd>\u2192</kbd>');
    hint.innerHTML = parts.join('&nbsp;&nbsp;&nbsp;');
    document.body.appendChild(hint);
    setTimeout(function() { hint.classList.add('rdr-visible'); }, 1400);
    setTimeout(function() {
    hint.classList.remove('rdr-visible');
    setTimeout(function() { if (hint.parentNode) hint.parentNode.removeChild(hint); }, 350);
    }, 4800);
    sessionStorage.setItem('rdr-kbd-shown', '1');
}

// ── Back-to-top button ──
var backTop = document.createElement('button');
backTop.id  = 'rdr-back-top';
backTop.setAttribute('aria-label', 'Back to top');
backTop.textContent = '\u2191';
document.body.appendChild(backTop);
backTop.addEventListener('click', function() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

// ── Chapter completion toast (only for books) ──
if (!isPoetryPage) {
    var toast        = document.createElement('div');
    toast.id         = 'rdr-complete-toast';
    toast.textContent = (window.__chapterName || 'Chapter') + ' \u2014 Complete!';
    document.body.appendChild(toast);
    var toastShown   = false;

    window.addEventListener('scroll', function() {
    var scrolled = window.pageYOffset || document.documentElement.scrollTop;
    var total    = document.documentElement.scrollHeight - window.innerHeight;
    var pct      = total > 0 ? Math.round((scrolled / total) * 100) : 0;
    if (scrolled > 400) backTop.classList.add('rdr-visible');
    else backTop.classList.remove('rdr-visible');
    if (pct >= 100 && !toastShown && window.__chapterEnd) {
        toastShown = true;
        toast.classList.add('rdr-visible');
        setTimeout(function() { toast.classList.remove('rdr-visible'); }, 3200);
    }
    });
}

})(); // end initReadingExperience
});

// ── /Users/muhammadnoor/Desktop/Code/Summer 2026 KnowFlux/knowflux.github.io/js/footer.js ──
document.addEventListener('DOMContentLoaded', function() {
// ---------------------------------------------------------------------------
// Dynamic Copyright Year (CST)
// ---------------------------------------------------------------------------
const updateYear = () => {
const yearElement = document.getElementById('copyright-year');
if (yearElement) {
    const now = new Date();
    const utcTime = now.getTime() + (now.getTimezoneOffset() * 60000);
    const cstDate = new Date(utcTime + (3600000 * -6));
    yearElement.textContent = cstDate.getFullYear();
}
};
updateYear();



// ===============================================================
// Footer Reveal on Scroll — slides in when subscribe section is visible
// ===============================================================
(function() {
const footer = document.getElementById('footer');
const copyright = document.getElementById('copyright');
const subscribe = document.getElementById('subscribe');
if (!footer || !copyright || !subscribe) return;

let revealed = false;

function attemptReveal() {
    if (revealed) return;
    const subRect = subscribe.getBoundingClientRect();
    // Reveal when the bottom of the subscribe section enters the viewport
    if (subRect.bottom <= window.innerHeight + 20) {
    revealed = true;
    setTimeout(function() {
        footer.setAttribute('data-reveal', 'true');
        copyright.setAttribute('data-reveal', 'true');
        window.removeEventListener('scroll', scrollHandler);
    }, 500);
    }
}

function scrollHandler() {
    attemptReveal();
}

window.addEventListener('scroll', scrollHandler, { passive: true });
// Also check immediately in case user loads mid-page
attemptReveal();
})();
});

// ── /Users/muhammadnoor/Desktop/Code/Summer 2026 KnowFlux/knowflux.github.io/js/random.js ──
document.addEventListener('DOMContentLoaded', function() {
// ---------------------------------------------------------------------------
// Random Poem Redirect
// ---------------------------------------------------------------------------
const randomPoemBtn = document.getElementById('random-poem-btn');
if (randomPoemBtn) {
const poems = [
    'Poetry/finalmoment.html',
    'Poetry/rhythmoftheredriver.html',
    'Poetry/sowhisperedthewind.html',
    'Poetry/symbolsofnature.html',
    'Poetry/unrestfulstillness.html'
];
randomPoemBtn.addEventListener('click', function(e) {
    e.preventDefault();
    window.location.href = poems[Math.floor(Math.random() * poems.length)];
});
}

const randomBookBtn = document.getElementById('random-book-btn');
if (randomBookBtn) {
const books = [
    'reader.html?book=exploded&page=1',
    'reader.html?book=pinnacle&page=1'
];
randomBookBtn.addEventListener('click', function(e) {
    e.preventDefault();
    window.location.href = books[Math.floor(Math.random() * books.length)];
});
}
});

// ── /Users/muhammadnoor/Desktop/Code/Summer 2026 KnowFlux/knowflux.github.io/js/main.js ──
// KnowFlux — main JS entry point
document.addEventListener('DOMContentLoaded', function() {
  // Each module self-executes or exports functions called here
  // (Your split modules will just run when the bundle loads)

  const pageCountLabels = document.querySelectorAll('.page-subtitle[data-book-id]');
  if (!pageCountLabels.length) return;

  fetch('books.json')
    .then(function(response) {
      if (!response.ok) throw new Error('Unable to load books.json');
      return response.json();
    })
    .then(function(data) {
      pageCountLabels.forEach(function(label) {
        const book = data.books.find(function(item) {
          return item.id === label.dataset.bookId;
        });
        if (!book || !Array.isArray(book.pages)) return;

        const count = book.pages.length;
        label.textContent = count + (count === 1 ? ' Page' : ' Pages');
      });
    })
    .catch(function(error) {
      console.warn('Could not update book page counts:', error);
    });
});

// ── /Users/muhammadnoor/Desktop/Code/Summer 2026 KnowFlux/knowflux.github.io/js/bookmark-navigation.js ──
// Prompt before navigating to a book when that same book has a saved bookmark.
(function initBookmarkNavigation() {
  var BOOK_NAMES = {
    exploded: 'Exploded',
    pinnacle: 'The Pinnacle of Reality'
  };

  function getBookDestination(url) {
    try {
      var destination = new URL(url, window.location.href);
      if (destination.origin !== window.location.origin || !/\/reader\.html$/.test(destination.pathname)) return null;

      var book = (destination.searchParams.get('book') || '').toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(BOOK_NAMES, book)) return null;
      return { url: destination, book: book };
    } catch (error) {
      return null;
    }
  }

  function destinationsMatch(first, second) {
    return first.pathname === second.pathname &&
      first.searchParams.get('book') === second.searchParams.get('book') &&
      first.searchParams.get('page') === second.searchParams.get('page');
  }

  function navigate(url, link) {
    if (link.target && link.target !== '_self') {
      var openedWindow = window.open(url, link.target);
      if (openedWindow) {
        openedWindow.opener = null;
        return;
      }
    }
    window.location.assign(url);
  }

  function showBookmarkPrompt(link, bookmarks, continueText, messageText) {
    var previousPrompt = document.getElementById('bookmark-navigation-overlay');
    if (previousPrompt) previousPrompt.remove();

    var overlay = document.createElement('div');
    overlay.id = 'bookmark-navigation-overlay';
    overlay.className = 'bookmark-navigation-overlay';
    overlay.setAttribute('role', 'presentation');

    var dialog = document.createElement('section');
    dialog.className = 'bookmark-navigation-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'bookmark-navigation-title');
    dialog.setAttribute('aria-describedby', 'bookmark-navigation-message');

    var title = document.createElement('h2');
    title.id = 'bookmark-navigation-title';
    title.textContent = 'Continue from your bookmark?';

    var message = document.createElement('p');
    message.id = 'bookmark-navigation-message';
    message.textContent = messageText;

    var actions = document.createElement('div');
    actions.className = 'bookmark-navigation-actions';

    var continueButton = document.createElement('button');
    continueButton.type = 'button';
    continueButton.className = 'bookmark-navigation-secondary';
    continueButton.textContent = continueText;

    bookmarks.forEach(function(bookmark) {
      var bookmarkButton = document.createElement('button');
      bookmarkButton.type = 'button';
      bookmarkButton.className = 'bookmark-navigation-primary';
      bookmarkButton.textContent = bookmarks.length === 1
        ? 'Go to bookmarked page'
        : 'Continue reading ' + BOOK_NAMES[bookmark.book];
      bookmarkButton.addEventListener('click', function() {
        finish(bookmark.url);
      });
      actions.appendChild(bookmarkButton);
    });
    actions.appendChild(continueButton);
    dialog.appendChild(title);
    dialog.appendChild(message);
    dialog.appendChild(actions);
    overlay.appendChild(dialog);

    function finish(url) {
      overlay.remove();
      navigate(url, link);
    }

    continueButton.addEventListener('click', function() {
      finish(link.href);
    });
    overlay.addEventListener('click', function(event) {
      if (event.target === overlay) finish(link.href);
    });
    dialog.addEventListener('keydown', function(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        finish(link.href);
      }
    });

    document.body.appendChild(overlay);
    var firstBookmarkButton = actions.querySelector('.bookmark-navigation-primary');
    (firstBookmarkButton || continueButton).focus();
  }

  function addPromptStyles() {
    if (document.getElementById('bookmark-navigation-styles')) return;
    var style = document.createElement('style');
    style.id = 'bookmark-navigation-styles';
    style.textContent = [
      '.bookmark-navigation-overlay{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(10,15,25,.68);backdrop-filter:blur(4px)}',
      '.bookmark-navigation-dialog{width:min(100%,460px);padding:30px;border:1px solid rgba(255,255,255,.16);border-radius:18px;background:#fff;color:#1f2937;box-shadow:0 24px 80px rgba(0,0,0,.3);font-family:Arial,sans-serif}',
      '.bookmark-navigation-dialog h2{margin:0 0 12px;font-size:1.35rem;line-height:1.3}',
      '.bookmark-navigation-dialog p{margin:0;color:#586174;line-height:1.6}',
      '.bookmark-navigation-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;margin-top:24px}',
      '.bookmark-navigation-actions button{min-height:44px;padding:10px 16px;border:0;border-radius:9px;font:600 14px Arial,sans-serif;cursor:pointer}',
      '.bookmark-navigation-primary{background:#2563eb;color:#fff}',
      '.bookmark-navigation-primary:hover{background:#1d4ed8}',
      '.bookmark-navigation-secondary{background:#eef1f5;color:#273244}',
      '.bookmark-navigation-secondary:hover{background:#e0e5ec}',
      '@media(max-width:480px){.bookmark-navigation-dialog{padding:24px}.bookmark-navigation-actions{flex-direction:column-reverse}.bookmark-navigation-actions button{width:100%}}'
    ].join('');
    document.head.appendChild(style);
  }

  addPromptStyles();
  document.addEventListener('click', function(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    var link = event.target.closest ? event.target.closest('a[href]') : null;
    if (!link || link.hasAttribute('download') || link.closest('.page-footer-action') || link.closest('#book-content')) return;

    var linkDestination = new URL(link.href, window.location.href);
    var isBooksMenuLink = link.closest('#topLinks, #mnav-overlay') && /\/aboutbook\.html$/.test(linkDestination.pathname);
    if (isBooksMenuLink) {
      var savedBookmarks = [];
      Object.keys(BOOK_NAMES).forEach(function(book) {
        var bookmarkValue = window.localStorage.getItem('knowflux-bookmark-' + book);
        if (!bookmarkValue) return;

        // Bookmark values are saved relative to the site root, not the current page.
        var bookmarkedDestination = getBookDestination(new URL(bookmarkValue, window.location.origin + '/').href);
        if (bookmarkedDestination && bookmarkedDestination.book === book) {
          savedBookmarks.push({ book: book, url: bookmarkedDestination.url.href });
        }
      });

      if (savedBookmarks.length) {
        event.preventDefault();
        showBookmarkPrompt(
          link,
          savedBookmarks,
          'View all books',
          savedBookmarks.length === 1
            ? 'You have a saved page in ' + BOOK_NAMES[savedBookmarks[0].book] + '. Continue there or view all books?'
            : 'You have saved pages in both books. Choose a bookmark or view all books.'
        );
      }
      return;
    }

    var selectedDestination = getBookDestination(linkDestination.href);
    if (!selectedDestination) return;

    var bookmarkValue = window.localStorage.getItem('knowflux-bookmark-' + selectedDestination.book);
    if (!bookmarkValue) return;

    var bookmarkedDestination = getBookDestination(new URL(bookmarkValue, window.location.origin + '/').href);
    if (!bookmarkedDestination || bookmarkedDestination.book !== selectedDestination.book) return;
    if (destinationsMatch(selectedDestination.url, bookmarkedDestination.url)) return;

    event.preventDefault();
    showBookmarkPrompt(
      link,
      [{ book: selectedDestination.book, url: bookmarkedDestination.url.href }],
      'Continue to selected page',
      'You have a saved page in ' + BOOK_NAMES[selectedDestination.book] + '. Would you like to open that page instead?'
    );
  });
})();

// ── /Users/muhammadnoor/Desktop/Code/Summer 2026 KnowFlux/knowflux.github.io/js/contents.js ──
document.addEventListener('DOMContentLoaded', function() {
// ---------------------------------------------------------------------------
// Book Contents Tab System (for contents.html and similar)
// ---------------------------------------------------------------------------
(function initBookTabs() {
const tabContainer = document.getElementById('book-tabs');
if (!tabContainer) return; // not on contents page

const tabs = tabContainer.querySelectorAll('.book-tab');
const panels = document.querySelectorAll('#book-content > .book-panel');

tabs.forEach(function(tab) {
    tab.addEventListener('click', function() {
    // Remove .active from all tabs
    tabs.forEach(function(t) { t.classList.remove('active'); });
    // Add .active to clicked tab
    this.classList.add('active');

    // Show matching panel, hide others
    const bookId = this.getAttribute('data-book');
    panels.forEach(function(panel) {
        panel.style.display = (panel.id === 'panel-' + bookId) ? 'block' : 'none';
    });
    });
});

})();
});

// ── Dynamic contents: fetch books.json and build chapter lists ──
document.addEventListener('DOMContentLoaded', function() {
  (function initDynamicContents() {
    // Only run on contents.html (has #book-content with .book-panel children)
    var panels = document.querySelectorAll('#book-content > .book-panel');
    if (!panels.length) return;

    fetch('books.json')
      .then(function(r) { return r.json(); })
      .then(function(data) {
        data.books.forEach(function(book) {
          var panel = document.getElementById('panel-' + book.id);
          if (!panel) return;

          // Group pages by chapter (preserving order)
          var chapters = {};
          var chapterOrder = [];
          book.pages.forEach(function(page) {
            var title = page.chapter_title;
            if (!chapters[title]) {
              chapters[title] = [];
              chapterOrder.push(title);
            }
            chapters[title].push(page);
          });

          // Build HTML matching the existing <details>/<summary>/<ul> pattern
          var html = '';
          chapterOrder.forEach(function(chapterTitle, i) {
            var pages = chapters[chapterTitle];
            html += '<details' + (i === 0 ? ' open' : '') + '>';
            html += '<summary>' + chapterTitle + '</summary>';
            html += '<ul>';
            pages.forEach(function(page) {
              html += '<li><a href="' + (page.url || page.file) + '">Page ' + page.page_number + '</a></li>';
            });
            html += '</ul>';
            html += '</details>';
          });

          panel.innerHTML = html;
        });

      })
      .catch(function(err) {
        console.error('Dynamic contents: could not load books.json', err);
      });
  })();
});

// ── /Users/muhammadnoor/Desktop/Code/Summer 2026 KnowFlux/knowflux.github.io/js/lore-lens.js ──
/* =========================================================
   Lore Lens — links Omni-Dex entries inside book/poetry text
   Author: KnowFlux
   =========================================================
   Reads omni-dex-data.json, finds entry names in rendered
   content, and shows a popover card on click. No backend.
   ========================================================= */

document.addEventListener('DOMContentLoaded', function () {
  'use strict';

  // Prose pages only. Poetry stopped using lore-lens when link authoring
  // moved into the admin: the server bakes [#slug] markers into page HTML
  // at save time, so nothing needs to be guessed on poetry pages.
  var CONTENT_SELECTOR = '.page-content';
  if (!document.querySelector(CONTENT_SELECTOR)) return;

  // ---------- State ----------
  var byName = {};          // lowercased name/alias -> entry
  var entriesById = {};     // id -> entry
  var matcher = null;       // compiled RegExp
  var popover = null;
  var modal = null;         // expanded full-screen card
  var activeId = null;
  var scanTimer = null;

  // ---------- Helpers ----------
  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function formatStatName(name) {
    return name.split('_').map(function (w) {
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }

  // ---------- Index ----------
  function buildIndex(data) {
    var entries = data.entries || data;

    entries.forEach(function (e) {
      var entry = {
        id: e.id,
        name: e.title,
        universe: e.universe,
        type: e.type,
        description: e.short_description,
        content: e.content,
        stats: e.stats,
        statDescriptions: e.statDescriptions || {}
      };
      entriesById[entry.id] = entry;
      [entry.name].concat(e.aliases || []).forEach(function (nm) {
        if (nm) byName[nm.toLowerCase()] = entry;
      });
    });

    var names = Object.keys(byName).sort(function (a, b) {
      return b.length - a.length; // longest first
    });
    if (!names.length) return;

    matcher = new RegExp(
      '\\b(?:' + names.map(escapeRegExp).join('|') + ')(?:s|es)?\\b',
      'gi'
    );
  }

  function entryForMatch(text) {
    var key = text.toLowerCase();
    if (byName[key]) return byName[key];
    if (key.slice(-2) === 'es' && byName[key.slice(0, -2)]) return byName[key.slice(0, -2)];
    if (key.slice(-1) === 's' && byName[key.slice(0, -1)]) return byName[key.slice(0, -1)];
    return null;
  }

  // ---------- Linkify ----------
  function linkTextNode(node, seen) {
    var text = node.nodeValue;
    if (!text || !matcher) return;

    matcher.lastIndex = 0;
    var frag = document.createDocumentFragment();
    var emitFrom = 0;
    var m;

    while ((m = matcher.exec(text)) !== null) {
      var entry = entryForMatch(m[0]);
      if (!entry) continue;
      if (seen[entry.id]) continue;   // already linked once on this page

      if (m.index > emitFrom) {
        frag.appendChild(document.createTextNode(text.slice(emitFrom, m.index)));
      }
      var span = document.createElement('span');
      span.className = 'lore-link';
      span.setAttribute('data-lore-id', entry.id);
      span.setAttribute('role', 'button');
      span.setAttribute('tabindex', '0');
      span.textContent = m[0];
      frag.appendChild(span);
      seen[entry.id] = true;
      emitFrom = matcher.lastIndex;
    }

    if (emitFrom === 0) return;
    if (emitFrom < text.length) {
      frag.appendChild(document.createTextNode(text.slice(emitFrom)));
    }
    node.parentNode.replaceChild(frag, node);
  }

  // LEGACY PATH - remove only once every page already in books.json has been
  // converted to [#slug] markers. Until then this is what keeps links working
  // on pages written before authoring moved into the admin. It is harmless on
  // new pages: server-rendered .lore-link spans are skipped by the walker and
  // pre-seed `seen`, so nothing gets linked twice.
  function scanRoot(root, seen) {
    if (!root || !matcher) return;

    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        var parent = node.parentNode;
        if (!parent) return NodeFilter.FILTER_REJECT;
        var tag = parent.nodeName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'A' || tag === 'CODE') {
          return NodeFilter.FILTER_REJECT;
        }
        if (parent.classList && parent.classList.contains('lore-link')) {
          return NodeFilter.FILTER_REJECT;
        }
        if (!node.nodeValue || !node.nodeValue.trim()) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    var nodes = [];
    var n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (n) { linkTextNode(n, seen); });
  }

  function scanAll() {
    var seen = {};
    // Seed with entries already linked so re-scans don't add duplicates.
    document.querySelectorAll('.lore-link').forEach(function (el) {
      seen[el.getAttribute('data-lore-id')] = true;
    });
    document.querySelectorAll(CONTENT_SELECTOR).forEach(function (root) {
      scanRoot(root, seen);
    });
  }

  // ---------- Popover ----------
  function ensurePopover() {
    if (popover) return popover;
    popover = document.createElement('div');
    popover.className = 'lore-popover';
    popover.setAttribute('role', 'dialog');
    popover.setAttribute('aria-label', 'Lore card');
    popover.innerHTML =
      '<button class="lore-popover-close" aria-label="Close">&times;</button>' +
      '<div class="lore-popover-tag"></div>' +
      '<h3 class="lore-popover-title"></h3>' +
      '<p class="lore-popover-desc"></p>' +
      '<div class="lore-popover-footer">' +
        '<button class="lore-popover-expand" type="button" aria-label="Expand entry">' +
          '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" ' +
            'stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
            'stroke-linejoin="round" aria-hidden="true">' +
            '<polyline points="15 3 21 3 21 9"></polyline>' +
            '<polyline points="9 21 3 21 3 15"></polyline>' +
            '<line x1="21" y1="3" x2="14" y2="10"></line>' +
            '<line x1="3" y1="21" x2="10" y2="14"></line>' +
          '</svg>' +
        '</button>' +
        '<a class="lore-popover-link" href="omni-dex.html">View in Omni-Dex &rarr;</a>' +
      '</div>';
    document.body.appendChild(popover);
    popover.querySelector('.lore-popover-close').addEventListener('click', hidePopover);
    popover.querySelector('.lore-popover-expand').addEventListener('click', function () {
      if (activeId) openModal(activeId);
    });
    return popover;
  }

  function typeLabelOf(entry) {
    return entry.type
      ? entry.type.charAt(0).toUpperCase() + entry.type.slice(1) : 'Entry';
  }

  function universeLabelOf(entry) {
    return entry.universe === 'exploded' ? 'Exploded'
      : (entry.universe ? entry.universe.charAt(0).toUpperCase() + entry.universe.slice(1) : 'KnowFlux');
  }

  function renderPopover(entry) {
    var pop = ensurePopover();
    pop.querySelector('.lore-popover-tag').textContent =
      universeLabelOf(entry) + ' | ' + typeLabelOf(entry);
    pop.querySelector('.lore-popover-title').textContent = entry.name || 'Untitled';
    pop.querySelector('.lore-popover-desc').textContent = entry.description || '';
    pop.setAttribute('data-universe', entry.universe || 'pinnacle');
  }

  function positionPopover(anchor) {
    var pop = ensurePopover();
    var r = anchor.getBoundingClientRect();
    var margin = 12;

    pop.classList.add('visible');
    pop.style.visibility = 'hidden';
    var pr = pop.getBoundingClientRect();

    var left = r.left + window.scrollX + (r.width / 2) - (pr.width / 2);
    var maxLeft = window.scrollX + document.documentElement.clientWidth - pr.width - margin;
    left = Math.max(window.scrollX + margin, Math.min(left, maxLeft));

    var top = r.bottom + window.scrollY + 8;
    if (r.bottom + pr.height + 24 > window.innerHeight && r.top - pr.height - 12 > 0) {
      top = r.top + window.scrollY - pr.height - 8;
    }
    pop.style.top = top + 'px';
    pop.style.left = left + 'px';
    pop.style.visibility = '';
  }

  function showPopover(anchor) {
    var entry = entriesById[anchor.getAttribute('data-lore-id')];
    if (!entry) return;
    activeId = anchor.getAttribute('data-lore-id');
    renderPopover(entry);
    positionPopover(anchor);
    document.querySelectorAll('.lore-link.active').forEach(function (el) {
      el.classList.remove('active');
    });
    anchor.classList.add('active');
  }

  function hidePopover() {
    if (popover) popover.classList.remove('visible');
    activeId = null;
    document.querySelectorAll('.lore-link.active').forEach(function (el) {
      el.classList.remove('active');
    });
  }

  // ---------- Expanded modal (mirrors the Omni-Dex modal) ----------
  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.className = 'lore-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Omni-Dex entry');
    modal.innerHTML =
      '<div class="lore-modal-content">' +
        '<div class="lore-modal-screen">' +
          '<div class="lore-modal-titlebar">' +
            '<span class="lore-modal-title">Title</span>' +
            '<button class="lore-modal-stats-btn" type="button">Stats</button>' +
          '</div>' +
          '<div class="lore-modal-body-wrapper">' +
            '<div class="lore-modal-body"></div>' +
            '<div class="lore-modal-stats-sidebar"><div class="lore-modal-stats-content"></div></div>' +
          '</div>' +
        '</div>' +
        '<div class="lore-modal-controls">' +
          '<button class="lore-modal-btn lore-modal-btn-close" type="button">Close</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);

    var sidebar = modal.querySelector('.lore-modal-stats-sidebar');
    var wrapper = modal.querySelector('.lore-modal-body-wrapper');

    modal.querySelector('.lore-modal-stats-btn').addEventListener('click', function () {
      sidebar.classList.toggle('open');
      wrapper.classList.toggle('sidebar-open');
    });
    modal.querySelector('.lore-modal-btn-close').addEventListener('click', hideModal);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) hideModal();
    });
    // Stat tooltips (same behavior as Omni-Dex on desktop; mobile keeps accordion behavior)
    modal.querySelector('.lore-modal-stats-content').addEventListener('click', function (e) {
      var trigger = e.target.closest ? e.target.closest('.omni-stat-trigger') : null;
      var label = e.target.closest ? e.target.closest('.omni-stat-label') : null;
      modal.querySelectorAll('.lore-stat-tooltip').forEach(function (t) { t.remove(); });

      if (trigger) {
        var statItem = trigger.closest('.omni-stat');

        if (window.innerWidth <= 768) {
          if (statItem) statItem.classList.toggle('open');
          return;
        }

        var entry = entriesById[activeId];
        var statName = trigger.getAttribute('data-stat');
        if (!entry || !entry.statDescriptions || !entry.statDescriptions[statName]) return;
        var tip = document.createElement('div');
        tip.className = 'lore-stat-tooltip';
        tip.textContent = entry.statDescriptions[statName];
        trigger.appendChild(tip);
        return;
      }

      if (!label) return;
      if (window.innerWidth <= 768) return;
      var entry = entriesById[activeId];
      var statName = label.getAttribute('data-stat');
      if (!entry || !entry.statDescriptions || !entry.statDescriptions[statName]) return;
      var tip = document.createElement('div');
      tip.className = 'lore-stat-tooltip';
      tip.textContent = entry.statDescriptions[statName];
      label.appendChild(tip);
    });
    return modal;
  }

  function buildStatsHtml(entry) {
    if (!entry.stats) return '<p>No stats available.</p>';
    var html = '';
    Object.keys(entry.stats).forEach(function (statName) {
      var value = entry.stats[statName];
      var description = entry.statDescriptions && entry.statDescriptions[statName]
        ? entry.statDescriptions[statName]
        : 'No description available.';
      html +=
        '<div class="omni-stat">' +
          '<button class="omni-stat-trigger" type="button" data-stat="' + statName + '">' +
            '<span class="omni-stat-label" data-stat="' + statName + '">' +
              formatStatName(statName) +
            '</span>' +
            '<span class="omni-stat-value">' + value + '</span>' +
          '</button>' +
          '<div class="omni-stat-bar">' +
            '<div class="omni-stat-fill" style="--target-width:' + value + '%"></div>' +
          '</div>' +
          '<div class="omni-stat-description">' + description + '</div>' +
        '</div>';
    });
    return html;
  }

  function openModal(id) {
    var entry = entriesById[id];
    if (!entry) return;
    hidePopover();
    activeId = id;

    var m = ensureModal();
    var universe = entry.universe || 'pinnacle';
    m.setAttribute('data-universe', universe);
    m.querySelector('.lore-modal-content').setAttribute('data-universe', universe);
    m.querySelector('.lore-modal-title').textContent = entry.name || 'Untitled';
    m.querySelector('.lore-modal-body').innerHTML = entry.content || entry.description || '';
    m.querySelector('.lore-modal-stats-content').innerHTML = buildStatsHtml(entry);

    m.querySelector('.lore-modal-stats-sidebar').classList.remove('open');
    m.querySelector('.lore-modal-body-wrapper').classList.remove('sidebar-open');

    document.body.classList.add('lore-modal-active');
    m.classList.add('visible');
  }

  function hideModal() {
    if (!modal) return;
    modal.classList.remove('visible');
    document.body.classList.remove('lore-modal-active');
    modal.querySelectorAll('.lore-stat-tooltip').forEach(function (t) { t.remove(); });
    activeId = null;
    document.querySelectorAll('.lore-link.active').forEach(function (el) {
      el.classList.remove('active');
    });
  }

  // ---------- Events ----------
  document.addEventListener('click', function (e) {
    var t = e.target;
    // While the modal is open, keep clicks inside it away from popover logic.
    if (modal && modal.classList.contains('visible')) {
      if (modal.contains(t)) {
        if (!(t.closest && t.closest('.omni-stat-label'))) {
          modal.querySelectorAll('.lore-stat-tooltip').forEach(function (x) { x.remove(); });
        }
        return;
      }
    }
    var link = t.closest ? t.closest('.lore-link') : null;
    if (link) {
      e.preventDefault();
      if (activeId === link.getAttribute('data-lore-id')) hidePopover();
      else showPopover(link);
      return;
    }
    if (popover && popover.contains(t)) return;
    hidePopover();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (modal && modal.classList.contains('visible')) hideModal();
      else hidePopover();
    }
    if ((e.key === 'Enter' || e.key === ' ') &&
        e.target.classList && e.target.classList.contains('lore-link')) {
      e.preventDefault();
      showPopover(e.target);
    }
  });

  window.addEventListener('scroll', function () {
    if (modal && modal.classList.contains('visible')) return;
    if (activeId) hidePopover();
  }, { passive: true });
  window.addEventListener('resize', function () {
    if (modal && modal.classList.contains('visible')) return;
    if (activeId) hidePopover();
  });

  // ---------- Observe async-injected content ----------
  function debouncedScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scanAll, 120);
  }

  function observeContainers() {
    var observer = new MutationObserver(debouncedScan);
    document.querySelectorAll(CONTENT_SELECTOR).forEach(function (el) {
      observer.observe(el, { childList: true, subtree: true });
    });
  }

  // ---------- Boot ----------
  fetch('omni-dex-data.json')
    .then(function (r) {
      if (!r.ok) throw new Error('Failed to load omni-dex-data.json');
      return r.json();
    })
    .then(function (data) {
      buildIndex(data);
      scanAll();           // catches content injected before this fetch resolved
      observeContainers(); // reader.js injects page HTML after its own fetch
    })
    .catch(function (err) {
      console.warn('Lore Lens: disabled —', err.message);
    });

});

