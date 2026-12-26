(() => {
  const tablist = document.querySelector('[role="tablist"]');
  const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
  const shortcuts = document.querySelectorAll('.v86-inventory-strip button');

  function select(panelId) {
    for (const tab of tabs) {
      const id = tab.getAttribute('aria-controls');
      const active = id === panelId;
      tab.setAttribute('aria-selected', active);
      tab.tabIndex = active ? 0 : -1;
      tab.classList.toggle('is-active', active);
      document.getElementById(id).hidden = !active;
    }

    for (const shortcut of shortcuts) {
      const active = shortcut.getAttribute('aria-controls') === panelId;
      shortcut.setAttribute('aria-pressed', active);
      shortcut.classList.toggle('is-active', active);
    }
  }

  for (const button of [...tabs, ...shortcuts]) {
    button.addEventListener('click', () => select(button.getAttribute('aria-controls')));
  }

  tablist.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(event.target);
    if (index === -1) return;

    let next;
    switch (event.key) {
      case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
      case 'ArrowRight': next = (index + 1) % tabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = tabs.length - 1; break;
      default: return;
    }

    event.preventDefault();
    select(tabs[next].getAttribute('aria-controls'));
    tabs[next].focus();
  });
})();
