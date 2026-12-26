"use strict";

if (!Element.prototype.replaceChildren) {
  Element.prototype.replaceChildren = function (...n) { while (this.firstChild) this.removeChild(this.firstChild); this.append(...n); };
}
const $ = (s) => document.querySelector(s);
const NAME = "Tokimachi", FULL_NAME = document.title;
const ASK = "https://github.com/danatir/tokimachi/issues/new?template=2-something-wrong.yml";
const TABS = {
  events: {
    title: "Events", live: "Happening Now", up: (n) => n, endW: "Ends", startW: "Starts", keep: 2, area: true,
    closed: "Recently Ended", filters: ["when", "area", "type", "q"],
  },
  pogo: {
    title: "Pokémon GO", live: "Happening Now", up: (n) => n, endW: "Ends", startW: "Starts", keep: 2, area: false,
    closed: "Recently Ended", filters: ["when", "type", "q"],
  },
  shopping: {
    title: "Shopping", live: "On Sale Now", up: (n) => "Drops " + n, endW: "Ends", startW: "Drops", keep: 14, area: true,
    upFirst: true, closed: "Recently Dropped", undated: "On Sale", filters: ["when", "scope", "type", "more", "q"],
  },
  places: {
    title: "Places", endW: "Ends", startW: "Starts", keep: 2, area: true, byCategory: true, filters: ["area", "type", "q"],
  },
};
const TICKETS = { endW: "Event", startW: "Sale opens", keep: 2 };
const CATEGORY_ORDER = ["Fashion", "Food & Drink", "Character & Toys", "Games & Hobbies", "Trips & Outings", "Other"];
const PRODUCT_ORDER = ["Toys & Plush", "Food & Drinks", "Clothing & Shoes", "Bags & Accessories", "Beauty & Health",
  "Home & Kitchen", "Stationery & Books", "Cards & Games", "Tech", "Other"];
const TODO_TYPES = ["go-medal", "go-research", "go-local"];
const AREAS = [["near", "Around Tokyo"], ["all", "Everywhere"]];
const TAGS = { Tickets: "Tickets needed in advance" };
const PAGE = 24;
const H = 3600000, DAY = 24 * H, JST = 9 * H;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const UP_NAMES = { today: "Today", week: "This Week", nextweek: "Next Week", month: "This Month", nextmonth: "Next Month", later: "Later" };

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const rank = (list, x) => { const i = list.indexOf(x); return i < 0 ? list.length : i; };
const byTitle = (a, b) => a.title.localeCompare(b.title);
const tabName = (t) => (own(TABS, t) ? t : "events");
const strings = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(-2000) : []);
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("tokimachi." + k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem("tokimachi." + k, JSON.stringify(v)); } catch (e) { return; } },
};
function storedTypes() {
  const v = store.get("types"), out = {};
  for (const t of Object.keys(TABS)) out[t] = strings(v && typeof v === "object" && own(v, t) ? v[t] : []);
  return out;
}
const state = {
  items: [], built: "", ready: false, failed: false, stale: false, tab: "events", q: "", when: {}, types: storedTypes(),
  area: store.get("area") === "all" ? "all" : "near", hoods: strings(store.get("hoods")), hidden: strings(store.get("hidden")),
  showHidden: false, shown: {}, ticking: [], open: null, day: 0, names: {}, n: 0, left: {}, chosen: false,
};

function ms(iso, endOfDay) {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(iso || "");
  if (!m) return NaN;
  const t = m[4] !== undefined;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], t ? +m[4] : endOfDay ? 23 : 0, t ? +m[5] : endOfDay ? 59 : 0, !t && endOfDay ? 59 : 0) - JST;
}
const timed = (iso) => /T\d\d:\d\d/.test(iso || "");
const tokyo = (t) => new Date(t + JST);
const dayIdx = (t) => Math.floor((t + JST) / DAY);
const fromIdx = (i) => i * DAY - JST;
function clock(d) {
  const h = d.getUTCHours();
  return (h % 12 || 12) + ":" + String(d.getUTCMinutes()).padStart(2, "0") + (h < 12 ? " AM" : " PM");
}
function fmt(t, withTime) {
  const d = tokyo(t), y = tokyo(Date.now()).getUTCFullYear();
  const s = WD[d.getUTCDay()] + ", " + MON[d.getUTCMonth()] + " " + d.getUTCDate() + (d.getUTCFullYear() !== y ? ", " + d.getUTCFullYear() : "");
  return withTime ? s + ", at " + clock(d) : s;
}
function fmtLong(t, withTime) {
  const d = tokyo(t);
  return WDAY[d.getUTCDay()] + ", " + MONTH[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + d.getUTCFullYear() + (withTime ? ", " + clock(d) : "");
}
function dayLabel(i, today) {
  const d = tokyo(fromIdx(i)), s = WDAY[d.getUTCDay()] + ", " + MON[d.getUTCMonth()] + " " + d.getUTCDate();
  return i === today ? "Today · " + s : i === today + 1 ? "Tomorrow · " + s : s;
}

const cfg = (it) => (it.type === "tickets" ? TICKETS : TABS[it.tab]);
function days(it) {
  return (it.occ || []).map((o) => {
    const s = ms(o.start, false), e = ms(o.end || o.start, true);
    return { s, e: e >= s ? e : s, st: timed(o.start), et: timed(o.end) };
  }).filter((o) => !isNaN(o.s));
}
function when(it, now) {
  const os = days(it);
  if (it.type === "tickets" && it.sale) {
    const by = [it.sale.by, it.first].find((d) => ms(d, true) >= now) || "", last = Math.max(0, ...os.map((o) => o.e));
    const gone = it.sale.state === "sold_out" || it.sale.state === "over", e = by ? ms(by, true) : last || now + 30 * DAY;
    return { s: ms(it.sale.opens, false) || 0, e: gone ? now - 1 : e, st: timed(it.sale.opens), et: timed(by), by, none: !by && !last, gone };
  }
  if (!os.length) return null;
  const run = os.filter((o) => o.s <= now && now <= o.e).sort((a, b) => b.e - a.e)[0];
  if (run) return run;
  const next = os.filter((o) => o.s > now).sort((a, b) => a.s - b.s)[0];
  return next || os.sort((a, b) => b.e - a.e)[0];
}
function status(it, w, now) {
  if (it.unsure && w && w.e < now && !it.open_end) return "ended";
  if (it.unsure || (!w && (it.tab === "events" || it.tab === "pogo"))) return "tbd";
  if (!w) return "undated";
  if (w.gone || (w.e < now && !it.open_end)) return "ended";
  return w.s <= now ? "live" : "upcoming";
}
const dropDay = (it, w) => it.tab === "shopping" && dayIdx(w.s) === dayIdx(w.e);
function calendar(now) {
  const today = dayIdx(now), d = tokyo(now), weekEnd = today + 6 - (d.getUTCDay() + 6) % 7;
  const last = (n) => dayIdx(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1) - JST) - 1;
  return { today, weekEnd, nextWeekEnd: weekEnd + 7, monthEnd: last(1), nextMonthEnd: last(2) };
}
function endBucket(i, c) {
  if (i <= c.today) return [0, "today"];
  if (i === c.today + 1) return [1, "tomorrow"];
  if (i <= c.weekEnd) return [2, "this week"];
  if (i <= c.nextWeekEnd) return [3, "next week"];
  if (i <= c.monthEnd) return [4, "later this month"];
  if (i <= c.nextMonthEnd) return [5, "next month"];
  return [6, "later"];
}
function startSection(i, c) {
  if (i <= c.today) return "today";
  if (i <= c.weekEnd) return "week";
  if (i <= c.nextWeekEnd) return "nextweek";
  if (i <= c.monthEnd) return "month";
  if (i <= c.nextMonthEnd) return "nextmonth";
  return "later";
}
function countdown(target, now) {
  let left = Math.max(0, target - now);
  const d = Math.floor(left / DAY); left -= d * DAY;
  const h = Math.floor(left / H); left -= h * H;
  return [[d, d === 1 ? "day" : "days"], [h, h === 1 ? "hour" : "hours"], [Math.floor(left / 60000), "min"]];
}

