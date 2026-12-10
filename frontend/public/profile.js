// 三段观察路线的原高程：现场副本据此核对。
// 默认 v1 原版；?version=v2 或 #v2 查看主站补发的更正版（东谷终点改为 131 米）。
(function () {
  var VERSIONS = {
    v1: [
      ['北坡', 116, 238],
      ['山脊', 238, 351],
      ['东谷', 351, 127]
    ],
    v2: [
      ['北坡', 116, 238],
      ['山脊', 238, 351],
      ['东谷', 351, 131]
    ]
  };

  function normalizeVersion(raw) {
    var value = String(raw || '').toLowerCase();
    if (value === 'v2' || value === '2' || value === '更正版' || value === '新版' || value === '131') {
      return 'v2';
    }
    return 'v1';
  }

  function renderProfile(container, version) {
    var key = normalizeVersion(version);
    var list = document.createElement('ol');
    list.setAttribute('data-version', key);
    for (var index = 0; index < VERSIONS[key].length; index += 1) {
      var segment = VERSIONS[key][index];
      var row = document.createElement('li');
      row.textContent = segment[0] + '：' + segment[1] + ' 至 ' + segment[2] + ' 米';
      list.append(row);
    }
    container.replaceChildren(list);
  }

  window.renderProfile = renderProfile;
  window.ROADBOOK_SEGMENTS = VERSIONS;
})();
