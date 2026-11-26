// Raqam maydonlarida 3 xonali ajratish: 1 250 000
(function(){
  const SEL = 'input[inputmode="decimal"],input[inputmode="numeric"]';
  const isNum = el => el && el.tagName === "INPUT" && el.matches(SEL);
  const fmt = s => {
    s = String(s ?? "").replace(/[\s  ]/g, "");
    if (!/^-?\d+([.,]\d*)?$/.test(s)) return null;
    const m = s.match(/^(-?)(\d+)([.,]\d*)?$/);
    return m[1] + m[2].replace(/\B(?=(\d{3})+(?!\d))/g, " ") + (m[3] || "");
  };
  const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const raw = el => d.get.call(el);
  const apply = el => {
    const v = raw(el), f = fmt(v); if (f == null || f === v) return;
    const pos = el.selectionStart, digits = pos == null ? null : v.slice(0, pos).replace(/\s/g, "").length;
    d.set.call(el, f);
    if (digits != null && document.activeElement === el){
      let i = 0, n = 0; while (i < f.length && n < digits){ if (f[i] !== " ") n++; i++; }
      try { el.setSelectionRange(i, i); } catch (e) {}
    }
  };
  // Dastur ichidan qiymat berilganda ham formatlansin
  Object.defineProperty(HTMLInputElement.prototype, "value", {configurable:true, enumerable:d.enumerable,
    get(){ return d.get.call(this); },
    set(v){ d.set.call(this, v); if (isNum(this)) apply(this); }});
  document.addEventListener("input", ev => { if (isNum(ev.target)) apply(ev.target); }, true);
  const all = root => root.querySelectorAll && root.querySelectorAll(SEL).forEach(apply);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1){ if (isNum(n)) apply(n); all(n); } })))
    .observe(document.documentElement, {childList:true, subtree:true});
  window.numFmt = {fmt, all};
})();
