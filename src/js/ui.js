(function () {
  function ensureNotificationStyles() {
    if (document.getElementById('ui-notification-styles')) return;
    const style = document.createElement('style');
    style.id = 'ui-notification-styles';
    style.textContent = `
      .notification {
        position: fixed;
        right: 20px;
        bottom: 20px;
        min-width: 260px;
        max-width: 420px;
        padding: 12px 14px;
        margin-top: 10px;
        background: #111827;
        color: #fff;
        border-radius: 10px;
        box-shadow: 0 10px 24px rgba(2, 6, 23, 0.16);
        display: flex;
        align-items: center;
        gap: 10px;
        opacity: 0;
        transform: translateY(10px);
        transition: all 0.25s ease;
        z-index: 9999;
      }
      .notification.show { opacity: 1; transform: translateY(0); }
      .notification i { font-size: 18px; }
      .notification.success { background: #065f46; }
      .notification.error { background: #7f1d1d; }
      .notification.info { background: #1e3a8a; }
      .notification.warning { background: #92400e; }
    `;
    document.head.appendChild(style);
  }

  function showNotification(message, type = 'info', timeout = 3000) {
    try {
      ensureNotificationStyles();
      const n = document.createElement('div');
      n.className = `notification ${type}`;
      const icon = type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle';
      n.innerHTML = `<i class="fas ${icon}"></i><span>${message}</span>`;
      document.body.appendChild(n);
      // Animate in on next tick
      setTimeout(() => n.classList.add('show'), 50);
      // Auto dismiss
      const closeAfter = Math.max(1000, Number(timeout) || 3000);
      setTimeout(() => {
        n.classList.remove('show');
        setTimeout(() => n.remove(), 250);
      }, closeAfter);
    } catch (e) {
      // Fallback
      console && console.log && console.log(`[${type}]`, message);
      alert(message);
    }
  }

  function showDemoNotice(onClose) {
    // Remove sessionStorage check to allow triggering on demand
    // if (sessionStorage.getItem('demo-notice-shown')) return;

    const modalOverlay = document.createElement('div');
    modalOverlay.id = 'demo-notice-modal';
    modalOverlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.8);
      backdrop-filter: blur(12px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      opacity: 0;
      transition: opacity 0.4s ease;
    `;

    const modalContent = document.createElement('div');
    modalContent.style.cssText = `
      background: var(--bg-secondary, #ffffff);
      color: var(--text-primary, #111827);
      padding: 3.5rem;
      border-radius: 2.5rem;
      max-width: 600px;
      width: 90%;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.6);
      border: 1px solid var(--border-color, #e5e7eb);
      text-align: center;
      transform: scale(0.85);
      transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
    `;

    modalContent.innerHTML = `
      <div style="font-size: 4rem; margin-bottom: 1.5rem;">🛡️</div>
      <h2 style="margin-bottom: 2rem; font-size: 2rem; font-weight: 800; background: linear-gradient(135deg, #3b82f6, #2563eb); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">Security Notice</h2>
      <p style="margin-bottom: 3rem; line-height: 1.8; color: var(--text-secondary, #4b5563); text-align: left; font-size: 1.1rem;">
        This project is currently deployed and actively used in a private school environment. To ensure the protection and confidentiality of student information, the version presented here is a modified demo that uses static and non-sensitive data only. All functionalities are preserved for demonstration purposes, but no real user data is included or accessible in this portfolio version.
      </p>
      <button id="close-demo-notice" class="btn-primary" style="padding: 1.2rem 4rem; width: auto; height: auto; border-radius: 1.2rem; font-weight: 800; cursor: pointer; border: none; background: var(--primary-color, #2563eb); color: white; transition: all 0.3s ease; font-size: 1.1rem;">Understood, Proceed to Dashboard</button>
    `;

    modalOverlay.appendChild(modalContent);
    document.body.appendChild(modalOverlay);

    // Trigger animation
    requestAnimationFrame(() => {
      modalOverlay.style.opacity = '1';
      modalContent.style.transform = 'scale(1)';
    });

    const closeBtn = modalContent.querySelector('#close-demo-notice');
    closeBtn.addEventListener('click', () => {
      modalOverlay.style.opacity = '0';
      modalContent.style.transform = 'scale(0.85) translateY(30px)';
      setTimeout(() => {
        modalOverlay.remove();
        if (typeof onClose === 'function') {
            onClose();
        }
      }, 400);
    });
  }

  if (typeof window !== 'undefined') {
    window.showNotification = showNotification;
    window.showDemoNotice = showDemoNotice;
  }


  // Support ESM/CommonJS import if needed
  try {
    if (typeof module !== 'undefined' && module.exports) {
      module.exports = { showNotification };
    }
  } catch (_) {}
})();
