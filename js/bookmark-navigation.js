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
