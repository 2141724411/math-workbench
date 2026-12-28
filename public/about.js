(() => {
  const root = document.documentElement;
  const KEY = 'about-theme';

  const readStored = () => {
    try {
      const saved = localStorage.getItem(KEY);
      return saved === 'dark' || saved === 'light' ? saved : null;
    } catch {
      return null;
    }
  };

  const store = (theme) => {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* 隐私模式或存储受限时忽略，仅本次会话生效 */
    }
  };

  const syncButtons = (theme) => {
    const next = theme === 'dark' ? '浅色' : '深色';
    document.querySelectorAll('[data-toggle-theme]').forEach((btn) => {
      btn.textContent = next;
      btn.setAttribute('aria-label', `切换到${next}主题`);
    });
  };

  const current = () => (root.dataset.theme === 'dark' ? 'dark' : 'light');

  const apply = (theme, persist) => {
    root.dataset.theme = theme;
    syncButtons(theme);
    if (persist) store(theme);
  };

  // 首屏绘制前先把主题定下来，避免闪一下浅色
  root.dataset.theme = readStored() || 'light';

  const init = () => {
    apply(current(), false);
    document.querySelectorAll('[data-toggle-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        apply(current() === 'dark' ? 'light' : 'dark', true);
      });
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
