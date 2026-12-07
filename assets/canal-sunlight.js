(function () {
  const minute = 60_000;
  const day = 24 * 60 * minute;
  const koreaOffset = 9 * 60 * minute;
  const latitude = 37.5665 * Math.PI / 180;
  const longitude = 126.9780;
  const horizon = 90.833 * Math.PI / 180;

  // NOAA solar position equations: https://gml.noaa.gov/grad/solcalc/solareqns.PDF
  function seoulSunTimes(koreaDate) {
    const year = new Date(koreaDate).getUTCFullYear();
    const startOfYear = Date.UTC(year, 0, 1);
    const yearLength = Date.UTC(year + 1, 0, 1) - startOfYear;
    const angle = 2 * Math.PI * (koreaDate - startOfYear) / yearLength;
    const equationOfTime = 229.18 * (0.000075 + 0.001868 * Math.cos(angle) - 0.032077 * Math.sin(angle)
      - 0.014615 * Math.cos(2 * angle) - 0.040849 * Math.sin(2 * angle));
    const declination = 0.006918 - 0.399912 * Math.cos(angle) + 0.070257 * Math.sin(angle)
      - 0.006758 * Math.cos(2 * angle) + 0.000907 * Math.sin(2 * angle)
      - 0.002697 * Math.cos(3 * angle) + 0.00148 * Math.sin(3 * angle);
    const hourAngle = Math.acos(Math.cos(horizon) / (Math.cos(latitude) * Math.cos(declination))
      - Math.tan(latitude) * Math.tan(declination)) * 180 / Math.PI;
    const noon = 720 - 4 * longitude - equationOfTime;
    return {
      sunrise: koreaDate + Math.round(noon - 4 * hourAngle) * minute,
      sunset: koreaDate + Math.round(noon + 4 * hourAngle) * minute,
    };
  }

  const root = document.documentElement;
  const themeColor = document.querySelector('meta[name="theme-color"]');

  function applyTheme(theme) {
    root.dataset.canalTheme = theme;
    if (themeColor) themeColor.content = theme === 'day' ? '#142e2e' : '#101c32';
  }

  if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    const preview = new URLSearchParams(location.search);
    const theme = preview.get('theme');
    if (preview.get('test') === 'canal-editorial' && (theme === 'day' || theme === 'night')) {
      applyTheme(theme);
      return;
    }
  }

  let changeTimer;
  function refreshTheme() {
    clearTimeout(changeTimer);
    const now = Date.now();
    // Represent the Seoul calendar date at nominal UTC midnight for the solar formula.
    const koreaDate = Math.floor((now + koreaOffset) / day) * day;
    const { sunrise, sunset } = seoulSunTimes(koreaDate);
    const daylight = now >= sunrise && now < sunset;
    applyTheme(daylight ? 'day' : 'night');

    const nextChange = now < sunrise ? sunrise : daylight ? sunset : seoulSunTimes(koreaDate + day).sunrise;
    changeTimer = setTimeout(refreshTheme, nextChange - now);
  }

  refreshTheme();
  window.addEventListener('pageshow', refreshTheme);
  window.addEventListener('focus', refreshTheme);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshTheme();
  });
})();