const JA = /[\u3005\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]+(?:[\s\u3001\u3002\u300c-\u300f\uff01\uff08\uff09\uff1f]*[\u3005\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]+)*/g;
function put(e, text) {
  let at = 0;
  for (const m of String(text).matchAll(JA)) {
    if (m[0].length === text.length) { e.lang = "ja"; break; }
    const s = document.createElement("span"); s.lang = "ja"; s.textContent = m[0];
    e.append(text.slice(at, m.index), s); at = m.index + m[0].length;
  }
  e.append(text.slice(at));
  return e;
}
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  return text === undefined || text === null ? e : put(e, String(text));
}
function button(cls, text, act) {
  const b = el("button", cls, text); b.type = "button";
  if (act) b.addEventListener("click", act);
  return b;
}
const vh = (text) => el("span", "vh", text);
function urlOf(text) {
  try { const u = new URL(text); return u.protocol === "https:" ? u : null; } catch (e) { return null; }
}
const isLink = (text) => typeof text === "string" && !!urlOf(text);
const siteOf = (text) => { const u = urlOf(text); return u ? u.hostname.replace(/^(www|m)\./, "") : ""; };
function outLink(cls, text, url) {
  if (!isLink(url)) return el("b", "", text);
  const a = el("a", cls, text); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.append(vh(" (opens a new tab)"));
  return a;
}
let saying, telling;
function say(text) {
  const s = document.querySelector("dialog[open] [role=status]") || $("#status");
  s.textContent = ""; clearTimeout(saying); saying = setTimeout(() => { s.textContent = text; }, 60);
}
function tell() {
  clearTimeout(telling);
  telling = setTimeout(() => { if (state.ready) say(TABS[state.tab].title + ": " + state.n + (state.n === 1 ? " listing" : " listings")); }, 500);
}
function notice(text) { const n = $("#notice"); n.textContent = text; n.hidden = !text; if (text) say(text); }
const cardSpot = (id, what) => '#list [data-id="' + CSS.escape(id) + '"] ' + (what || "a");
function spot() {
  const a = document.activeElement, c = a && a.closest("#list [data-id]");
  if (a && a.dataset.k) return '[data-k="' + CSS.escape(a.dataset.k) + '"]';
  return c ? cardSpot(c.dataset.id, a.matches("button") ? "button" : "a") : "";
}
function back(q) { const e = q && document.querySelector(q); if (e) e.focus({ preventScroll: true }); return !!e; }
const still = () => document.documentElement.dataset.motion === "off";
const calm = () => still() || matchMedia("(prefers-reduced-motion: reduce)").matches;

const box = (x, y, w, h, r) => "M" + (x + r) + " " + y + "h" + (w - 2 * r) + "a" + r + " " + r + " 0 0 1 " + r + " " + r + "v" + (h - 2 * r) +
  "a" + r + " " + r + " 0 0 1 " + -r + " " + r + "h" + (2 * r - w) + "a" + r + " " + r + " 0 0 1 " + -r + " " + -r + "v" + (2 * r - h) +
  "a" + r + " " + r + " 0 0 1 " + r + " " + -r + "z";
const ring = (x, y, r) => "M" + (x - r) + " " + y + "a" + r + " " + r + " 0 1 0 " + 2 * r + " 0a" + r + " " + r + " 0 1 0 " + -2 * r + " 0";
const ICON = {
  film: box(3, 4, 18, 16, 2) + "M3 9h18M3 15h18M8 4v16M16 4v16",
  ticket: "M3 8a2 2 0 0 1 0 4a2 2 0 0 1 0 4v2h18v-2a2 2 0 0 1 0-4a2 2 0 0 1 0-4V6H3zM14 6v12",
  bag: "M5 8h14l-1 12H6L5 8zM9 8V6a3 3 0 0 1 6 0v2",
  store: "M4 10v10h16V10M3 10l2-6h14l2 6M3 10h18M9 20v-6h6v6",
  pin: "M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21z" + ring(12, 9.5, 2.5),
  ball: ring(12, 12, 9) + "M3 12h6M15 12h6" + ring(12, 12, 3),
  gift: box(4, 9, 16, 11, 1) + "M3 9h18v3H3zM12 9v11M12 9c-2-4-6-4-6-1s6 1 6 1zm0 0c2-4 6-4 6-1s-6 1-6 1z",
  star: "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  done: "m5 12.5 4.5 4.5L19 7.5",
  copy: box(8, 8, 12, 12, 2) + "M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3",
  cal: box(3, 5, 18, 16, 2) + "M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5",
  share: ring(6, 12, 2.5) + ring(18, 6, 2.5) + ring(18, 18, 2.5) + "m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6",
};
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true");
  p.setAttribute("d", ICON[name]); svg.append(p);
  return svg;
}
function iconOf(it) {
  if (it.type === "tickets") return "ticket";
  if (it.type === "cat-trips") return "pin";
  if (it.tab === "places") return "store";
  if (it.type === "drop" || it.type === "product") return "bag";
  if (it.type === "go-code") return "gift";
  if (it.type === "go-medal" || it.type === "go-research") return "star";
  return it.tab === "pogo" ? "ball" : "film";
}
const removed = () => { const v = store.get("hidden"); return Array.isArray(v) ? strings(v) : state.hidden; };
const typeKey = (it) => (it.type === "product" ? "product:" + (it.cat || "Other") : it.type === "tickets-ev" ? "tickets" : it.type);
const color = (it) => "var(--t-" + it.type + ", var(--t-event))";
const placeName = (it) => { const p = (it.places || [])[0]; return p ? p.name_en || p.name || "" : ""; };
function picture(it) {
  const ph = el("span", "ph"); ph.append(icon(iconOf(it)));
  if (!it.cover) return ph;
  const img = el("img"); img.loading = "lazy"; img.decoding = "async"; img.alt = ""; img.src = it.cover;
  const waits = [800, 2500];
  img.addEventListener("error", () => { if (waits.length) setTimeout(() => { img.src = it.cover; }, waits.shift()); else img.replaceWith(ph); });
  return img;
}
function cardTitle(it, level, text) {
  const h = el("h" + level, "card-title"), a = el("a", "card-link", text);
  a.href = "#" + it.tab + "/" + it.id;
  a.addEventListener("click", (ev) => { if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; ev.preventDefault(); openDetail(it); });
  h.append(a);
  return h;
}
function cell(it, inner) { const li = el("li", "cell"); li.dataset.id = it.id; li.append(inner); return li; }

