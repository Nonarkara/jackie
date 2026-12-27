// Re-read on a return from practice, including a back/forward cache restore.
window.addEventListener('pageshow', () => {
  try {
    for (const mission of document.querySelectorAll('.mission[data-story]')) {
      const key = 'jackie:rehearsed:' + mission.dataset.story;
      mission.classList.toggle('rehearsed', sessionStorage.getItem(key) === '1');
    }
  } catch {
    // The selector and links work without storage.
  }
});
