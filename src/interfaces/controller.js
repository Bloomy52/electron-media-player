import { presentations, getPresentation } from './registry.cjs';
import { decorateIcons } from './icons.cjs';

// Presentation owns only DOM placement. Shared engines and state stay in the renderer.
export class InterfaceController {
  constructor(root, onChange) {
    this.root = root;
    this.onChange = onChange;
    this.current = '8';
    const selectors = {
      header: 'header',
      menu: '.menubar',
      navigation: 'nav',
      now: '#now-view',
      library: '#library-view',
      playlist: 'aside',
      track: '.track-info',
      seek: '.seek-row',
      footer: 'footer',
      status: '#status',
    };
    this.shared = Object.fromEntries(
      Object.entries(selectors).map(([name, selector]) => [
        name,
        root.querySelector(selector),
      ]),
    );
    const label = document.createElement('label');
    label.className = 'generation-selector';
    label.textContent = 'Player version';
    this.select = document.createElement('select');
    this.select.id = 'generation';
    this.select.setAttribute('aria-label', 'Electron Media Player generation');
    for (const presentation of presentations) {
      const option = document.createElement('option');
      option.value = presentation.id;
      option.textContent = presentation.label;
      this.select.append(option);
    }
    label.append(this.select);
    this.shared.generation = label;
    this.shared.header.append(label);
    this.shared.libraryHeading = root.querySelector(
      '#library-view > .section-title',
    );
    this.shared.libraryIntro = root.querySelector('.library-intro');
    this.shared.libraryList = root.querySelector('#library-list');
    this.shared.transport = root.querySelector('.transport');
    this.shared.volume = root.querySelector('.volume');
    this.shared.wordmark = root.querySelector('.wordmark');
    this.shared.footer.append(
      this.shared.transport,
      this.shared.volume,
      this.shared.wordmark,
    );
    this.select.onchange = () => this.activate(this.select.value);
  }
  activate(id, notify = true) {
    const retainFocus = document.activeElement === this.select;
    const presentation = getPresentation(id);
    // Reconstitute the WMP 8 footer/header when returning from split console layouts.
    if (presentation.id === '8') {
      this.shared.footer.append(
        this.shared.transport,
        this.shared.volume,
        this.shared.wordmark,
      );
      this.shared.header.append(this.shared.generation);
    }
    const template = document.createElement('template');
    template.innerHTML = presentation.template;
    for (const slot of template.content.querySelectorAll('[data-slot]')) {
      const component = this.shared[slot.dataset.slot];
      if (!component)
        throw new Error(`Unknown interface component: ${slot.dataset.slot}`);
      slot.replaceWith(component);
    }
    if (presentation.libraryTemplate) {
      const library = document.createElement('template');
      library.innerHTML = presentation.libraryTemplate;
      for (const slot of library.content.querySelectorAll('[data-slot]'))
        slot.replaceWith(this.shared[slot.dataset.slot]);
      this.shared.library.replaceChildren(library.content);
    } else
      this.shared.library.replaceChildren(
        this.shared.libraryHeading,
        this.shared.libraryIntro,
        this.shared.libraryList,
      );
    if (this.shared.management)
      this.shared.library.prepend(this.shared.management);
    this.root.replaceChildren(template.content);
    if (this.shared.playback) this.shared.status.before(this.shared.playback);
    this.root.dataset.generation = presentation.id;
    this.root.dataset.listHidden = 'false';
    this.root.dataset.nowDisplay = 'visualization';
    decorateIcons(this.root);
    this.current = presentation.id;
    this.select.value = presentation.id;
    if (retainFocus) this.select.focus({ preventScroll: true });
    if (notify) this.onChange(presentation.id);
  }
  destroy() {
    this.select.onchange = null;
  }
}