function subline(it, w, st) {
  const T = cfg(it);
  if (st === "tbd") return "Date to be confirmed";
  if (st === "undated") return "";
  if (it.type === "tickets" && it.sale) {
    if (w.gone) return it.sale.state === "sold_out" ? "Sold out" : "Sale over";
    if (st === "upcoming") return T.startW + ": " + fmt(w.s, w.st);
    if (st === "ended") return "Ended: " + fmt(w.e, w.et);
    return w.by ? T.endW + ": " + fmt(w.e, w.et) : it.sale.state === "on_sale" ? "On sale now" : "See the ticket page";
  }
  if (st === "ended") return it.tab === "shopping" ? "Dropped: " + fmt(w.s, w.st) : "Ended: " + fmt(w.e, w.et);
  if (st === "live" && dropDay(it, w)) return "Out today";
  if (st === "live") return it.open_end ? "Since: " + fmt(w.s, w.st) : T.endW + ": " + fmt(w.e, w.et);
  return T.startW + ": " + fmt(w.s, w.st);
}
function fillCountdown(e, it, w, st, now) {
  const left = w ? countdown(st === "live" ? w.e : w.s, now).map((x) => x[0]).join() : "";
  if (e.dataset.now === st + left) return;
  e.dataset.now = st + left;
  e.replaceChildren();
  const T = cfg(it), timer = el("span", "countdown-timer"), ticket = it.type === "tickets" && it.sale;
  const word = (t, cls) => { timer.classList.add(cls || "word"); timer.textContent = t; e.append(timer); };
  if (st === "undated") return word(it.sign || (it.tab === "places" ? (it.closed ? "Closed" : "Map") : "On sale"));
  if (st === "tbd") { e.append(el("span", "countdown-text-type", T.startW + ":"), " "); return word("TBD"); }
  if (st === "ended") return word(w.gone ? (it.sale.state === "sold_out" ? "Sold out" : "Closed") : it.tab === "shopping" ? "Dropped" : "Ended", "finished");
  if (st === "live" && (it.open_end || w.none || dropDay(it, w))) return word("Now");
  const to = st === "upcoming" ? w.s : ticket && w.by ? ms(w.by, false) : w.e;
  if (to <= now) return word("Today");
  e.append(el("span", "countdown-text-type", (st === "upcoming" ? T.startW : !ticket ? T.endW : w.by ? "Event in" : "Ends") + ":"), " ");
  for (const [n, unit] of countdown(to, now)) {
    const part = el("span"); part.append(el("span", "cd-num", n), el("span", "cd-txt", " " + unit)); timer.append(part, " ");
  }
  e.append(timer);
}
function card(it, now, level) {
  const w = when(it, now), st = status(it, w, now), item = el("div", "event-item" + (st === "ended" ? " ended" : ""));
  item.style.setProperty("--t", color(it));
  const pic = el("span", "event-img-wrapper"); pic.append(picture(it));
  const words = el("div", "event-text"), n = (it.places || []).length;
  const lines = el("div", "event-lines"), sub = subline(it, w, st);
  const bits = [n ? placeName(it) + (n > 1 ? "  +" + (n - 1) + " more" : "") : it.area === "online" ? "Online" : "",
    it.going ? it.going + " going" : "", it.code ? it.title : ""].filter(Boolean);
  if (it.sign) bits.unshift(it.sign);
  if (sub) lines.append(el("p", "", sub), " ");
  if (bits.length) lines.append(el("p", "place", bits.join(" · ")));
  words.append(el("span", "event-tag-badge", it.label), cardTitle(it, level, it.code || it.title), lines);
  const cd = el("div", "event-countdown-container"), right = el("div", "event-text-container");
  fillCountdown(cd, it, w, st, now);
  right.append(words, cd); item.append(pic, right);
  state.ticking.push({ it, cd, st });
  return cell(it, item);
}
function saleTile(it, level) {
  const t = el("div", "tile sale"), top = el("div", "tile-img"), body = el("div", "tile-body"), item = (it.items || [])[0];
  t.style.setProperty("--t", color(it));
  top.append(picture(it));
  const off = state.hidden.includes(it.id);
  const x = button("tile-x", off ? "↺" : "×", () => {
    const li = x.closest("li"), near = li.nextElementSibling || li.previousElementSibling, to = near ? cardSpot(near.dataset.id, "button") : "";
    const others = removed().filter((h) => h !== it.id);
    state.hidden = off ? others : others.concat(it.id);
    store.set("hidden", state.hidden); render();
    if (!back(to)) $("#main").focus({ preventScroll: true });
    say(off ? it.title + " is back in the list." : it.title + " removed. To bring it back: Filter, Show only what I removed.");
  });
  x.setAttribute("aria-label", off ? "Put " + it.title + " back in the list" : "Remove " + it.title + " from the list");
  x.title = off ? "Put back" : "Remove from the list";
  body.append(cardTitle(it, level, it.title), el("span", "tile-price", it.sign || (item && item.price ? item.price : "")));
  t.append(top, body, x);
  return cell(it, t);
}
function tile(it, level) {
  const t = el("div", "tile"), top = el("div", "tile-img"), body = el("div", "tile-body"), foot = el("div", "tile-foot");
  t.style.setProperty("--t", color(it));
  top.append(picture(it), el("span", "event-tag-badge", it.label));
  foot.append(el("span", "", placeName(it)));
  if (it.sign || it.closed) foot.append(el("span", "", it.sign || "Closed"));
  body.append(cardTitle(it, level, it.title), el("p", "", it.note || it.about || placeName(it)), foot);
  t.append(top, body);
  return cell(it, t);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }
}
function promo(it, level) {
  const c = el("div", "promo"), head = el("div", "promo-head"), line = el("div", "promo-line"), code = el("div", "promo-code");
  code.append(el("code", "", it.code));
  const cp = button("icon-btn", null, async () => {
    const ok = await copyText(it.code);
    say(ok ? "Code copied." : "Copying did not work. Select the code and copy it yourself.");
    if (ok) { cp.replaceChildren(icon("done")); setTimeout(() => cp.replaceChildren(icon("copy")), 2500); }
  });
  cp.title = "Copy code"; cp.setAttribute("aria-label", "Copy the code for " + it.title); cp.append(icon("copy"));
  line.append(code, cp);
  head.append(cardTitle(it, level, it.title), line);
  c.append(head);
  return cell(it, c);
}

