(function () {
  const button = document.getElementById('rail-toggle');
  const rail = button?.closest('.rail');
  if (!rail) return;
  const mobile = matchMedia('(max-width:760px)');
  const calendar = document.querySelector('.calendar-card');
  const workspace = calendar.parentElement;
  const topbar = document.querySelector('.topbar');

  function setOpen(open) {
    rail.dataset.menuOpen = String(open);
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? '메뉴 닫기' : '메뉴 열기';
  }

  function matchScreen() {
    const calendarIsFirst = topbar.nextElementSibling === calendar;
    if (mobile.matches !== calendarIsFirst) {
      // Move the card itself so reading and keyboard navigation follow the visible order.
      const focused = document.activeElement;
      if (mobile.matches) topbar.after(calendar);
      else workspace.prepend(calendar);
      if (calendar.contains(focused)) focused.focus({preventScroll:true});
    }

    if (mobile.matches && rail.querySelector('#main-nav').contains(document.activeElement)) {
      setOpen(true);
    } else {
      setOpen(!mobile.matches);
    }
  }

  button.hidden = false;
  button.addEventListener('click', () => setOpen(button.getAttribute('aria-expanded') !== 'true'));
  mobile.addEventListener('change', matchScreen);
  matchScreen();
})();
