class SlidePresentation {
  constructor() {
    this.slides = document.querySelectorAll('.slide');
    this.stage = document.getElementById('deckStage');
    this.counter = document.getElementById('counter');
    this.progress = document.getElementById('progress');
    this.notesPanel = document.getElementById('notesPanel');
    this.current = 0;
    this.setupScale();
    this.setupNav();
    const h = parseInt(location.hash.slice(1), 10);
    this.show(Number.isFinite(h) ? h - 1 : 0);
  }
  setupScale() {
    const scale = () => {
      const f = Math.min(innerWidth / 1920, innerHeight / 1080);
      this.stage.style.transform = `translate(${(innerWidth - 1920 * f) / 2}px, ${(innerHeight - 1080 * f) / 2}px) scale(${f})`;
    };
    scale(); addEventListener('resize', scale);
  }
  setupNav() {
    document.addEventListener('keydown', e => {
      if (document.body.classList.contains('editing') && e.key !== 'Escape') return;
      if (['ArrowRight', 'ArrowDown', ' ', 'PageDown'].includes(e.key)) { e.preventDefault(); this.show(this.current + 1); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); this.show(this.current - 1); }
      else if (e.key === 'Home') this.show(0);
      else if (e.key === 'End') this.show(this.slides.length - 1);
      else if (e.key === 'n' || e.key === 'N') this.notesPanel.classList.toggle('open');
    });
    let lock = false;
    addEventListener('wheel', e => {
      if (lock || Math.abs(e.deltaY) < 30) return;
      lock = true; setTimeout(() => lock = false, 700);
      this.show(this.current + (e.deltaY > 0 ? 1 : -1));
    }, { passive: true });
    let x0 = null;
    addEventListener('touchstart', e => x0 = e.touches[0].clientX, { passive: true });
    addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 50) this.show(this.current + (dx < 0 ? 1 : -1));
      x0 = null;
    });
  }
  show(i) {
    this.current = Math.max(0, Math.min(i, this.slides.length - 1));
    this.slides.forEach((s, k) => { s.classList.toggle('active', k === this.current); s.classList.toggle('visible', k === this.current); });
    this.counter.textContent = `${this.current + 1} / ${this.slides.length}`;
    this.progress.style.width = `${(this.current + 1) / this.slides.length * 100}%`;
    const n = this.slides[this.current].querySelector('.notes');
    document.getElementById('notesTitle').textContent = `Notes · slide ${this.current + 1}`;
    document.getElementById('notesText').textContent = n ? n.textContent : '';
    history.replaceState(null, '', `#${this.current + 1}`);
  }
}
const deck = new SlidePresentation();

(() => {
  const btn = document.getElementById('editToggle'), zone = document.getElementById('editHotzone');
  const KEY = 'deck-edits:' + location.pathname;
  let t = null, on = false;
  const els = () => document.querySelectorAll('.slide h1, .slide h2, .slide p, .slide li, .slide td, .slide .cap, .slide .big, .slide .t, .slide .s, .slide .c');
  try { const saved = JSON.parse(localStorage.getItem(KEY) || 'null'); if (saved) els().forEach((el, i) => { if (saved[i] != null) el.innerHTML = saved[i]; }); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...els()].map(el => el.innerHTML))); } catch (e) {} };
  const toggle = () => {
    on = !on; document.body.classList.toggle('editing', on); btn.classList.toggle('active', on);
    els().forEach(el => el.contentEditable = on ? 'true' : 'false');
    if (!on) save();
  };
  zone.addEventListener('mouseenter', () => { clearTimeout(t); btn.classList.add('show'); });
  zone.addEventListener('mouseleave', () => { t = setTimeout(() => btn.classList.remove('show'), 400); });
  btn.addEventListener('mouseenter', () => clearTimeout(t));
  btn.addEventListener('mouseleave', () => { t = setTimeout(() => btn.classList.remove('show'), 400); });
  btn.addEventListener('click', toggle);
  document.addEventListener('keydown', e => {
    if ((e.key === 'e' || e.key === 'E') && !on && !e.target.isContentEditable) toggle();
    else if (e.key === 'Escape' && on) toggle();
    else if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault(); save();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['<!DOCTYPE html>\n' + document.documentElement.outerHTML], { type: 'text/html' }));
      a.download = 'index.html'; a.click();
    }
  });
})();