function section(title, ...kids) { const d = el("div", "d-section"); d.append(el("h3", "", title), ...kids); return d; }
function row(left, right) { const r = el("li", "d-row"); r.append(left instanceof Node ? left : el("span", "", left), el("span", "", right || "")); return r; }
function bullets(list) { const ul = el("ul"); list.forEach((x) => ul.append(el("li", "", x))); return ul; }
function rows(list) { const ul = el("ul", "d-rows"); ul.setAttribute("role", "list"); ul.append(...list); return ul; }
function icsDates(it, now) {
  const first = it.type === "tickets" ? ms(it.first, false) : NaN;
  const list = days(it).filter((o) => o.e >= now).map((o) => (first > o.s && first <= o.e ? Object.assign({}, o, { s: first, st: timed(it.first) }) : o));
  if (!it.code || !list.length) return list;
  const e = Math.max(...list.map((o) => o.e));
  return [{ s: fromIdx(dayIdx(e)), e, st: false, et: false }];
}
function foldLine(line) {
  const out = [], size = new TextEncoder();
  let cur = "", n = 0;
  for (const ch of line) {
    const b = size.encode(ch).length;
    if (n + b > 75) { out.push(cur); cur = " "; n = 1; }
    cur += ch; n += b;
  }
  return out.concat(cur).join("\r\n");
}
function icsText(it, now) {
  const z = (t) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const at = (t) => (abroad(it) ? z(t + JST).slice(0, -1) : z(t));
  const day = (t) => tokyo(t).toISOString().slice(0, 10).replace(/-/g, "");
  const esc = (s) => String(s || "").replace(/[\\;,]/g, (m) => "\\" + m).replace(/\r\n?|\n/g, "\\n");
  const url = (it.links && (it.links.web || it.links.reel)) || "";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tokimachi//EN"], seen = new Set();
  for (const o of icsDates(it, now)) {
    const key = z(o.s) + "-" + z(o.e);
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push("BEGIN:VEVENT", "UID:" + it.id + "-" + key + "@tokimachi", "DTSTAMP:" + z(now));
    if (o.st || o.et) lines.push("DTSTART:" + at(o.s), "DTEND:" + at(Math.max(o.e, o.s + H)));
    else lines.push("DTSTART;VALUE=DATE:" + day(o.s), "DTEND;VALUE=DATE:" + day(Math.max(o.e + 1000, o.s + DAY)));
    lines.push("SUMMARY:" + esc(it.code ? "Last day: redeem " + it.code : it.title));
    if (placeName(it)) lines.push("LOCATION:" + esc(placeName(it)));
    if (isLink(url) && !/\s/.test(url)) lines.push("URL:" + url);
    if (it.note) lines.push("DESCRIPTION:" + esc(it.note));
    lines.push("END:VEVENT");
  }
  return lines.concat("END:VCALENDAR").map(foldLine).join("\r\n") + "\r\n";
}
const shareUrl = (it) => location.origin + location.pathname + "#" + it.tab + "/" + it.id;
function calendarButton(it) {
  const b = button("btn primary", null, () => {
    const url = URL.createObjectURL(new Blob([icsText(it, Date.now())], { type: "text/calendar" })), a = el("a");
    a.href = url; a.download = ((it.code || it.title).normalize("NFKD").replace(/[^\w\- ]+/g, "").slice(0, 40).trim() || "event") + ".ics";
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  });
  b.append(icon("cal"), "Add to calendar");
  return b;
}
function shareButton(it) {
  const said = el("span", "", "Share");
  const b = button("btn", null, async () => {
    const url = shareUrl(it);
    if (navigator.share) {
      try { await navigator.share({ title: it.title, url }); return; } catch (e) { if (e && e.name === "AbortError") return; }
    }
    said.textContent = (await copyText(url)) ? "Link copied" : "Copy failed"; say(said.textContent);
  });
  b.append(icon("share"), said);
  return b;
}
const abroad = (it) => it.hood === "Outside Japan";
function times(it, w, st) {
  const list = el("dl", "times");
  const add = (k, v, withTime) => {
    const r = el("div", "row"), val = el("dd", "", v);
    if (withTime) val.append(" ", el("small", "", abroad(it) ? "local time" : "Tokyo time"));
    r.append(el("dt", "", k), val); list.append(r);
  };
  if (it.unsure) add("Date", "To be confirmed (maybe " + fmt(w.s, false) + ")");
  else if (it.type === "tickets" && it.sale) {
    if (st === "upcoming") add("Sale opens", fmtLong(w.s, w.st), w.st);
    else add("Tickets", w.gone ? (it.sale.state === "sold_out" ? "Sold out" : "Sale over") : it.sale.state === "on_sale" ? "On sale now" : "See the ticket page");
    if (w.by && !w.gone) add("Event day", fmtLong(w.e, w.et), w.et);
  } else {
    add(dropDay(it, w) ? "Drops" : "Starts", fmtLong(w.s, w.st), w.st);
    if (!it.open_end && !dropDay(it, w)) add(it.type === "go-code" ? "Expires" : "Ends", fmtLong(w.e, w.et), w.et);
  }
  return list;
}
function span(o) {
  const a = ms(o.start, false), b = ms(o.end || o.start, true);
  if (isNaN(a)) return "";
  if (o.end && o.end.slice(0, 10) !== o.start.slice(0, 10)) return fmt(a, timed(o.start)) + " – " + fmt(b, timed(o.end));
  return fmt(a, timed(o.start)) + (timed(o.end) && timed(o.start) ? " – " + clock(tokyo(b)) : "");
}
function detail(it) {
  const now = Date.now(), w = when(it, now), st = status(it, w, now), L = it.links || {}, all = $("#detail"), b = el("div", "d-body");
  state.open = { it, cd: null };
  all.replaceChildren();
  const hero = el("div", "d-hero"); hero.append(picture(it)); all.append(hero);
  for (const x of [hero, b]) x.style.setProperty("--t", color(it));
  const pic = hero.querySelector("img"); if (pic) pic.alt = "Picture for " + it.title;
  if (it.cover && isLink(it.credit)) {
    const by = el("p", "d-photo-by", "Picture: " + (it.credit_by ? it.credit_by + ", " : "")), site = siteOf(it.credit);
    by.append(outLink("", site === "instagram.com" ? "Instagram" : site, it.credit)); all.append(by);
  }
  const h = el("h2", "d-title", it.code || it.title); h.id = "d-title";
  b.append(h, el("span", "type-pill", it.label));
  if (it.sign) b.append(" ", el("span", "type-pill", it.sign));
  for (const s of [it.code ? it.title : "", it.full && it.full !== it.title ? it.full : "", it.brand]) if (s) b.append(el("p", "d-sub", s));
  const acts = el("div", "d-actions");
  if (w && st !== "undated" && st !== "ended" && !it.unsure && icsDates(it, now).length) acts.append(calendarButton(it));
  acts.append(shareButton(it));
  if (w && st !== "undated") {
    const wb = el("div", "d-when"), cd = el("div", "d-count event-countdown-container");
    fillCountdown(cd, it, w, st, now); state.open.cd = cd;
    wb.append(times(it, w, st), acts); b.append(wb, cd);
  } else {
    if (st === "tbd") b.append(el("p", "d-sub", "Date to be confirmed"));
    b.append(acts);
  }
  const tags = (it.tags || []).filter((t) => own(TAGS, t)).map((t) => el("span", "", TAGS[t]));
  if (tags.length) { const d = el("div", "d-tags"); d.append(...tags); b.append(d); }
  if (it.code) {
    const c = el("div", "promo-code");
    const cp = button("btn", "Copy", async () => { cp.textContent = (await copyText(it.code)) ? "Copied" : "Copy failed"; say(cp.textContent); });
    c.append(el("code", "", it.code), cp); b.append(section("Promo Code", c));
  }
  const about = [it.note ? el("p", "", it.note) : "", (it.bullets || []).length ? bullets(it.bullets) : "", it.about ? el("p", "", it.about) : ""].filter(Boolean);
  if (about.length) b.append(section("About", ...about));
  if ((it.parts || []).length > 1) b.append(section("Includes", bullets(it.parts)));
  const occ = (it.occ || []).filter((o) => span(o));
  if (occ.length > (it.type === "tickets" ? 0 : 1)) b.append(section(it.type === "tickets" ? "Event Days" : "Dates", rows(occ.map((o) => row(span(o), o.label)))));
  if ((it.places || []).length) {
    b.append(section(it.places.length > 1 ? "Places" : "Place", rows(it.places.map((p) => {
      const left = el("span"); left.append(outLink("", p.name_en || p.name, p.map));
      if (p.name_en && p.name && p.name !== p.name_en) left.append(el("small", "", p.name));
      if (p.address) left.append(el("small", "", p.address));
      return row(left, p.map ? "Map" : "");
    }))));
  }
  if ((it.items || []).length) b.append(section("Items", rows(it.items.map((i) => row(i.name, i.price)))));
  const links = el("div", "d-links"), map = ((it.places || [])[0] || {}).map;
  if (it.code && isLink(L.web)) links.append(outLink("btn primary", "Redeem", L.web));
  else if (isLink(L.reel)) links.append(outLink("btn primary", "Open on Instagram", L.reel));
  if (!it.code && isLink(L.web)) {
    const a = outLink("btn" + (L.reel ? "" : " primary"), it.type === "tickets" ? "Ticket page" : "Open page", L.web);
    a.querySelector(".vh").before(" ", el("small", "", siteOf(L.web))); links.append(a);
  }
  if (isLink(map)) links.append(outLink("btn", "Map", map));
  if (links.childElementCount) b.append(links);
  const ask = el("p", "d-ask", "Something wrong here, or is this yours? ");
  ask.append(outLink("", "Ask for a correction or removal", ASK + "&listing=" + encodeURIComponent(shareUrl(it)))); b.append(ask);
  all.append(b);
  document.title = it.title + " · " + NAME;
  document.body.classList.add("card-open");
  const sheet = $("#sheet");
  if (!sheet.open) { if (sheet.showModal) sheet.showModal(); else sheet.setAttribute("open", ""); }
  sheet.scrollTop = 0;
  $("#sheet .close").focus();
}
let leaving = 0, next = null;
function arrive() {
  const it = next;
  clearTimeout(leaving); leaving = 0; next = null;
  if (it) openDetail(it);
}
function openDetail(it) {
  closed();
  if (leaving) { next = it; return; }
  const h = "#" + it.tab + "/" + it.id;
  if (location.hash !== h) history[$("#sheet").hasAttribute("open") ? "replaceState" : "pushState"]({ card: true }, "", h);
  detail(it);
}
function closeSheet() {
  const sheet = $("#sheet");
  if (!sheet.hasAttribute("open")) return;
  if (sheet.close) sheet.close(); else { sheet.removeAttribute("open"); closed(); }
}
function closed() {
  if (!state.open || $("#sheet").hasAttribute("open")) return;
  const id = state.open.it.id;
  state.open = null; document.body.classList.remove("card-open");
  if (location.hash.includes("/")) {
    if (history.state && history.state.card) { clearTimeout(leaving); leaving = setTimeout(arrive, 1000); history.back(); } else history.replaceState(null, "", "#" + state.tab);
  }
  pageTitle();
  if (state.stale) { state.stale = false; renew(); }
  const a = document.activeElement;
  if ((!a || a === document.body || a.closest("#sheet")) && !back(cardSpot(id))) $("#main").focus({ preventScroll: true });
}
function pageTitle() { document.title = state.tab === "events" ? FULL_NAME : TABS[state.tab].title + " · " + NAME; }

