export interface AboutModalController {
  readonly element: HTMLElement;
  readonly open: () => void;
  readonly close: () => void;
  readonly isOpen: () => boolean;
}

export function createAboutModal(): AboutModalController {
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop hidden";
  backdrop.setAttribute("role", "dialog");
  backdrop.setAttribute("aria-modal", "true");
  backdrop.setAttribute("aria-labelledby", "about-modal-title");

  backdrop.innerHTML = [
    '<div class="modal-card">',
    '  <div class="modal-header">',
    '    <h2 id="about-modal-title">About This Teaching Tool</h2>',
    '    <button type="button" class="btn-ghost" data-action="close-about">Close</button>',
    '  </div>',
    '  <div class="modal-section">',
    '    <h3>Purpose &amp; Biblical Accuracy</h3>',
    '    <p>An interactive, real-time 3D teaching tool built to follow along aloud with the construction of the Tabernacle and priestly garments in <strong>Exodus 25, 26, 27, 28, and 30</strong>. Rule #1 is exact faithfulness to the <strong>English Standard Version (ESV)</strong> text, with literal readings and fallback to the Masoretic Hebrew where needed for clarity.</p>',
    '  </div>',
    '  <div class="modal-section">',
    '    <h3>Inspiration Credit</h3>',
    '    <p>Visual atmosphere and the Sinai desert setting were inspired by <a href="https://bibleview.pages.dev/" target="_blank" rel="noopener noreferrer">Bible View (bibleview.pages.dev)</a>. Whereas Bible View presents panoramic street-view perspectives of biblical places, this tool builds an explorable, real-time 3D world around Mount Sinai so a teacher can step item-by-item through the construction of the sanctuary.</p>',
    '  </div>',
    '  <div class="modal-section">',
    '    <h3>Assets, Rendering &amp; Scripture Notice</h3>',
    '    <p>All terrain elevation, Precambrian granite coloration, wind-rippled sand normal maps, boulders, and desert atmosphere are procedurally generated in real time using Three.js (WebGL2 with AgX tone mapping and physically-based Rayleigh/Mie sky lighting)—requiring zero third-party copyrighted 3D assets.</p>',
    '    <p style="margin-top:8px;font-size:12px;color:var(--text-muted);">Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.</p>',
    '  </div>',
    '</div>'
  ].join("\n");

  function open(): void {
    backdrop.classList.remove("hidden");
  }

  function close(): void {
    backdrop.classList.add("hidden");
  }

  backdrop.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    if (target === backdrop || target.dataset["action"] === "close-about") {
      close();
    }
  });

  return {
    element: backdrop,
    open,
    close,
    isOpen: () => !backdrop.classList.contains("hidden")
  };
}
