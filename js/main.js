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