const fold = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").toLowerCase();
function matches(it, words) {
  if (!words.length) return true;
  const hay = fold([it.title, it.full, it.brand, it.note, it.about, it.code, it.label, it.cat, it.hood, ...(it.parts || []), ...(it.bullets || []),
    ...(it.places || []).flatMap((p) => [p.name, p.name_en, p.address]), ...(it.items || []).map((i) => i.name)].filter(Boolean).join(" "));
  return words.every((w) => hay.includes(w));
}
const areaOk = (it) => !TABS[it.tab].area || state.area === "all" || it.area !== "far";
const hoodOk = (it) => !state.hoods.length || !TABS[state.tab].filters.includes("area") || state.hoods.includes(it.hood);
function visible(it, now) {
  const w = when(it, now);
  return !(status(it, w, now) === "ended" && now - w.e > cfg(it).keep * DAY);
}
const inTab = (tab, now) => state.items.filter((it) => it.tab === tab && visible(it, now));

function groupBy(list, key) {
  const by = new Map();
  for (const x of list) { const k = key(x); if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
  return by;
}
function upcoming(up, T, c) {
  const by = groupBy(up, (x) => startSection(dayIdx(x.w.s), c)), out = [];
  for (const k of Object.keys(UP_NAMES).filter((name) => by.has(name))) {
    const g = by.get(k).sort((a, b) => (a.w.s - b.w.s) || byTitle(a.it, b.it)), parts = [], seen = {};
    for (const x of g) {
      const i = dayIdx(x.w.s), d = tokyo(x.w.s);
      let key = "m" + d.getUTCFullYear() + "-" + d.getUTCMonth(), title = MONTH[d.getUTCMonth()] + " " + d.getUTCFullYear();
      if (k === "today" || k === "week" || k === "nextweek") { key = "d" + i; title = dayLabel(i, c.today); }
      else if (k === "month" || k === "nextmonth") {
        const monday = i - (d.getUTCDay() + 6) % 7;
        key = "w" + monday; title = "Week of " + fmt(fromIdx(Math.max(monday, k === "nextmonth" ? c.monthEnd + 1 : c.today)), false);
      }
      if (!seen[key]) { seen[key] = { key: k + key, title, rows: [], kind: "cards" }; parts.push(seen[key]); }
      seen[key].rows.push(x.it);
    }
    out.push({ id: "s-" + k, title: T.up(UP_NAMES[k]), n: g.length, parts });
  }
  return out;
}
function sectionsFor(list, now) {
  const tab = state.tab, T = TABS[tab], c = calendar(now);
  if (T.byCategory) {
    return [...new Set(list.map((it) => it.label))].sort((a, b) => rank(CATEGORY_ORDER, a) - rank(CATEGORY_ORDER, b) || a.localeCompare(b)).map((cat) => {
      const g = list.filter((it) => it.label === cat).sort(byTitle);
      return { id: "s-" + cat.replace(/\W+/g, "-").toLowerCase(), title: cat, n: g.length, parts: [{ key: cat, rows: g, kind: "tiles" }] };
    });
  }
  const groups = { live: [], upcoming: [], tbd: [], ended: [], undated: [] }, codes = [], todo = [], first = [];
  for (const it of list) {
    const w = when(it, now), st = status(it, w, now);
    if (it.code && st !== "ended") codes.push(it);
    else if (tab === "pogo" && TODO_TYPES.includes(it.type) && st !== "ended") todo.push({ it, e: w ? w.e : Infinity });
    else groups[st].push({ it, w });
  }
  if (codes.length) first.push({ id: "s-codes", title: "Promo Codes", n: codes.length, parts: [{ key: "codes", rows: codes, kind: "promo" }] });
  if (todo.length) {
    todo.sort((a, b) => (a.e === b.e ? 0 : a.e - b.e) || byTitle(a.it, b.it));
    first.push({ id: "s-todo", title: "Limited & In Person", n: todo.length, parts: [{ key: "todo", rows: todo.map((x) => x.it), kind: "cards" }] });
  }
  if (groups.live.length) {
    const by = new Map();
    for (const x of groups.live) {
      const [i, name] = x.it.open_end || x.w.none ? [9, "Ongoing"] : dropDay(x.it, x.w) ? [-1, "Out today"] : endBucket(dayIdx(x.w.e), c);
      if (!by.has(i)) by.set(i, { title: i < 0 || i > 8 ? name : T.endW + " " + name, list: [] });
      by.get(i).list.push(x);
    }
    const parts = [...by.keys()].sort((a, b) => a - b).map((i) => ({ key: "now" + i, title: by.get(i).title, kind: "cards",
      rows: by.get(i).list.sort((a, b) => (a.w.e - b.w.e) || byTitle(a.it, b.it)).map((x) => x.it) }));
    first.push({ id: "s-now", title: T.live, n: groups.live.length, parts });
  }
  const next = upcoming(groups.upcoming, T, c), tbd = groups.tbd.map((x) => x.it).sort(byTitle), ended = groups.ended.sort((a, b) => b.w.e - a.w.e);
  if (tbd.length) next.push({ id: "s-tbd", title: "Date to Be Confirmed", n: tbd.length, parts: [{ key: "tbd", rows: tbd, kind: "cards" }] });
  const out = T.upFirst ? next.concat(first) : first.concat(next);
  if (ended.length) out.push({ id: "s-closed", title: T.closed, n: ended.length, parts: [{ key: "closed", rows: ended.map((x) => x.it), kind: "cards" }] });
  if (groups.undated.length) {
    const by = groupBy(groups.undated.map((x) => x.it), (it) => it.cat || "Other");
    const parts = [...by.keys()].sort((a, b) => rank(PRODUCT_ORDER, a) - rank(PRODUCT_ORDER, b) || a.localeCompare(b))
      .map((cat) => ({ key: "cat-" + cat, title: cat, rows: by.get(cat).sort(byTitle), kind: "sale" }));
    out.push({ id: "s-available", title: T.undated, n: groups.undated.length, parts });
  }
  return out;
}

const GRID = { cards: "card-grid", tiles: "tile-grid", sale: "tile-grid three", promo: "promo-grid" };
function drawPart(list, part, now) {
  const level = part.title ? 4 : 3, tiles = part.kind === "tiles" || part.kind === "sale", grid = el("ul", GRID[part.kind]);
  if (part.title) { const h = el("h3", "event-section-divider", part.title); h.append(" ", el("span", "", part.rows.length)); list.append(h); }
  grid.setAttribute("role", "list");
  const key = state.tab + ":" + part.key, n = state.shown[key] || (tiles ? PAGE * 2 : PAGE), left = part.rows.length - n;
  const make = { cards: (it) => card(it, now, level), tiles: (it) => tile(it, level), sale: (it) => saleTile(it, level), promo: (it) => promo(it, level) }[part.kind];
  grid.append(...part.rows.slice(0, n).map(make));
  list.append(grid);
  if (left > 0) {
    const b = button("more", "Show " + Math.min(PAGE * 2, left) + " more of " + left, () => {
      state.shown[key] = n + PAGE * 2; render(); back(cardSpot(part.rows[n].id));
    });
    b.dataset.k = "more:" + key; list.append(b);
  }
}
function empty(title, text, label, act) {
  const e = el("div", "empty"); e.append(el("strong", "", title), el("span", "", text));
  if (label) { const b = button("btn", label, act); b.dataset.k = "empty"; e.append(b); }
  $("#list").replaceChildren(e);
  state.n = 0;
}
function render() {
  const at = spot(), was = document.activeElement, panel = $("#filter-panel"), top = panel.scrollTop;
  draw();
  panel.scrollTop = top;
  if (!back(at) && was && !was.isConnected) $("#main").focus({ preventScroll: true });
}
function renew() { const n = state.n; render(); if (state.n !== n) tell(); }
function draw() {
  const now = Date.now(), tab = state.tab, T = TABS[tab], bar = $(".site-nav");
  state.ticking = []; state.day = dayIdx(now);
  if (!state.open) pageTitle();
  $("#page-title").textContent = T.title; $("#filter-btn").disabled = !state.ready;
  bar.querySelectorAll("a").forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    a.querySelector("span").textContent = state.ready ? inTab(a.dataset.tab, now)
      .filter((it) => areaOk(it) && !state.hidden.includes(it.id) && status(it, when(it, now), now) !== "ended").length : "";
  });
  if (!state.ready) {
    if (state.failed) empty("The list could not be loaded", "Check your connection. It also tries again by itself.", "Try again", load); else empty("Loading…", "");
    return;
  }
  const all = inTab(tab, now), here = new Set(all.map(typeKey)), words = fold(state.q).split(/\s+/).filter(Boolean);
  const picked = new Set(state.types[tab].filter((t) => here.has(t)));
  if (!state.hidden.length) state.showHidden = false;
  const off = state.showHidden && T.filters.includes("more");
  const list = all.filter((it) => matches(it, words) && areaOk(it) && hoodOk(it) && state.hidden.includes(it.id) === off && (!picked.size || picked.has(typeKey(it))));
  const on = filters(all, picked, off, now), secs = sectionsFor(list, now), pickedWhen = new Set(state.when[tab] || []);
  secs.forEach((s) => { state.names[s.id] = s.title; });
  whenOptions(secs, pickedWhen);
  const shown = secs.filter((s) => !pickedWhen.size || pickedWhen.has(s.id));
  if (!shown.length) {
    if (on) empty("Nothing matches", "Your filters leave nothing on this page.", "Reset filters", () => { resetFilters(); $("#filter-btn").focus(); });
    else empty("Nothing here right now", "Look at the other pages, or come back later.");
    return;
  }
  state.n = shown.reduce((sum, s) => sum + s.n, 0);
  const into = $("#list");
  into.replaceChildren();
  for (const s of shown) {
    const h = el("h2", "events-list-header", s.title); h.id = s.id; h.append(" ", el("small", "", s.n)); into.append(h);
    s.parts.forEach((p) => drawPart(into, p, now));
  }
}

