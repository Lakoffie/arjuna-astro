(function () {
  const tabs = document.querySelectorAll('.menu-filter-bar .tab-btn');
  const groups = document.querySelectorAll('.menu-group');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');

      const filter = tab.getAttribute('data-filter');
      groups.forEach((group) => {
        const match = filter === 'all' || group.getAttribute('data-group') === filter;
        group.style.display = match ? '' : 'none';
      });
    });
  });
})();
