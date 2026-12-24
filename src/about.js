import { decorateIcons } from './interfaces/icons.cjs';
// Kept outside the replaceable presentation so every generation shares one modal.
export function setupAboutDialog(getGeneration, closeMenus, reportError) {
  const dialog = document.createElement('dialog');
  dialog.id = 'about-dialog';
  dialog.className = 'about-dialog';
  dialog.setAttribute('aria-labelledby', 'about-title');
  dialog.innerHTML = `
    <div class="about-titlebar">About Electron Media Player</div>
    <div class="about-content">
      <div class="about-brand"><span class="emblem" aria-hidden="true">▶</span><div class="about-heading"><h1 id="about-title">Electron Media Player</h1><p data-about="interface"></p></div></div>
      <dl></dl>
      <p data-about="description"></p>
      <div class="about-project"><p data-about="copyright"></p><p data-about="license"></p></div>
      <p class="about-credits">This software uses code of FFmpeg (ffmpeg.org), Copyright © 2000–2026 the FFmpeg developers, and the LAME MP3 encoder (lame.sourceforge.io). Both are licensed under the GNU LGPL; license texts are included with the app.</p>
      <p class="about-disclaimer">This is an independently developed project. This project is not affiliated with, endorsed by, or sponsored by Microsoft.</p>
    </div>
    <form method="dialog" class="about-actions"><button autofocus>OK</button></form>`;
  document.body.append(dialog);
  decorateIcons(dialog);
  let opener;
  let pending = false;
  const fill = (field, text) => {
    dialog.querySelector(`[data-about="${field}"]`).textContent = text;
  };
  async function open() {
    if (dialog.open || pending) return;
    pending = true;
    opener = document.activeElement;
    const menuSummary = opener?.closest('details')?.querySelector('summary');
    if (menuSummary) opener = menuSummary;
    closeMenus();
    try {
      const info = await window.playerFiles.about();
      dialog.dataset.generation = getGeneration();
      fill(
        'interface',
        `Selected interface: Electron Media Player ${getGeneration() === '7' ? '7 / 7.1' : getGeneration()}`,
      );
      fill('description', info.description);
      const copyright = info.copyright.replace(/\(c\)/i, '©');
      fill('copyright', copyright.endsWith('.') ? copyright : `${copyright}.`);
      fill('license', `Licensed under the ${info.license} License.`);
      const list = dialog.querySelector('dl');
      list.replaceChildren();
      for (const [label, value] of [
        ['Application version', info.version],
        ['Electron', info.electron],
        ['Chromium', info.chromium],
        ['Node.js', info.node],
      ]) {
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = label;
        detail.textContent = value;
        list.append(term, detail);
      }
      dialog.showModal();
    } catch (error) {
      reportError(`Unable to open About: ${error.message}`);
    } finally {
      pending = false;
    }
  }
  // Keep player/visualization shortcuts out of the modal; preserve native Tab/Escape.
  dialog.addEventListener('keydown', (event) => event.stopPropagation());
  dialog.addEventListener('close', () => {
    if (!dialog.open && opener?.isConnected)
      opener.focus({ preventScroll: true });
  });
  const unsubscribe = window.playerFiles.onAboutRequest(open);
  return { open, isOpen: () => dialog.open, destroy: unsubscribe };
}