function option(name, id, label, checked, onChange, dotColor, count) {
  const l = el("label", "fp-option"), i = el("input");
  i.type = "checkbox"; i.name = name; i.checked = checked; i.dataset.k = name + ":" + id;
  i.addEventListener("change", () => { onChange(i.checked); tell(); });
  l.append(i);
  if (dotColor) { const dot = el("i"); dot.style.setProperty("--c", dotColor); l.append(dot); }
  l.append(el("span", "", label), " ", el("b", "", count));
  return l;
}
function pill(k, label, pressed, act, count) {
  const b = button("chip", label, () => { act(); render(); tell(); });
  b.dataset.k = k; b.setAttribute("aria-pressed", String(pressed));
  if (count !== undefined) { if (count) b.append(" ", el("b", "", count)); b.title = count ? count + " on now" : "Nothing on right now"; }
  return b;
}
function filters(all, picked, off, now) {
  const tab = state.tab, T = TABS[tab], has = (f) => T.filters.includes(f), scoped = has("area") || has("scope");
  const area = $("#fp-area"), ao = area.querySelector(".fp-options"), type = $("#fp-type"), to = type.querySelector(".fp-options");
  const more = $("#fp-more"), mo = more.querySelector(".fp-options");
  $("#fp-q").hidden = !has("q");
  area.hidden = !scoped; ao.replaceChildren();
  if (scoped) {
    const scope = el("div", "fp-pills");
    for (const [a, label] of AREAS) scope.append(pill("scope:" + a, label, state.area === a, () => { state.area = a; store.set("area", a); }));
    ao.append(scope);
  }
  if (has("area")) {
    const n = new Map(state.hoods.map((h) => [h, 0]));
    all.filter((it) => areaOk(it) && it.hood).forEach((it) => {
      n.set(it.hood, (n.get(it.hood) || 0) + (T.byCategory || status(it, when(it, now), now) === "live" ? 1 : 0));
    });
    if (n.size > 1 || state.hoods.length) {
      const hoods = el("div", "fp-pills fp-hoods");
      [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).forEach(([h, count]) => {
        hoods.append(pill("hood:" + h, h, state.hoods.includes(h), () => {
          state.hoods = state.hoods.includes(h) ? state.hoods.filter((x) => x !== h) : state.hoods.concat(h); store.set("hoods", state.hoods);
        }, count));
      });
      ao.append(hoods);
    }
  }
  const types = new Map();
  all.filter(areaOk).forEach((it) => { const t = types.get(typeKey(it)) || { it, n: 0 }; t.n++; types.set(typeKey(it), t); });
  picked.forEach((k) => { if (!types.has(k)) types.set(k, { it: all.find((it) => typeKey(it) === k), n: 0 }); });
  type.hidden = !has("type") || (types.size < 2 && !picked.size); to.replaceChildren();
  [...types.entries()].sort((a, b) => b[1].n - a[1].n).forEach(([k, t]) => {
    to.append(option("fp-type", k, t.it.label, picked.has(k), (on) => {
      if (on) picked.add(k); else picked.delete(k);
      state.types[tab] = [...picked]; store.set("types", state.types); render();
    }, color(t.it), t.n));
  });
  const hidN = all.filter((it) => state.hidden.includes(it.id)).length;
  more.hidden = !has("more") || !(hidN || off); mo.replaceChildren();
  if (!more.hidden) mo.append(option("fp-hidden", "", "Show only what I removed", off, (on) => { state.showHidden = on; render(); }, "", hidN));
  if ($("#q").value !== state.q) $("#q").value = state.q;
  const on = [scoped && state.area !== "near", picked.size, has("area") && state.hoods.length, off, state.q.trim(), (state.when[tab] || []).length].filter(Boolean).length;
  const badge = $("#filter-count"); badge.hidden = !on; badge.replaceChildren(vh(", "), String(on), vh(" on"));
  return on;
}
function whenOptions(secs, picked) {
  const group = $("#fp-when"), into = group.querySelector(".fp-options");
  const list = secs.concat([...picked].filter((id) => !secs.some((s) => s.id === id)).map((id) => ({ id, title: state.names[id] || id, n: 0 })));
  group.hidden = !TABS[state.tab].filters.includes("when") || (list.length < 2 && !picked.size); into.replaceChildren();
  for (const s of list) {
    into.append(option("fp-when", s.id, s.title, picked.has(s.id), (on) => {
      if (on) picked.add(s.id); else picked.delete(s.id);
      state.when[state.tab] = [...picked]; render();
    }, "", s.n));
  }
}
function resetFilters() {
  state.types[state.tab] = []; state.when[state.tab] = []; state.area = "near"; state.hoods = []; state.q = ""; state.showHidden = false;
  store.set("types", state.types); store.set("area", "near"); store.set("hoods", []); render(); tell();
}
function openFilters(open, home) {
  $("#filter-panel").hidden = !open;
  $("#filter-btn").setAttribute("aria-expanded", String(open));
  if (home) $("#filter-btn").focus();
}

