// 原生 JavaScript（无框架）：三个实验共 80 行左右，直接读就懂
(function () {
  'use strict';
  var root = document.documentElement;

  // 1) 用 SVG 生成一张 400x2400 的长图（纯 JS 数据 URI，不依赖外部图片）
  var parts = ['<svg xmlns="http://www.w3.org/2000/svg" width="400" height="2400">', '<rect width="400" height="2400" fill="#f8fbff"/>'];
  for (var i = 0; i < 24; i++) {
    var y = i * 100 + 30;
    parts.push('<rect x="24" y="' + y + '" width="352" height="72" rx="10" fill="#e0f2fe" stroke="#0288D1"/>');
    parts.push('<text x="200" y="' + (y + 44) + '" text-anchor="middle" font-size="20" fill="#0c4a6e">高数公式卡片 · 第 ' + (i + 1) + ' 行</text>');
  }
  parts.push('</svg>');
  var img = document.getElementById('longImg');
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(parts.join(''));
  img.style.display = 'block';

  var scale = 1;
  var label = document.getElementById('zoomLabel');
  function applyScale(s) {
    var w;
    if (s === 'fit') {
      w = document.getElementById('stage').clientWidth - 8;
      scale = w / 400;
    } else {
      scale = Math.min(4, Math.max(0.2, s));
      w = Math.round(400 * scale);
    }
    img.style.width = w + 'px';
    img.style.height = 'auto';
    label.textContent = Math.round((w / 400) * 100) + '%';
  }
  applyScale('fit');

  document.querySelector('.toolbar').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-zoom]');
    if (!b) return;
    var k = b.getAttribute('data-zoom');
    if (k === 'fit') applyScale('fit');
    else if (k === 'full') applyScale(1);
    else if (k === 'in') applyScale(scale * 1.25);
    else if (k === 'out') applyScale(scale / 1.25);
  });
  window.addEventListener('resize', function () { applyScale('fit'); });

  // 2) CSS 变量主题 + localStorage
  var themeLabel = document.getElementById('themeLabel');
  function syncThemeLabel() { themeLabel.textContent = '当前：' + root.getAttribute('data-theme'); }
  try {
    var saved = localStorage.getItem('trio-theme');
    if (saved === 'dark' || saved === 'light') root.setAttribute('data-theme', saved);
  } catch (_) {}
  syncThemeLabel();
  document.getElementById('themeBtn').addEventListener('click', function () {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('trio-theme', next); } catch (_) {}
    syncThemeLabel();
  });

  // 3) Hash 路由
  var routes = {
    '#ch3-l1': '第 1 讲：函数与极限 —— 邻域、等价无穷小、洛必达与两个重要极限。',
    '#ch3-l2': '第 2 讲：导数与应用 —— 链式法则、隐函数、参数方程、单调性与极值。',
    '#ch3-l3': '第 3 讲：积分与方程 —— 凑微分、分部积分、定积分应用与一阶线性微分方程。'
  };
  function onHash() {
    var h = location.hash;
    document.getElementById('routeBox').textContent = routes[h] || ('当前路由：' + (h || '默认（未匹配到实验小节）'));
  }
  window.addEventListener('hashchange', onHash);
  onHash();
})();
