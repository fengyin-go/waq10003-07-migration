// 现场路线图册：classic 脚本，旧站点部署与 file:// 本地副本共用。
// 剖面模块在用户点击「查看沿线剖面」之后才挂载，点击之前不发起 profile.js 请求。
(function () {
  var button = document.querySelector('#open');
  var container = document.querySelector('#profile');
  var versionBadge = document.querySelector('#version');
  if (!button || !container) return;

  function normalizeVersion(raw) {
    var value = String(raw || '').toLowerCase();
    if (value === 'v2' || value === '2' || value === '更正版' || value === '新版' || value === '131') {
      return 'v2';
    }
    return 'v1';
  }

  function currentVersion() {
    var query = '';
    try {
      query = new URLSearchParams(window.location.search).get('version') || '';
    } catch (error) {
      query = '';
    }
    var hash = String(window.location.hash || '').replace(/^#/, '');
    return normalizeVersion(query || hash || 'v1');
  }

  var version = currentVersion();
  var versionText = version === 'v2' ? 'v2 更正版' : 'v1 原版';
  if (versionBadge) {
    versionBadge.textContent = '副本版本：' + versionText;
    versionBadge.setAttribute('data-version', version);
  }
  document.documentElement.setAttribute('data-version', version);

  function render() {
    if (typeof window.renderProfile === 'function') {
      window.renderProfile(container, version);
      return true;
    }
    return false;
  }

  function loadProfile() {
    if (render()) return;
    var script = document.createElement('script');
    script.src = './profile.js';
    script.async = true;
    script.onload = function () {
      if (!render()) {
        container.textContent = '沿线剖面不可用';
      }
    };
    script.onerror = function () {
      container.textContent = '沿线剖面加载失败';
    };
    document.head.appendChild(script);
  }

  button.addEventListener('click', loadProfile);
})();