function tick() {
  if (document.hidden || !state.ready) return;
  const now = Date.now();
  if (state.open) {
    const { it, cd } = state.open;
    if (cd) { const w = when(it, now); fillCountdown(cd, it, w, status(it, w, now), now); }
    return;
  }
  if (dayIdx(now) !== state.day) { renew(); return; }
  for (const t of state.ticking) {
    const w = when(t.it, now), st = status(t.it, w, now);
    if (st !== t.st) { renew(); return; }
    fillCountdown(t.cd, t.it, w, st, now);
  }
}
function stamp() {
  const t = Date.parse(state.built), d = tokyo(t);
  $("#updated").textContent = isNaN(t) ? "" : "Last updated " + MON[d.getUTCMonth()] + " " + d.getUTCDate() + ", " + clock(d) + ". Times are Tokyo time unless a listing says otherwise.";
}
function address() {
  let h = location.hash.slice(1);
  try { h = decodeURIComponent(h); } catch (e) { h = ""; }
  const m = /^([a-z]*)(?:\/([0-9a-f]{12})?(.?))?/.exec(h.toLowerCase());
  return { tab: tabName(m[1]), id: m[2] || "", asked: !!(m[2] || m[3]) };
}
function route() {
  const a = address(), it = a.id && state.items.find((x) => x.id === a.id), tab = it ? it.tab : a.tab;
  if (tab !== state.tab) {
    const to = state.chosen ? 0 : state.left[tab] || 0;
    state.tab = tab; notice(""); render(); window.scrollTo(0, to); if (!it) tell();
  }
  state.chosen = false;
  if (it) { notice(""); detail(it); return; }
  closeSheet();
  if (a.asked && state.ready) {
    history.replaceState(null, "", "#" + state.tab);
    notice("That listing is over or has been taken down. Here is what is on now.");
  }
}
function usable(it) {
  try {
    const now = Date.now(), w = when(it, now);
    subline(it, w, status(it, w, now)); matches(it, ["x"]); typeKey(it);
    return own(TABS, it.tab) && [it.id, it.title, it.label].every((x) => typeof x === "string" && x);
  } catch (e) { return false; }
}
let tries = 0, again = 0;
async function load() {
  clearTimeout(again);
  let d = null;
  try { const r = await fetch("data.json", { cache: "no-cache" }); if (r.ok) d = await r.json(); } catch (e) { d = null; }
  const items = d && Array.isArray(d.items) ? d.items.filter(usable) : [];
  if (!items.length) {
    if (state.ready) return;
    state.failed = true; $("#updated").textContent = ""; render(); say("The list could not be loaded.");
    again = setTimeout(load, Math.min(120, 10 * 2 ** tries++) * 1000);
    return;
  }
  const first = !state.ready, changed = d.built !== state.built;
  state.items = items; state.built = String(d.built || ""); state.ready = true; stamp();
  if (first) {
    render(); route();
    if (state.failed && !state.open) tell();
  } else if (changed && state.open) state.stale = true; else if (changed) renew();
}

