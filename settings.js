"use strict";

(() => {
  const KEY = "tokimachi.access", HERE = "/tokimachi/", root = document.documentElement;
  const CHOICES = [
    ["Text size", "text", [["", "100%"], ["125", "125%"], ["150", "150%"], ["200", "200%"]]],
    ["Colors", "theme", [["", "Same as my device"], ["light", "Light"], ["dark", "Dark"]]],
    ["Contrast", "contrast", [["", "Same as my device"], ["normal", "Normal"], ["more", "High"]]],
  ];
  const SWITCHES = [
    ["Reading", [["read", "on", "Easier to read", "More space between letters and lines, and a clearer font if your device has one."], ["links", "on", "Underline every link"]]],
    ["Movement", [["motion", "off", "Stop movement and live updates", "Countdowns and the list stand still until you come back or reload."]]],
  ];
  const ALLOWED = {};
  for (const [, name, list] of CHOICES) ALLOWED[name] = list.map((x) => x[0]).filter(Boolean);
  for (const [, list] of SWITCHES) for (const [name, value] of list) ALLOWED[name] = [value];
  const clean = (o) => { const r = {}; for (const k of Object.keys(ALLOWED)) if (o && ALLOWED[k].includes(o[k])) r[k] = o[k]; return r; };
  const stored = () => { try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return {}; } };
  const more = matchMedia("(prefers-contrast: more)");
  const bars = [...document.querySelectorAll('meta[name="theme-color"]')], shades = bars.map((m) => m.content);
  let now = stored(), panel = null, said = null, beside = false;

  function apply() {
    const on = Object.assign({}, now, { contrast: now.contrast || (more.matches ? "more" : "") });
    for (const k of Object.keys(ALLOWED)) if (on[k]) root.dataset[k] = on[k]; else delete root.dataset[k];
    bars.forEach((m, i) => { m.content = now.theme ? shades[now.theme === "dark" ? 1 : 0] : shades[i]; });
  }
  function save() {
    try { if (Object.keys(now).length) localStorage.setItem(KEY, JSON.stringify(now)); else localStorage.removeItem(KEY); return true; } catch (e) { return false; }
  }
  function say(text) { said.textContent = ""; setTimeout(() => { said.textContent = text; }, 60); }
  function keep(text) {
    apply();
    if (!save()) say("Applied, but this browser does not let the page remember it."); else if (text) say(text);
  }
  function show() { panel.querySelectorAll("input").forEach((i) => { i.checked = (now[i.name] || "") === i.value; }); }

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function button(cls, what, text, label) {
    const b = el("button", cls, text); b.type = "button"; b.dataset.access = what; if (label) b.setAttribute("aria-label", label);
    return b;
  }
  function field(type, name, value, text, small) {
    const l = el("label"), i = el("input"), s = el("span", "", text);
    i.type = type; i.name = name; i.value = value;
    if (small) s.append(" ", el("small", "", small));
    l.append(i, s);
    return l;
  }
  function group(title, fields) { const f = el("fieldset"); f.append(el("legend", "", title), ...fields); return f; }
  function link(page, text) { const a = el("a", "", text); a.href = HERE + page; return a; }
  function build() {
    const d = el("dialog", "access"), h = el("h2", "", "Accessibility"), foot = el("div", "access-foot"), links = el("p", "access-links");
    d.id = "access"; h.id = "access-title"; d.setAttribute("aria-labelledby", h.id);
    said = el("p", "vh"); said.setAttribute("role", "status");
    links.append(link("list.html", "Everything as a plain list"), " ", link("accessibility.html", "Accessibility statement"));
    foot.append(button("btn", "reset", "Back to standard"), button("btn primary", "close", "Done"));
    d.append(button("close", "close", "×", "Close"), h, el("p", "", "Every change applies at once and is kept in this browser only."),
      ...CHOICES.map(([title, name, list]) => group(title, list.map(([value, text]) => field("radio", name, value, text)))),
      ...SWITCHES.map(([title, list]) => group(title, list.map(([name, value, text, small]) => field("checkbox", name, value, text, small)))),
      links, foot, said);
    d.addEventListener("pointerdown", (ev) => { beside = ev.target === d && window.outside(ev); });
    d.addEventListener("change", (ev) => {
      const i = ev.target;
      now = clean(Object.assign({}, now, { [i.name]: i.type === "checkbox" && !i.checked ? "" : i.value })); keep();
    });
    document.body.append(d);
    return d;
  }

  window.outside = (ev) => { const r = ev.currentTarget.getBoundingClientRect(); return ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom; };
  apply();
  more.addEventListener("change", apply);
  document.addEventListener("DOMContentLoaded", () => {
    if (!window.HTMLDialogElement) return;
    document.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-access]"), what = b && b.dataset.access;
      if (what === "open") { panel = panel || build(); show(); panel.showModal(); }
      else if (what === "close" || (panel && beside && ev.target === panel)) panel.close();
      else if (what === "reset") { now = {}; show(); keep("Back to the standard settings."); }
    });
    window.addEventListener("storage", (ev) => { if (ev.key === KEY || ev.key === null) { now = stored(); if (panel) show(); apply(); } });
    document.querySelectorAll('[data-access="open"]').forEach((b) => { b.hidden = false; });
  });
})();
