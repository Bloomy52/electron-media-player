import { presentations, getPresentation } from './registry.cjs';
import { setIcon } from './icons.cjs';
import { macCaption } from './chrome.cjs';

const controls = {
  stage: '#visual-stage',
  libraryList: '#library-list',
  playlist: '#playlist',
  queuePages: '#queue-pages',
  empty: '#empty',
  previous: '#previous',
  play: '#play',
  stop: '#stop',
  next: '#next',
  seek: '#seek',
  volume: '#volume',
  elapsed: '#elapsed',
  status: '#status',
};

// Presentation owns only DOM placement. Shared engines and state stay in the renderer.
export class InterfaceController {
  constructor(root, onChange, onOutline) {
    this.root = root;
    this.onChange = onChange;
    this.onOutline = onOutline;
    this.current = '8';
    this.store = root.querySelector('#control-store');
    this.shared = Object.fromEntries(
      Object.entries(controls).map(([name, selector]) => [
        name,
        root.querySelector(selector),
      ]),
    );
    this.select = document.createElement('select');
    this.select.id = 'generation';
    this.select.setAttribute('aria-label', 'Player version');
    for (const presentation of presentations)
      this.select.append(new Option(presentation.label, presentation.id));
    this.select.onchange = () => this.activate(this.select.value);
    this.observer = new ResizeObserver(() => this.drawShell());
    this.observer.observe(root);
  }
  get presentation() {
    return getPresentation(this.current);
  }
  activate(id, notify = true) {
    const presentation = getPresentation(id);
    const template = document.createElement('template');
    template.innerHTML = presentation.template;
    // Return every live control first, so none is lost with the old template.
    this.store.append(...Object.values(this.shared));
    for (const slot of template.content.querySelectorAll('[data-slot]')) {
      const control = this.shared[slot.dataset.slot];
      if (!control)
        throw new Error(`Unknown interface control: ${slot.dataset.slot}`);
      if (slot.dataset.class) control.className = slot.dataset.class;
      slot.replaceWith(control);
    }
    if (window.playerWindow.platform === 'darwin')
      this.placeMacCaption(template.content);
    const paired = this.shared.previous.classList.contains('double');
    setIcon(this.shared.previous, paired ? 'rewind' : 'previous');
    setIcon(this.shared.next, paired ? 'forward' : 'next');
    setIcon(this.shared.stop, 'stop');
    for (const child of this.root.querySelectorAll(
      ':scope > :not([data-persistent])',
    ))
      child.remove();
    this.root.prepend(template.content);
    this.root.classList.remove(`p${this.current}`);
    this.root.classList.add(`p${presentation.id}`);
    this.root.dataset.generation = presentation.id;
    this.current = presentation.id;
    this.select.value = presentation.id;
    this.shellSize = '';
    this.drawShell();
    if (notify) this.onChange(presentation.id);
  }
  // Version 8 has no title bar, so it names the strip that holds the Mac buttons.
  placeMacCaption(content) {
    const caption = content.querySelector('.caps');
    const bar =
      content.querySelector('[data-mac-caption]') || caption.parentElement;
    caption.remove();
    bar.insertAdjacentHTML('afterbegin', macCaption);
  }
  // Sculpted shells are drawn for the exact window size instead of being stretched.
  drawShell() {
    const { width, height } = this.root.getBoundingClientRect();
    const size = `${Math.round(width)}x${Math.round(height)}`;
    if (!width || size === this.shellSize) return;
    this.shellSize = size;
    const host = this.root.querySelector('[data-shell]');
    if (host)
      host.innerHTML = this.presentation.shell(
        Math.round(width),
        Math.round(height),
      );
    void window.playerWindow.outlineChanged();
    this.onOutline();
  }
  destroy() {
    this.observer.disconnect();
    this.select.onchange = null;
  }
}