const toTop = () => window.scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" });
let typing;
$("#filter-btn").addEventListener("click", () => openFilters($("#filter-panel").hidden));
document.addEventListener("click", (ev) => { if (ev.target.isConnected && !ev.target.closest(".filter-wrap")) openFilters(false); });
$(".filter-wrap").addEventListener("focusout", (ev) => { if (ev.relatedTarget && !ev.currentTarget.contains(ev.relatedTarget)) openFilters(false); });
$("#fp-done").addEventListener("click", () => openFilters(false, true));
$("#fp-reset").addEventListener("click", resetFilters);
$("#q").addEventListener("input", (ev) => { state.q = ev.target.value; clearTimeout(typing); typing = setTimeout(() => { render(); tell(); }, 150); });
let beside = false;
$("#sheet").addEventListener("pointerdown", (ev) => { beside = ev.target === ev.currentTarget && window.outside(ev); });
$("#sheet").addEventListener("click", (ev) => { if ((beside && ev.target === ev.currentTarget) || ev.target.closest("[data-close]")) closeSheet(); });
$("#sheet").addEventListener("close", closed);
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Escape" || $("#filter-panel").hidden || document.querySelector("dialog[open]")) return;
  ev.preventDefault(); openFilters(false, true);
});
$("#skip").addEventListener("click", (ev) => { ev.preventDefault(); $("#main").focus(); });
$(".site-header").addEventListener("click", (ev) => { const a = ev.target.closest("a"); if (a && a.hash === "#" + state.tab) toTop(); else state.chosen = !!a; });
$("#top").addEventListener("click", () => { toTop(); $("#main").focus({ preventScroll: true }); });
window.addEventListener("scroll", () => { state.left[state.tab] = window.scrollY; $("#top").hidden = window.scrollY < 900; }, { passive: true });
window.addEventListener("storage", (ev) => {
  if (ev.key !== "tokimachi.hidden" && ev.key !== null) return;
  state.hidden = strings(store.get("hidden"));
  if (state.open) state.stale = true; else renew();
});
window.addEventListener("hashchange", () => { route(); arrive(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) { load(); tick(); } });
setInterval(() => { if (!still()) tick(); }, 20000);
setInterval(() => { if (!still() && !document.hidden) load(); }, 5 * 60000);
if (window.ResizeObserver) {
  new ResizeObserver(() => document.documentElement.style.setProperty("--header-h", $(".site-header").offsetHeight + "px")).observe($(".site-header"));
}
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
state.tab = address().tab;
render();
load();
