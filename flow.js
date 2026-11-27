/* =====================================================================
   Mebel 24 — ish oqimi (3.0)
   Lidlar: Yangi lid → O'lchov → Zaklat kutilmoqda
   Zaklat olingach loyiha jarayonga tushadi:
   Texnolog → Material xaridi → Raspil → Kromka → Rover/stanok →
   Furnitura → Yig'ish → Yetkazish va o'rnatish → Hisobot → Yopish
   ===================================================================== */
"use strict";
const LEAD_KEYS = ["lead","zamer","kelishuv"];
const isLead = p => LEAD_KEYS.includes(p.stage);
const PSTAGES = () => STAGES.filter(s => !s.lead);
const LSTAGES = () => STAGES.filter(s => s.lead);
EXP.stanok = {n:"Boshqa stanok (prisadka, frezer)", st:"rover"};
if (typeof PROC !== "undefined"){ const g = PROC.find(x => x[0].startsWith("Material")); if (g && !g[1].includes("stanok")) g[1].push("stanok"); }

/* Eski bosqich nomlarini yangisiga o'tkazish (faqat xotirada; saqlanganda yangisi yoziladi) */
function migrateStage(p){
  if (p.stage === "loyiha") p.stage = "texnolog";
  else if (p.stage === "topshirish") p.stage = "hisobot";
  else if (p.stage === "ishlab"){ const c = p.prod?.checks || {}; p.stage = !c.material ? "material" : !c.kesildi ? "kesish" : !c.kromka ? "kromka" : p.prod?.rover && !c.rover ? "rover" : "furnitura"; }
  else if (p.stage === "zamer" && p.zamer?.doneDate) p.stage = "kelishuv";
}
/* Keyingi bosqich (rover kerak bo'lmasa o'tkazib yuboriladi) */
const roverNeeded = p => !!(p.prod?.rover || p.prod?.machines);
function stageAfter(p, k){
  const ks = PSTAGES().map(s => s.k); let i = ks.indexOf(k) + 1;
  while (i < ks.length && ks[i] === "rover" && !roverNeeded(p)) i++;
  return ks[i] || null;
}
function stageBefore(p, k){
  const all = STAGES.map(s => s.k); let i = all.indexOf(k) - 1;
  while (i >= 0 && all[i] === "rover" && !roverNeeded(p)) i--;
  return i >= 0 ? all[i] : null;
}

/* ---------------- Vazifalar: kim nimani kutyapti ---------------- */
const firstOf = (roles) => ST.users.find(u => u.active !== false && rolesOf(u).some(r => roles.includes(r)))?.id;
function nextStep(p){
  if (p.status === "kutish") return {t:`Qayta aloqa: ${fdate(p.decision?.followup)}`, wait:"mijoz qarori", who:p.sellerId, due:p.decision?.followup};
  if (p.status !== "faol") return null;
  const m = p.managerId; const furnLeft = (p.design?.furn || []).filter(f => f.status !== "olindi").length; const matLeft = (p.design?.mats || []).filter(f => f.status !== "olindi").length;
  switch (p.stage){
    case "lead": return {t:"O'lchovga yuborish yoki narx aytish", wait:"sotuvchi", who:p.sellerId};
    case "zamer": return p.zamer?.doneDate ? {t:"O'lchov natijasini yozish", wait:"o'lchovchi", who:p.zamer?.by || p.sellerId} : {t:`O'lchash${p.zamer?.plannedDate ? " — " + fdate(p.zamer.plannedDate) : ""}`, wait:"o'lchovchi", who:p.zamer?.assignedTo, due:p.zamer?.plannedDate};
    case "kelishuv": return {t:"Zaklat olish va loyihaga o'tkazish", wait:"mijoz zaklati", who:p.sellerId, due:p.decision?.followup};
    case "texnolog": return {t:"Detallar, o'lchamlar, kirov va furnitura hisobi", wait:"texnolog", role:"texnolog", who:p.design?.by || m};
    case "material": return {t:matLeft ? `Material sotib olish (${matLeft} xil)` : "Material olindi — raspilga berish", wait:"ta'minotchi", role:"taminot", who:p.prod?.buyer || m};
    case "kesish": return {t:`Raspil (kesish)${p.prod?.cutService ? " — " + svcName(p.prod.cutService) : ""}`, wait:"raspil", who:m};
    case "kromka": return {t:`Kromkalash${p.prod?.edgeService ? " — " + svcName(p.prod.edgeService) : ""}`, wait:"kromka", who:m};
    case "rover": return {t:`Rover / stanok${p.prod?.roverService ? " — " + svcName(p.prod.roverService) : ""}`, wait:"rover", who:m};
    case "furnitura": return {t:furnLeft ? `Furnitura olish (${furnLeft} xil) va sexga keltirish` : "Furnitura olindi — yig'ishga berish", wait:"ta'minotchi", role:"taminot", who:p.prod?.buyer || m};
    case "yigish": return {t:"Yig'ish", wait:"yig'uvchilar", who:(p.asm?.workers || [])[0]?.id || m, all:(p.asm?.workers || []).map(w => w.id)};
    case "ornatish": return {t:`Yetkazish va o'rnatish${p.install?.date ? " — " + fdate(p.install.date) : ""}`, wait:"o'rnatuvchilar", who:(p.install?.team || [])[0] || m, all:p.install?.team || [], due:p.install?.date};
    case "hisobot": return p.report?.at ? {t:"Hisobot topshirildi — loyihani yopish", wait:"rahbar tasdig'i", role:"buxgalter", who:firstOf(["admin"])} : {t:"Qoldiq to'lov va hisobotni topshirish", wait:"menejer", who:m || p.sellerId};
  }
  return null;
};
function myTasks(){
  const me = ST.me?.id;
  return ST.projects.filter(p => {
    const s = nextStep(p); if (!s) return false;
    if (isRole("admin")) return true;
    if (s.who === me || (s.all || []).includes(me) || (p.managerId === me && p.status === "faol" && !isLead(p))) return true;
    if (s.role && isRole(s.role)) return true;
    if (isRole("olchovchi") && p.stage === "zamer" && p.status === "faol" && !p.zamer?.assignedTo) return true;
    if (isRole("sotuvchi") && isLead(p) && p.sellerId === me) return true;
    return false;
  }).map(p => ({p, s:nextStep(p)})).sort((a, b) => (a.s.due || "9999").localeCompare(b.s.due || "9999") || (SK[a.p.stage]?.i ?? 0) - (SK[b.p.stage]?.i ?? 0));
};

/* ---------------- Yo'l (bosqichlar chizig'i) ---------------- */
function pathHTML(p, big){
  const list = (isLead(p) || p.status === "kutish" ? LSTAGES() : PSTAGES()).map(s => SK[s.k]);
  const cur = SK[p.stage]?.i ?? 0, closed = p.status === "yopilgan";
  if (!big) return `<div class="path" title="${esc(SK[p.stage]?.n || "")}">${list.map(s => { const skip = s.k === "rover" && !roverNeeded(p) && s.i !== cur; const done = closed || s.i < cur; return `<i class="${skip ? "skip" : done ? "done" : s.i === cur ? "on" : ""}"></i>`; }).join("")}</div>`;
  const steps = list.map((s, n) => { const skip = s.k === "rover" && !roverNeeded(p) && s.i !== cur; const done = closed || s.i < cur; const on = s.i === cur && !closed;
    return `<div class="step ${done && !skip ? "done" : ""} ${on ? "on" : ""} ${skip ? "skip" : ""}"><i>${skip ? "–" : done ? ic("check", 14) : n + 1}</i><span>${esc(s.n)}</span></div>`; }).join("");
  const tail = isLead(p) ? `<div class="step"><i>→</i><span>Loyiha</span></div>` : `<div class="step ${closed ? "on done" : ""}"><i>${closed ? ic("check", 14) : "✓"}</i><span>Yopildi</span></div>`;
  return `<div class="stepper">${steps}${tail}</div>`;
}

/* ---------------- Doska kartalari ---------------- */
function stageCols(list, getP = x => x, which){
  const st = which === "lead" ? LSTAGES() : which === "proc" ? PSTAGES() : STAGES;
  const cols = st.map(s => ({k:s.k, n:s.n, cls:"st-" + s.k, items:list.filter(x => getP(x).status === "faol" && getP(x).stage === s.k)}));
  if (which !== "proc") cols.unshift({k:"kutish", n:"Qayta aloqa", cls:"st-kutish", items:list.filter(x => getP(x).status === "kutish")});
  return cols;
};
function stageProgress(p){
  if (p.stage === "texnolog"){ const all = [p.sale?.model3d ? "model3d" : null, "parts", "kirov", "furn"].filter(Boolean); return [all.filter(k => p.design?.checks?.[k]).length, all.length]; }
  if (p.stage === "material"){ const m = p.design?.mats || []; return m.length ? [m.filter(x => x.status === "olindi").length, m.length] : null; }
  if (p.stage === "furnitura"){ const m = p.design?.furn || []; return m.length ? [m.filter(x => x.status === "olindi").length, m.length] : null; }
  if (p.stage === "hisobot"){ const u = p.hand?.unfinished || []; return u.length ? [u.filter(x => x.done).length, u.length] : null; }
  return null;
};
function tcard(p, s){
  const due = s?.due; const late = due && due < today(); const pr = stageProgress(p);
  const dl = p.sale?.deadline; const dlLate = dl && dl < today() && p.status === "faol";
  const stName = p.status === "kutish" ? "Qayta aloqa" : SK[p.stage]?.n || "";
  return `<a class="tcard" href="#p-${p.id}" data-act="openFrom"><div class="pc-top"><span class="mono muted">${pno(p)}</span>${late ? pill("kechikdi", "bad") : due === today() ? pill("bugun", "warn") : due ? `<span class="t2">${fdate(due)}</span>` : ""}</div>
    <div class="t1">${esc(projectTitle(p))}</div><div class="t2">${esc(needText(p))}</div>
    <div class="pc-stage"><span class="stdot st-${p.status === "kutish" ? "kutish" : p.stage}"></span>${esc(stName)}</div>
    ${s ? `<div class="pc-next">${ic("check", 14)} ${esc(s.t)}</div><div class="pc-wait">Kutilmoqda: ${esc(s.wait || "")}${s.who ? ` · ${esc(userName(s.who))}` : ""}</div>` : ""}
    ${pathHTML(p)}
    ${pr ? `<div class="mini"><div class="bar"><i style="width:${pr[1] ? pr[0] / pr[1] * 100 : 0}%"></i></div><span>${pr[0]}/${pr[1]}</span></div>` : ""}
    ${dl && !isLead(p) ? `<div class="t2 ${dlLate ? "bad-t" : ""}">Muddat: ${fdate(dl)}</div>` : ""}</a>`;
};
function taskRow({p, s}){
  const late = s.due && s.due < today(), dueToday = s.due === today();
  return `<a class="row" href="#p-${p.id}" data-act="openFrom"><span class="stdot st-${p.status === "kutish" ? "kutish" : p.stage}"></span><div class="grow"><div class="t1">${esc(s.t)}</div><div class="t2">${pno(p)} · ${esc(projectTitle(p))} · ${esc(p.status === "kutish" ? "Qayta aloqa" : SK[p.stage]?.n || "")}</div></div>${late ? pill("kechikdi", "bad") : dueToday ? pill("bugun", "warn") : s.due ? `<span class="t2 nowrap">${fdate(s.due)}</span>` : ""}</a>`;
};
const addBtns = () => `<div class="quick-add"><button class="qa" data-act="newLead">${ic("plus", 20)}<b>Lid</b><span>Qo'ng'iroq yoki so'rov</span></button><button class="qa" data-act="newOrder">${ic("plus", 20)}<b>Buyurtma</b><span>Mebel va narx aniq, zaklat kutilmoqda</span></button><button class="qa pri" data-act="newProj">${ic("plus", 20)}<b>Loyiha</b><span>Zaklat olingan, jarayonga tushadi</span></button></div>`;

/* ---------------- Bosh sahifa ---------------- */
function vBosh(){
  const act = ST.projects.filter(p => p.status === "faol");
  const leads = act.filter(isLead), procs = act.filter(p => !isLead(p));
  const tasks = myTasks();
  const due = ST.projects.filter(p => p.status === "kutish" && p.decision?.followup && p.decision.followup <= today());
  let h = installHTML() + addBtns();
  const k = [["Vazifalarim", tasks.length, "", "#vazifalar"], ["Lidlar", leads.length + ST.projects.filter(p => p.status === "kutish").length, "", "#jarayonlar", "lead"], ["Jarayondagi loyihalar", procs.length, "", "#jarayonlar", "proc"], ["Qayta aloqa kerak", due.length, due.length ? "warn" : "", "#jarayonlar", "lead"]];
  if (canFin()){
    k.push(["Bu oy tushum", mshort(sum(ST.payments.filter(p => inPeriod(p.date, "oy")), p => p.amount)), "", "#moliya"]);
    k.push(["Qarzdorlik", mshort(sum(ST.projects, projectDebt)), "", "#moliya"]);
  }
  h += `<div class="kpis">${k.map(([l, v, t, href, jv]) => `<a class="kpi ${t}" href="${href}" ${jv ? `data-act="jgo" data-v="${jv}"` : ""}><span>${esc(l)}</span><b>${v}</b></a>`).join("")}</div>`;
  const bar = (list, sts, extra = "") => `<div class="stagebar scroll">${extra}${sts.map(s => { const n = list.filter(p => p.stage === s.k).length; return `<button class="stg ${n ? "" : "zero"}" data-act="jgo" data-v="${s.lead ? "lead" : "proc"}"><b>${n}</b><span>${esc(s.n)}</span></button>`; }).join("")}</div>`;
  const kut = ST.projects.filter(p => p.status === "kutish").length;
  h += `<div class="card"><div class="card-h"><h2>Lidlar</h2><a class="small" href="#jarayonlar" data-act="jgo" data-v="lead">Doska</a></div>${bar(leads, LSTAGES(), `<button class="stg ${kut ? "" : "zero"}" data-act="jgo" data-v="lead"><b>${kut}</b><span>Qayta aloqa</span></button>`)}</div>`;
  h += `<div class="card"><div class="card-h"><h2>Loyihalar jarayonda</h2><a class="small" href="#jarayonlar" data-act="jgo" data-v="proc">Doska</a></div>${bar(procs, PSTAGES().filter(s => s.k !== "rover" || procs.some(p => p.stage === "rover")))}</div>`;
  h += `<div class="grid2"><div class="card"><div class="card-h"><h2>Navbatdagi ishlar</h2><a class="small" href="#vazifalar">Hammasi</a></div>${tasks.length ? `<div class="list">${tasks.slice(0, 7).map(taskRow).join("")}</div>` : `<div class="empty">Hozircha vazifa yo'q</div>`}</div>`;
  const logs = ST.projects.flatMap(p => (p.log || []).map(l => ({...l, p}))).sort((a, b) => String(b.ts || "").localeCompare(String(a.ts || ""))).slice(0, 8);
  h += `<div class="card"><div class="card-h"><h2>So'nggi o'zgarishlar</h2></div>${logs.length ? `<div class="list">${logs.map(l => `<a class="row" href="#p-${l.p.id}"><div class="grow"><div class="t1">${esc(l.t)}</div><div class="t2">${pno(l.p)} · ${esc(projectTitle(l.p))} · ${esc(l.u || "")}</div></div><span class="t2 nowrap">${esc(l.d || "")}</span></a>`).join("")}</div>` : `<div class="empty">Hali o'zgarish yo'q</div>`}</div></div>`;
  return h;
};

/* ---------------- Vazifalar ---------------- */
function vVazifalar(){
  const t = myTasks();
  let h = `<div class="head"><div><h1>Vazifalar</h1><p class="muted">Har bir loyiha qaysi bosqichda va nimani kutyapti. Kartani bosing — loyiha ochiladi</p></div><button class="btn pri newp" data-act="newProject">${ic("plus", 18)} Qo'shish</button></div>`;
  if (!t.length) return h + `<div class="card"><div class="empty"><h3>Vazifa yo'q</h3><p>Sizga biriktirilgan ish hozircha yo'q.</p></div></div>`;
  const late = t.filter(x => x.s.due && x.s.due < today()).length, tod = t.filter(x => x.s.due === today()).length;
  if (late || tod) h += `<div class="chips" style="margin-bottom:12px">${late ? pill(late + " ta kechikkan", "bad") : ""} ${tod ? pill(tod + " ta bugun", "warn") : ""}</div>`;
  return h + boardHTML(stageCols(t, x => x.p), x => tcard(x.p, x.s), {hideEmpty:true});
};

/* ---------------- Jarayonlar ---------------- */
function vJarayonlar(){
  const me = ST.me.id; const lead = UI.jview === "lead";
  let list = ST.projects.filter(p => p.status === "faol" || p.status === "kutish");
  if (UI.jmine) list = list.filter(p => { const s = nextStep(p); return p.sellerId === me || p.managerId === me || s?.who === me || (s?.all || []).includes(me); });
  list.sort((a, b) => (a.sale?.deadline || "9999").localeCompare(b.sale?.deadline || "9999"));
  const L = list.filter(p => isLead(p) || p.status === "kutish"), P = list.filter(p => p.status === "faol" && !isLead(p));
  let h = `<div class="head"><div><h1>Jarayonlar</h1><p class="muted">${lead ? "Lidlar: qo'ng'iroqdan zaklat olinguncha" : "Loyihalar yo'li: texnologdan hisobot va yopishgacha"}</p></div><button class="btn pri newp" data-act="newProject">${ic("plus", 18)} Qo'shish</button></div>`;
  h += `<div class="toolbar" style="flex-wrap:wrap"><div class="mode"><button class="${!lead ? "on" : ""}" data-act="jview" data-v="">Loyihalar (${P.length})</button><button class="${lead ? "on" : ""}" data-act="jview" data-v="lead">Lidlar (${L.length})</button></div>
    <div class="chips"><button class="chip ${!UI.jmine ? "on" : ""}" data-act="jmine" data-v="">Hammasi</button><button class="chip ${UI.jmine ? "on" : ""}" data-act="jmine" data-v="1">Menikilar</button></div></div>`;
  if (lead) return h + boardHTML(stageCols(L, x => x, "lead"), p => tcard(p, nextStep(p)));
  const cols = stageCols(P, x => x, "proc").filter(c => c.k !== "rover" || c.items.length);
  return h + boardHTML(cols, p => tcard(p, nextStep(p)));
};

/* ---------------- Loyiha sahifasidagi hozirgi bosqich ---------------- */
const _cardOld = p => currentCardBase(p);
function matRows(p){ return (p.design?.mats || []).map((f, i) => ({...f, i})); }
function matListHTML(p){
  const rows = matRows(p); const pend = rows.filter(f => f.status !== "olindi");
  const head = `<div class="furn-h"><div class="t2">${rows.length ? `${rows.length - pend.length}/${rows.length} olindi · reja ${money(sum(rows, f => num(f.qty) * num(f.price)))}` : "Ro'yxat bo'sh"}</div><div class="actions" style="margin:0">${pend.length ? `<button class="btn sm pri" data-act="matBuy" data-id="${p.id}">${ic("check", 14)} Material keldi — tasdiqlash</button><button class="btn sm" data-act="matCopy" data-id="${p.id}">${ic("copy", 14)} Ro'yxat</button>` : ""}<button class="btn sm" data-act="matAdd" data-id="${p.id}">+ Material</button></div></div>`;
  if (!rows.length) return head + `<p class="muted small">Kerakli plita va materiallarni qo'shing: LDSP, MDF, DVP, akril va boshqalar (list soni bilan). Narx bazadan o'zi qo'yiladi.</p>`;
  return head + `<div class="tblw"><table class="tbl"><thead><tr><th>Material</th><th class="r">List</th><th class="r">Narx</th><th class="r">Summa</th><th>Holat</th><th></th></tr></thead><tbody>${rows.map(f => { const got = f.status === "olindi"; const q = got ? num(f.factQty ?? f.qty) : num(f.qty), pr = got ? num(f.factPrice ?? f.price) : num(f.price); const diff = got && Math.round(pr) !== Math.round(num(f.price));
    return `<tr><td class="t1">${esc(f.name)}</td><td class="r">${q}</td><td class="r">${mshort(pr)}${diff ? `<div class="t2">reja ${mshort(f.price)}</div>` : ""}</td><td class="r">${money(q * pr)}</td><td>${got ? pill("✓ olindi", "ok") : pill("kerak", "warn")}</td><td class="r">${got ? "" : `<button class="iconbtn sm" data-act="matDel" data-id="${p.id}" data-i="${f.i}" aria-label="O'chirish">${ic("trash", 16)}</button>`}</td></tr>`; }).join("")}</tbody></table></div>`;
}
/* Uslugalar rejasi: kesish, kromka, rover — narxlar bazadan */
function planEst(p){
  const pr = p.prod || {}; const sheets = num(pr.sheets) || sum(p.design?.mats || [], m => m.qty);
  const cut = sheets * svcUnit("kesish", pr.cutService), edge = num(pr.meters) * svcUnit("kromka", pr.edgeService, pr.edgeType || "0.4 mm", pr.double), rov = pr.rover ? num(pr.roverQty) * svcUnit("rover", pr.roverService) : 0;
  const mat = sum(p.design?.mats || [], m => num(m.qty) * num(m.price)), furn = sum(p.design?.furn || [], f => num(f.qty) * num(f.price));
  return {sheets, cut, edge, rov, mat, furn, total:cut + edge + rov + mat + furn};
}
function planHTML(p){
  const pr = p.prod || {}; const E = planEst(p);
  return `${kv([["Raspil (kesish)", pr.cutService ? `${esc(svcName(pr.cutService))}${pr.saw ? " · " + esc(pr.saw) : ""} · ${E.sheets} list${E.cut ? " ≈ " + money(E.cut) : ""}` : "tanlanmagan"],
    ["Kromka", pr.edgeService ? `${esc(svcName(pr.edgeService))} · ${esc(pr.edgeType || "0.4 mm")}${pr.double ? " dvaynoy" : ""}${pr.meters ? ` · ${num(pr.meters)} m` : ""}${E.edge ? " ≈ " + money(E.edge) : ""}` : "tanlanmagan"],
    ["Rover / stanok", pr.rover ? `${esc(svcName(pr.roverService))}${pr.roverQty ? ` · ${num(pr.roverQty)} detal` : ""}${E.rov ? " ≈ " + money(E.rov) : ""}${pr.machines ? " · " + esc(pr.machines) : ""}` : pr.machines ? esc(pr.machines) : "kerak emas"]])}
    <div class="actions" style="margin-top:6px"><button class="btn sm" data-act="prodPlan" data-id="${p.id}">${ic("edit", 14)} Uslugalar va miqdorlar</button></div>`;
}
function estimateHTML(p){
  const E = planEst(p); const rev = projectPrice(p) + projectExtra(p);
  const rows = [["Material", E.mat], ["Raspil (kesish)", E.cut], ["Kromka", E.edge], ["Rover", E.rov], ["Furnitura", E.furn]].filter(r => r[1]);
  if (!rows.length) return "";
  return `<div class="sub">Taxminiy tannarx (bazadagi narxlar bo'yicha)</div><div class="tblw"><table class="tbl"><tbody>${rows.map(([n, v]) => `<tr><td>${n}</td><td class="r">${money(v)}</td></tr>`).join("")}<tr class="tot"><td>Jami taxminan</td><td class="r">${money(E.total)}</td></tr>${canFin() && rev ? `<tr><td class="t2">Shartnomadan qoladi (yig'ish, o'rnatish, yo'l kirasiz)</td><td class="r t2">${money(rev - E.total)}</td></tr>` : ""}</tbody></table></div>`;
}
const furnMini = p => { const f = p.design?.furn || []; if (!f.length) return ""; const left = f.filter(x => x.status !== "olindi").length; return `<details class="acc"><summary>${ic("check", 16)} Furnitura (parallel): ${left ? `${left} xil olinishi kerak` : "hammasi olindi"}</summary>${furnListHTML(p)}</details>`; };

function currentCard(p){
  if (p.status !== "faol") return _cardOld(p);
  const s = SK[p.stage]; if (!s) return _cardOld(p);
  const a = (act, label, cls = "", extra = "") => `<button class="btn ${cls}" data-act="${act}" data-id="${p.id}" ${extra}>${label}</button>`;
  const nx = !s.lead ? stageAfter(p, p.stage) : null; const nxName = nx ? SK[nx].n : "";
  const back = isRole("admin","menejer") && !["lead","texnolog"].includes(p.stage) ? `<button class="btn sm ghost" data-act="stageBack" data-id="${p.id}">← Oldingi bosqich</button>` : "";
  let body = "", acts = "";
  switch (p.stage){
    case "lead": {
      body = kv([["Qanday mebel", esc(needText(p))], ["Tafsilot", esc(p.need?.desc || "")], ["Taxminiy narx", p.lead?.approxPrice ? money(p.lead.approxPrice) + " (aytilgan)" : "aytilmagan"], ["Sotuvchi", esc(userName(p.sellerId))], ["Izoh", esc(p.lead?.note || "")]]);
      acts = a("toZamer", "O'lchovga yuborish →", "pri big") + a("priceSet", "Narx aytildi → zaklat kutish", "big") + a("thinking", "O'ylab ko'radi") + a("refuse", "Rad etdi", "danger");
      break;
    }
    case "zamer": {
      const z = p.zamer || {};
      body = kv([["O'lchovchi", esc(userName(z.assignedTo))], ["Rejadagi sana", fdate(z.plannedDate) + (z.plannedTime ? " " + esc(z.plannedTime) : "")], ["Taxminiy narx", p.lead?.approxPrice ? money(p.lead.approxPrice) : ""], ["Izoh", esc(z.note || "")]]);
      acts = a("zamerDone", "O'lchov natijasi va aniq narx", "pri big") + a("toZamer", "O'lchovchi / sana") + a("thinking", "O'ylab ko'radi") + a("refuse", "Rad etdi", "danger");
      break;
    }
    case "kelishuv": {
      const z = p.zamer || {};
      body = kv([["Aniq narx", z.exactPrice ? `<b>${money(z.exactPrice)}</b>` : p.lead?.approxPrice ? "≈ " + money(p.lead.approxPrice) : "aytilmagan"], ["O'lchandi", z.doneDate ? fdate(z.doneDate) + " · " + esc(userName(z.by)) : ""], ["O'lchamlar", z.dims ? `<span class="pre">${esc(z.dims)}</span>` : ""], ["Hisob", z.calc ? `<span class="pre">${esc(z.calc)}</span>` : ""], ["3D model", z.model3d === undefined ? "" : z.model3d ? "kerak" : "kerak emas"]])
        + `<p class="small muted">Mijoz zaklat bergach, buyurtma <b>loyiha</b> bo'lib jarayonga tushadi va texnologga o'tadi.</p>`;
      acts = a("sold", `${ic("check", 18)} Zaklat olindi — loyihaga o'tkazish`, "pri big") + a("zamerDone", "Narx va o'lchamni tahrirlash") + a("thinking", "O'ylab ko'radi") + a("refuse", "Rad etdi", "danger");
      break;
    }
    case "texnolog": {
      const d = p.design || {};
      const checks = [p.sale?.model3d ? ["model3d", "3D model tayyorlandi"] : null, ["parts", "O'lchamlar va detallar ro'yxati chiqarildi"], ["kirov", "Kirov (raskroy) qilindi"], ["furn", "Furnitura hisobi chiqarildi"]].filter(Boolean);
      body = `${kv([["Texnolog", esc(userName(d.by))], ["O'lchamlar (o'lchovdan)", p.zamer?.dims ? `<span class="pre">${esc(p.zamer.dims)}</span>` : ""], ["Izoh", esc(d.note || "")]])}
        <div class="checks">${checks.map(([k, n]) => checkBtn(p, "design", k, n, d.checks?.[k])).join("")}</div>
        <div class="sub">Material hisobi</div>${matListHTML(p)}
        <div class="sub">Stanoklar va uslugalar</div>${planHTML(p)}
        <div class="sub">Furnitura hisobi</div>${furnListHTML(p)}
        ${estimateHTML(p)}`;
      acts = a("stageNext", `Material xaridiga berish →`, "pri big") + a("designEdit", "Texnolog va izoh");
      break;
    }
    case "material": {
      body = `<div class="sub" style="margin-top:0">Sotib olinadigan materiallar</div>${matListHTML(p)}
        <div class="qexp"><button class="btn sm" data-act="expAdd" data-id="${p.id}" data-c="material">+ Boshqa material xarajati</button><button class="btn sm" data-act="expAdd" data-id="${p.id}" data-c="yol_sex">+ Yo'l kira</button></div>${stageExpenses(p, ["material"])}${furnMini(p)}`;
      acts = a("stageNext", `Raspilga berish →`, "pri big");
      break;
    }
    case "kesish": case "kromka": case "rover": {
      const c = p.stage, pr = p.prod || {};
      const svc = c === "kesish" ? pr.cutService : c === "kromka" ? pr.edgeService : pr.roverService;
      const qty = c === "kesish" ? (num(pr.sheets) || sum(p.design?.mats || [], m => m.qty)) : c === "kromka" ? num(pr.meters) : num(pr.roverQty);
      const unit = svcUnit(c, svc, pr.edgeType || "0.4 mm", pr.double);
      body = `${kv([["Usluga (sex)", svc ? esc(svcName(svc)) : "tanlanmagan"], c === "kesish" ? ["Arra", esc(pr.saw || "")] : null, c === "kromka" ? ["Kromka turi", esc((pr.edgeType || "0.4 mm") + (pr.double ? " · dvaynoy" : ""))] : null, ["Miqdor (reja)", qty ? qty + (c === "kesish" ? " list" : c === "kromka" ? " m" : " detal") : ""], ["Narx (bazada)", unit ? money(unit) + (c === "kesish" ? " / list" : c === "kromka" ? " / m" : " / detal") : "kiritilmagan"], ["Taxminiy summa", qty && unit ? money(qty * unit) : ""], c === "rover" && pr.machines ? ["Boshqa stanoklar", esc(pr.machines)] : null].filter(Boolean))}
        ${stageExpenses(p, c === "rover" ? ["rover","stanok"] : [c])}${c === "rover" ? `<div class="qexp"><button class="btn sm" data-act="expAdd" data-id="${p.id}" data-c="stanok">+ Boshqa stanok xarajati</button></div>` : `<div class="qexp"><button class="btn sm" data-act="expAdd" data-id="${p.id}" data-c="yol_sex">+ Yo'l kira</button></div>`}${furnMini(p)}`;
      acts = a("svcDone", `${ic("check", 18)} ${c === "kesish" ? "Kesildi" : c === "kromka" ? "Kromkalandi" : "Rover qilindi"} — ${esc(nxName)}ga →`, "pri big", `data-c="${c}"`) + (c === "rover" ? a("roverSkip", "Rover kerak emas") : "") + a("prodPlan", "Usluga va miqdor");
      break;
    }
    case "furnitura": {
      body = `${furnListHTML(p)}<div class="qexp"><button class="btn sm" data-act="expAdd" data-id="${p.id}" data-c="yol_sex">+ Yo'l kira: usluga → sex</button><button class="btn sm" data-act="expAdd" data-id="${p.id}" data-c="furnitura">+ Boshqa furnitura xarajati</button></div>${stageExpenses(p, ["furnitura","yol_sex"])}`;
      acts = a("stageNext", "Yig'ishga berish →", "pri big");
      break;
    }
    case "yigish": case "ornatish": {
      const html = _cardOld(p); // eski karta: yig'uvchilar / o'rnatish
      const inner = html.replace(/^<div class="card now">[\s\S]*?<\/div><\/div><\/div>/, "").replace(/<div class="actions">[\s\S]*$/, "");
      body = inner + (p.stage === "yigish" ? `<div class="qexp"><button class="btn sm" data-act="expAdd" data-id="${p.id}" data-c="yol_sex">+ Yo'l kira: usluga → sex</button></div>` : "");
      acts = p.stage === "yigish" ? a("stageNext", "Yig'ildi — yetkazish va o'rnatishga →", "pri big") + a("addWorker", "+ Yig'uvchi") + a("asmEdit", "Menejer, sana, izoh")
        : a("stageNext", "O'rnatildi — hisobotga →", "pri big") + a("installEdit", "Sana va jamoa");
      break;
    }
    case "hisobot": {
      const hd = p.hand || {}; const debt = projectPrice(p) + projectExtra(p) - projectPaid(p);
      const cl = COMPLAINTS.filter(c => (hd.complaints || []).includes(c[0])).map(c => c[1]);
      const rep = p.report || {};
      body = `<div class="debt ${debt > 0 ? "" : "ok"}"><div><span>Mijozdan olinishi kerak</span><b>${money(Math.max(0, debt))}</b><small>Shartnoma ${money(projectPrice(p))}${projectExtra(p) ? " + qo'shimcha " + money(projectExtra(p)) : ""} · to'langan ${money(projectPaid(p))}</small></div>${debt > 0 ? `<button class="btn pri" data-act="payAdd" data-id="${p.id}" data-k="qoldiq">To'lov qabul qilish</button>` : pill("To'liq to'langan", "ok")}</div>
        ${kv([["Topshirilgan sana", fdate(hd.date)], ["Mijoz rozimi", hd.satisfied ? {ha:"Ha, hammasidan rozi", qisman:"Qisman rozi", yoq:"Rozi emas"}[hd.satisfied] : ""], ["Norozilik", cl.length ? esc(cl.join(", ")) : ""], ["Izoh", esc(hd.complaintText || "")], ["Qo'shimcha xizmat", hd.extra ? esc(hd.extra) + (hd.extraPrice ? " · " + money(hd.extraPrice) : "") : ""]])}
        ${unfinHTML(p)}
        <div class="sub">Smeta: nimaga qancha ketdi</div>${ledgerHTML(p)}
        ${rep.at ? `<div class="rep-ok">${ic("check", 18)} <div><b>Hisobot topshirildi</b><span class="t2">${esc(userName(rep.by))} · ${fdate(rep.at)}${rep.note ? " · " + esc(rep.note) : ""}</span></div></div>` : ""}`;
      const canClose = isRole("admin","buxgalter");
      acts = rep.at ? (canClose ? a("close", "Loyihani yopish", "pri big") : `<span class="small muted">Rahbar yoki buxgalter tasdiqlab loyihani yopadi</span>`) + (isRole("admin","buxgalter","menejer") ? a("reportUndo", "Hisobotni qaytarish") : "")
        : a("reportSubmit", "Hisobotni topshirish", "pri big") + a("handEdit", "Mijoz fikri, chala ishlar, qo'shimcha xizmat");
      break;
    }
  }
  const pos = s.lead ? `Lid · ${LSTAGES().findIndex(x => x.k === s.k) + 1}/${LSTAGES().length}` : `Jarayon · ${PSTAGES().findIndex(x => x.k === s.k) + 1}/${PSTAGES().length}`;
  return `<div class="card now"><div class="card-h"><div><div class="sub" style="margin:0">${pos}</div><h2>${esc(s.n)}</h2><div class="t2">${esc(s.d)}</div></div>${back}</div>${body}<div class="actions">${acts}</div></div>`;
};

/* Smeta (buxgalteriya): har bir jarayon bo'yicha nima olingani va qancha to'langani */
const LEDGER = [["Material", ["material"]], ["Raspil (kesish)", ["kesish"]], ["Kromka", ["kromka"]], ["Rover va stanoklar", ["rover","stanok"]], ["Furnitura", ["furnitura"]], ["Yo'l kira", ["yol_sex","yol_mijoz"]], ["Yig'ish (ish haqi)", ["yigish"]], ["O'rnatish (ish haqi)", ["ornatish"]], ["Xodimlar haqi (foiz, bonus)", ["xodim_haqi"]], ["Boshqa", ["boshqa"]]];
function ledgerLines(e){
  const d = e.details || {};
  if (d.items) return d.items.map(x => `${x.name} — ${grp(num(x.qty))} × ${money(x.unit)} = ${money(num(x.qty) * num(x.unit))}`);
  const q = d.sheets ? d.sheets + " list" : d.meters ? d.meters + " m" : d.qty ? d.qty + (e.category === "rover" ? " detal" : " dona") : "";
  const what = [d.name, e.service_id ? svcName(e.service_id) : "", d.saw, d.edgeType ? d.edgeType + (d.double ? " dvaynoy" : "") : "", d.worker ? userName(d.worker) : "", d.route, d.supplier].filter(Boolean).join(", ");
  return [(what || EXP[e.category]?.n || e.category) + (q ? ` — ${q}${d.unit ? " × " + money(d.unit) : ""}` : "") + (e.note ? ` (${e.note})` : "")];
}
function ledgerHTML(p){
  const ex = ST.expenses.filter(e => e.project_id === p.id).sort((a, b) => a.date.localeCompare(b.date));
  const known = LEDGER.flatMap(x => x[1]);
  const groups = LEDGER.map(([n, cats]) => ({n, list:ex.filter(e => cats.includes(e.category) || (n === "Boshqa" && !known.includes(e.category)))})).filter(g => g.list.length);
  if (!groups.length) return `<p class="muted small">Hali xarajat yozilmagan.</p>`;
  const total = sum(ex, e => e.amount); const rev = projectPrice(p) + projectExtra(p);
  return `<div class="ledger">${groups.map(g => `<div class="lg"><div class="lg-h"><b>${esc(g.n)}</b><b>${money(sum(g.list, e => e.amount))}</b></div>${g.list.map(e => `<div class="lg-r"><span>${ledgerLines(e).map(esc).join("<br>")}</span><span class="t2 nowrap">${fdate(e.date)}</span><span class="nowrap">${money(e.amount)}</span></div>${(e.details?.photos || []).length ? thumbsHTML(e.details.photos) : ""}`).join("")}</div>`).join("")}
    <div class="lg tot"><div class="lg-h"><b>Jami xarajat</b><b>${money(total)}</b></div>${canFin() && rev ? `<div class="lg-h"><span>Shartnoma${projectExtra(p) ? " + qo'shimcha" : ""}</span><span>${money(rev)}</span></div><div class="lg-h"><b>Qoladi (xodimlar ulushigacha)</b><b class="${rev - total >= 0 ? "ok-t" : "bad-t"}">${money(rev - total)}</b></div>` : ""}</div></div>`;
}

/* Bajarilgan bosqichlar */
function doneStages(p){
  const cur = p.status === "yopilgan" ? 99 : SK[p.stage]?.i ?? 0;
  const ix = k => SK[k].i; const parts = [];
  if (cur > ix("lead") || p.status !== "faol") parts.push(["Lid", kv([["Qanday mebel", esc(needText(p))], ["Taxminiy narx", p.lead?.approxPrice ? money(p.lead.approxPrice) : "aytilmagan"], ["Sotuvchi", esc(userName(p.sellerId))], ["Sana", fdate(p.created_at)]])]);
  if (cur > ix("kelishuv") && (p.zamer || p.sale)) parts.push(["O'lchov va zaklat", kv([["O'lchovchi", esc(userName(p.zamer?.by || p.zamer?.assignedTo))], ["O'lchandi", fdate(p.zamer?.doneDate)], ["O'lchamlar", p.zamer?.dims ? `<span class="pre">${esc(p.zamer.dims)}</span>` : ""]]) + (p.sale ? kv([["Loyihaga o'tdi", fdate(p.sale.date)], ["Shartnoma narxi", money(p.sale.price)], ["Muddat", fdate(p.sale.deadline)], ["Menejer", esc(userName(p.managerId))]]) : "")]);
  if (cur > ix("texnolog")) parts.push(["Texnolog", kv([["Texnolog", esc(userName(p.design?.by))], ["Material rejasi", money(sum(p.design?.mats || [], f => num(f.qty) * num(f.price)))], ["Furnitura rejasi", money(sum(p.design?.furn || [], f => num(f.qty) * num(f.price)))]])]);
  if (cur > ix("material")) parts.push(["Material xaridi", matListHTML(p) + stageExpenses(p, ["material"])]);
  if (cur > ix("kesish")) parts.push(["Raspil (kesish)", stageExpenses(p, ["kesish"]) || `<p class="muted small">Xarajat yozilmagan</p>`]);
  if (cur > ix("kromka")) parts.push(["Kromka", stageExpenses(p, ["kromka"]) || `<p class="muted small">Xarajat yozilmagan</p>`]);
  if (cur > ix("rover") && roverNeeded(p)) parts.push(["Rover va stanoklar", stageExpenses(p, ["rover","stanok"]) || `<p class="muted small">Xarajat yozilmagan</p>`]);
  if (cur > ix("furnitura")) parts.push(["Furnitura", furnListHTML(p) + stageExpenses(p, ["yol_sex"])]);
  if (cur > ix("yigish")) parts.push(["Yig'ish", kv([["Yig'uvchilar", (p.asm?.workers || []).map(w => esc(userName(w.id)) + " (" + money(w.pay) + ")").join(", ")]]) + stageExpenses(p, ["yigish"])]);
  if (cur > ix("ornatish")) parts.push(["Yetkazish va o'rnatish", kv([["Sana", fdate(p.install?.date)], ["Jamoa", (p.install?.team || []).map(userName).map(esc).join(", ")]]) + stageExpenses(p, ["yol_mijoz","ornatish"])]);
  if (!parts.length) return "";
  return `<div class="card"><div class="card-h"><h2>Bajarilgan bosqichlar</h2></div>${parts.map(([n, b]) => `<details class="acc"><summary>${ic("check", 16)} ${esc(n)}</summary>${b}</details>`).join("")}</div>`;
};

/* ---------------- Narx maydoni: bazadagi narx qulflangan, «Narxni o'zgartirish» bilan ochiladi ---------------- */
function lockPrice(input, price, btnHost){
  if (!input) return;
  const host = btnHost || input.parentElement; let b = host.querySelector(".unlock");
  if (price > 0 && !input.dataset.t){
    input.value = Math.round(price); input.readOnly = true; input.classList.add("locked");
    if (!b){ host.insertAdjacentHTML("beforeend", `<button type="button" class="btn sm unlock" data-act="unlockPrice">${ic("edit", 14)} Narxni o'zgartirish</button>`); }
  } else if (!input.dataset.t){ input.readOnly = false; input.classList.remove("locked"); if (b) b.remove(); }
}

/* ---------------- Yangi lid / buyurtma / loyiha ---------------- */
const _newLead = ACT.newProject;
function clientFields(){ return `${fld("Mijozning ism familiyasi", "name", "", {req:true, auto:"name"})}${fld("Telefon", "phone", "+998 ", {req:true, type:"tel", auto:"tel"})}${fld("Mebel o'rnatiladigan manzil", "address", "", {full:true, ph:"Shahar, tuman, ko'cha, uy"})}`; }
function itemsBlock(){ return `<div class="sub">Mebellar</div><div id="oitems">${oiRowHTML({type:"Oshxona"})}</div><button type="button" class="btn" data-act="oiAdd" style="margin-top:8px">${ic("plus", 16)} Yana mebel qo'shish</button><datalist id="dl-colors">${COLORS.map(c => `<option value="${esc(c)}">`).join("")}</datalist>`; }
function readItems(){ return [...document.querySelectorAll("#oitems .oitem")].map(r => { const g = f => r.querySelector(`[data-f="${f}"]`)?.value || ""; return {type:g("type"), material:g("material"), color:g("color").trim(), qty:num(g("qty")) || 1, mattress:g("mattress"), desc:g("desc").trim()}; }); }
function checkPhone(phone){ if (phone.replace(/\D/g, "").length < 7) throw new Error("Telefon raqamini to'liq kiriting"); return ST.projects.find(p => p.client?.phone && p.client.phone.replace(/\D/g, "").slice(-9) === phone.replace(/\D/g, "").slice(-9) && p.status !== "yopilgan" && p.status !== "rad"); }
Object.assign(ACT, {
  jgo: e => { UI.jview = e.dataset.v === "lead" ? "lead" : ""; if (location.hash === "#jarayonlar") render(); else location.hash = "jarayonlar"; },
  newProject: () => openModal({title:"Nima qo'shamiz?", ok:"Yopish", noFocus:true, body:addBtns(), submit: async () => {}}),
  newLead: () => { closeModal(); _newLead(); },
  newOrder: () => openModal({title:"Yangi buyurtma", wide:true, ok:"Buyurtmani saqlash", body:`<p class="small muted" style="margin-top:0">Mebel va narx aniq, mijozdan zaklat kutilmoqda. Zaklat olingach «Loyihaga o'tkazish» bosiladi.</p><div class="form">${clientFields()}
      ${fld("Aytilgan narx", "price", "", {num:true, hint:"mijozga aytilgan aniq narx"})}${fld("Sotuvchi", "seller", ST.me.id, {sel:userOpts(null)})}
      ${fld("Yetkazib berish", "delivery", true, {check:"Yetkazib berish kiradi"})}${fld("O'rnatish", "install", true, {check:"O'rnatish kiradi"})}
      ${fld("Qayerdan keldi", "source", "", {sel:[["", "— tanlang —"], ...SOURCES.map(s => [s, s])]})}${fld("Zaklat qachon kutiladi", "follow", addDays(3), {type:"date"})}</div>${itemsBlock()}<div class="form" style="margin-top:12px">${fld("Izoh", "note", "", {area:true, full:true, rows:2})}</div>`,
    submit: async v => {
      const phone = v.phone.trim(); const dup = checkPhone(phone); if (!v.name.trim()) throw new Error("Mijozning ismini kiriting");
      const items = readItems(); if (!items.length) throw new Error("Kamida bitta mebel qo'shing");
      const price = num(v.price);
      const p = {stage:price ? "kelishuv" : "lead", status:"faol", sellerId:v.seller || ST.me.id, client:{name:v.name.trim(), phone, address:v.address.trim(), source:v.source}, need:{types:[...new Set(items.map(i => i.type))], desc:v.note}, lead:{approxPrice:price, note:v.note, date:today()},
        zamer:price ? {exactPrice:price, doneDate:today(), by:ST.me.id} : undefined, decision:{followup:v.follow}, order:{items, delivery:!!v.delivery, install:!!v.install, note:v.note, filledAt:today()}, log:[]};
      log(p, `Buyurtma qo'shildi: ${items.map(r => r.type).join(", ")}${price ? ` · narx ${money(price)}` : ""}`);
      const s = await saveP(p, dup ? `Saqlandi. Diqqat: bu raqam ${pno(dup)} da ham bor` : "Buyurtma saqlandi"); location.hash = "p-" + s.id;
    }}),
  newProj: () => openModal({title:"Yangi loyiha (zaklat olingan)", wide:true, ok:"Loyihani jarayonga tushirish", body:`<div class="form">${clientFields()}
      ${fld("Shartnoma narxi", "price", "", {num:true, req:true})}${fld("Olingan zaklat", "pre", "", {num:true, req:true})}
      ${fld("To'lov usuli", "method", "naqd", {sel:Object.entries(PAY_METHODS)})}${fld("Topshirish muddati", "deadline", addDays(num(ST.settings.defaultDays) || 25), {type:"date"})}
      ${fld("Loyiha menejeri", "manager", isRole("menejer") ? ST.me.id : "", {sel:userOpts(["menejer","admin"])})}${fld("Texnolog", "tech", "", {sel:userOpts(["texnolog","menejer","admin"])})}
      ${fld("Sotuvchi", "seller", ST.me.id, {sel:userOpts(null)})}${fld("3D model kerakmi", "model3d", "yoq", {sel:[["ha","Ha"],["yoq","Yo'q"]]})}
      ${fld("Yetkazib berish", "delivery", true, {check:"Yetkazib berish kiradi"})}${fld("O'rnatish", "install", true, {check:"O'rnatish kiradi"})}</div>${itemsBlock()}<div class="form" style="margin-top:12px">${fld("Izoh", "note", "", {area:true, full:true, rows:2})}</div>`,
    submit: async v => {
      const phone = v.phone.trim(); const dup = checkPhone(phone); if (!v.name.trim()) throw new Error("Mijozning ismini kiriting");
      if (!(num(v.price) > 0)) throw new Error("Shartnoma narxini kiriting"); if (!(num(v.pre) > 0)) throw new Error("Olingan zaklat summasini kiriting");
      const items = readItems(); if (!items.length) throw new Error("Kamida bitta mebel qo'shing");
      const p = {stage:"texnolog", status:"faol", sellerId:v.seller || ST.me.id, managerId:v.manager || null, client:{name:v.name.trim(), phone, address:v.address.trim()}, need:{types:[...new Set(items.map(i => i.type))], desc:v.note}, lead:{approxPrice:num(v.price), date:today()},
        zamer:{exactPrice:num(v.price)}, sale:{date:today(), price:num(v.price), deadline:v.deadline, model3d:v.model3d === "ha", note:v.note, by:ST.me.id}, decision:{type:"sotildi", date:today()},
        design:{by:v.tech || ""}, order:{items, delivery:!!v.delivery, install:!!v.install, note:v.note, filledAt:today()}, log:[]};
      log(p, `Loyiha qo'shildi: ${money(v.price)}, zaklat ${money(v.pre)}, muddat ${fdate(v.deadline)}`);
      const s = await saveP(p, dup ? `Saqlandi. Diqqat: bu raqam ${pno(dup)} da ham bor` : "Loyiha jarayonga tushdi");
      await addPay(s, v.pre, "zaklat", v.method, "Oldindan to'lov (zaklat)"); location.hash = "p-" + s.id;
    }}),
  priceSet: e => { const p = getP(e.dataset.id); openModal({title:"Narx aytildi — zaklat kutilmoqda", body:`<div class="form">${fld("Mijozga aytilgan narx", "price", p.zamer?.exactPrice || p.lead?.approxPrice || "", {num:true, req:true})}${fld("Zaklat qachon kutiladi", "follow", addDays(3), {type:"date"})}${fld("Izoh", "note", "", {area:true, full:true, rows:2})}</div>`,
    submit: async v => { if (!(num(v.price) > 0)) throw new Error("Narxni kiriting"); p.zamer = {...(p.zamer || {}), exactPrice:num(v.price)}; p.decision = {...(p.decision || {}), followup:v.follow, note:v.note}; p.stage = "kelishuv"; log(p, `Narx aytildi: ${money(v.price)}, zaklat kutilmoqda`); await saveP(p, "Zaklat kutilmoqda"); }}); },
  sold: e => { const p = getP(e.dataset.id); const price = p.zamer?.exactPrice || p.lead?.approxPrice || ""; openModal({title:"Zaklat olindi — loyiha jarayonga tushadi", wide:true, ok:"Loyihaga o'tkazish", body:`<div class="form">
      ${fld("Shartnoma narxi", "price", price, {num:true, req:true})}${fld("Olingan zaklat", "pre", "", {num:true, req:true})}
      ${fld("To'lov usuli", "method", "naqd", {sel:Object.entries(PAY_METHODS)})}${fld("Topshirish muddati", "deadline", addDays(num(ST.settings.defaultDays) || 25), {type:"date"})}
      ${fld("3D model kerakmi", "model3d", p.zamer?.model3d ? "ha" : "yoq", {sel:[["ha","Ha"],["yoq","Yo'q"]]})}${fld("Loyiha menejeri", "manager", p.managerId || "", {sel:userOpts(["menejer","admin"])})}
      ${fld("Texnolog", "tech", p.design?.by || "", {sel:userOpts(["texnolog","menejer","admin"])})}${fld("Izoh", "note", "", {})}</div>`,
    submit: async v => { if (!(num(v.price) > 0)) throw new Error("Shartnoma narxini kiriting"); if (!(num(v.pre) > 0)) throw new Error("Olingan zaklat summasini kiriting");
      p.sale = {date:today(), price:num(v.price), deadline:v.deadline, model3d:v.model3d === "ha", note:v.note, by:ST.me.id};
      p.status = "faol"; p.stage = "texnolog"; p.managerId = v.manager || p.managerId || null; p.design = {...(p.design || {}), by:v.tech || p.design?.by || ""};
      p.decision = {...(p.decision || {}), type:"sotildi", date:today()}; if (!p.zamer?.exactPrice) p.zamer = {...(p.zamer || {}), exactPrice:num(v.price)};
      log(p, `Zaklat olindi: ${money(v.pre)}. Loyiha jarayonga tushdi: ${money(v.price)}, muddat ${fdate(v.deadline)}`);
      await saveP(p); await addPay(p, v.pre, "zaklat", v.method, "Oldindan to'lov (zaklat)"); toast("Loyiha jarayonga tushdi — texnologga"); schedule(); }}); },
  zamerDone: e => { const p = getP(e.dataset.id); const z = p.zamer || {}; openModal({title:"O'lchov natijasi va aniq narx", wide:true, body:`<div class="form">
      ${fld("O'lchangan sana", "date", z.doneDate || today(), {type:"date"})}${fld("Kim o'lchadi", "by", z.by || z.assignedTo || ST.me.id, {sel:userOpts(null)})}
      ${fld("O'lchamlar", "dims", z.dims || "", {area:true, full:true, rows:3, ph:"Devor: 3200 mm, balandlik 2700, rozetka 1100 dan…"})}
      ${fld("Hisob-kitob izohi", "calc", z.calc || "", {area:true, full:true, rows:2, ph:"Material, furnitura, fasad turi"})}
      ${fld("Aniq narx (mijozga aytilgan)", "price", z.exactPrice || "", {num:true, req:true, hint:p.lead?.approxPrice ? "Taxminiy narx: " + money(p.lead.approxPrice) : ""})}
      ${fld("3D model kerakmi", "model3d", z.model3d ? "ha" : "yoq", {sel:[["ha","Ha, 3D model tayyorlanadi"],["yoq","Yo'q, kerak emas"]]})}</div>`,
    submit: async v => { if (!(num(v.price) > 0)) throw new Error("Aniq narxni kiriting"); p.zamer = {...z, doneDate:v.date, by:v.by, dims:v.dims, calc:v.calc, exactPrice:num(v.price), model3d:v.model3d === "ha"}; if (isLead(p)) p.stage = "kelishuv"; log(p, `O'lchandi, aniq narx: ${money(v.price)} — zaklat kutilmoqda`); await saveP(p, "Saqlandi: zaklat kutilmoqda"); }}); },

  /* Bosqichdan bosqichga */
  stageNext: e => { const p = getP(e.dataset.id); const k = p.stage; const nx = stageAfter(p, k); if (!nx) return;
    let miss = [];
    if (k === "texnolog"){ const d = p.design || {}; miss = [p.sale?.model3d && !d.checks?.model3d ? "3D model" : "", !d.checks?.parts ? "detallar ro'yxati" : "", !d.checks?.kirov ? "kirov" : "", !d.checks?.furn ? "furnitura hisobi" : "", !(d.mats || []).length ? "material hisobi" : ""].filter(Boolean); }
    if (k === "material"){ const n = (p.design?.mats || []).filter(m => m.status !== "olindi").length; if (n) miss = [`${n} xil material olinmagan`]; }
    if (k === "furnitura"){ const n = (p.design?.furn || []).filter(m => m.status !== "olindi").length; if (n) miss = [`${n} xil furnitura olinmagan`]; }
    if (k === "yigish" && !(p.asm?.workers || []).length) miss = ["yig'uvchi biriktirilmagan"];
    const go = async () => { p.stage = nx; if (nx === "yigish") p.asm = {...(p.asm || {}), start:p.asm?.start || today()}; if (nx === "hisobot") p.hand = {...(p.hand || {}), date:p.hand?.date || today()};
      log(p, `${SK[k].n} tugadi → ${SK[nx].n}`); await saveP(p, SK[nx].n + " bosqichiga o'tdi"); if (nx === "ornatish" && !p.install?.date) ACT.installEdit({dataset:{id:p.id}}); };
    if (miss.length) confirmBox(SK[k].n + " tugamagan", `Bajarilmagan: <b>${esc(miss.join(", "))}</b>. Baribir «${esc(SK[nx].n)}» bosqichiga o'tkazilsinmi?`, "Ha, o'tkazish", go, false); else go().catch(x => toast(x.message)); },
  stageBack: e => { const p = getP(e.dataset.id); const pv = stageBefore(p, p.stage); if (!pv) return;
    confirmBox("Oldingi bosqichga qaytarish", `Loyiha «${esc(SK[pv].n)}» bosqichiga qaytariladi. Yozilgan xarajatlar o'chmaydi.`, "Qaytarish", async () => { const k = p.stage; p.stage = pv; log(p, `${SK[k].n} → ${SK[pv].n} (qaytarildi)`); await saveP(p, "Qaytarildi"); }, false); },
  roverSkip: async e => { const p = getP(e.dataset.id); p.prod = {...(p.prod || {}), rover:false, machines:""}; const nx = stageAfter(p, "rover"); p.stage = nx; log(p, "Rover kerak emas → " + SK[nx].n); try { await saveP(p, SK[nx].n + " bosqichiga o'tdi"); } catch (x) { toast(x.message); } },

  /* Raspil / kromka / rover tugadi: xarajat narx bazasidan o'zi hisoblanadi */
  svcDone: e => { const p = getP(e.dataset.id); const c = e.dataset.c; const pr = p.prod || {};
    const svcList = [["", "— tanlang —"], ...ST.services.filter(s => s.active !== false).map(s => [s.id, s.name + (s.own ? " (o'z sex)" : "")])];
    const svc = c === "kesish" ? pr.cutService : c === "kromka" ? pr.edgeService : pr.roverService;
    const qty = c === "kesish" ? (num(pr.sheets) || sum(p.design?.mats || [], m => m.qty)) : c === "kromka" ? num(pr.meters) : num(pr.roverQty);
    const QL = {kesish:"List soni", kromka:"Metraj (m)", rover:"Detal soni"}[c], UL = {kesish:"1 list kesish narxi", kromka:"1 metr narxi", rover:"1 detal narxi"}[c];
    const nx = stageAfter(p, c);
    openModal({title:`${SK[c].n} tugadi · ${pno(p)}`, wide:true, ok:`Saqlash va ${SK[nx].n}ga o'tkazish`, body:`<div class="form">
      ${fld("Usluga (sex)", "service", svc || "", {sel:svcList})}${c === "kesish" ? fld("Arra", "saw", pr.saw || "", {sel:[["", "—"], ...SAWS.map(s => [s, s])]}) : c === "kromka" ? fld("Kromka turi", "edgeType", pr.edgeType || "0.4 mm", {sel:EDGE_TYPES.map(x => [x, x])}) : "<div></div>"}
      ${c === "kromka" ? fld("Dvaynoy", "double", !!pr.double, {check:"Dvaynoy kromka"}) + "<div></div>" : ""}
      ${fld(QL, "qty", qty || "", {num:true})}${fld(UL + " (so'm)", "unit", "", {num:true, hint:"Bazadagi narx. O'zgargan bo'lsa «Narxni o'zgartirish»ni bosing"})}
      ${fld("Summa (so'm)", "amount", "", {num:true, hint:"O'z sexingizda tekin bo'lsa bo'sh qoldiring"})}${fld("Sana", "date", today(), {type:"date"})}${fld("Izoh", "note", "", {full:true})}</div>`,
      submit: async v => {
        const q = num(v.qty), u = num(v.unit); const amount = num(v.amount) || Math.round(q * u);
        const plan = c === "kesish" ? {cutService:v.service, saw:v.saw, sheets:q} : c === "kromka" ? {edgeService:v.service, edgeType:v.edgeType, double:!!v.double, meters:q} : {roverService:v.service, roverQty:q, rover:true};
        p.prod = {...pr, ...plan, checks:{...(pr.checks || {}), [c === "kesish" ? "kesildi" : c]:{by:ST.me.name, d:fdate(today())}}};
        let upd = false;
        if (amount > 0){
          const details = {}; if (c === "kesish"){ details.sheets = q; if (v.saw) details.saw = v.saw; } else if (c === "kromka"){ details.meters = q; details.edgeType = v.edgeType; if (v.double) details.double = true; } else details.qty = q; if (u) details.unit = u;
          await B.saveExpense({project_id:p.id, date:v.date, category:c, service_id:v.service || null, amount, details, note:v.note});
          const s = ST.services.find(x => x.id === v.service); const key = c === "kesish" ? "kesish" : c === "rover" ? "rover" : EDGE_KEY[v.edgeType];
          const base = c === "kromka" && v.double ? u - num(s?.prices?.dv) : u;
          if (s && key && base > 0 && Math.round(num(s.prices?.[key])) !== Math.round(base)){ try { await B.saveService({...s, prices:{...(s.prices || {}), [key]:Math.round(base)}}); upd = true; } catch (x) {} }
        }
        p.stage = nx; log(p, `${SK[c].n}: ${svcName(v.service)}${q ? `, ${q} ${c === "kesish" ? "list" : c === "kromka" ? "m" : "detal"}` : ""}${amount ? `, ${money(amount)}` : ""} → ${SK[nx].n}`);
        await saveP(p); await reload(); toast(`${SK[nx].n} bosqichiga o'tdi${amount ? " · xarajat " + money(amount) : ""}${upd ? " · narx bazada yangilandi" : ""}`);
      }});
    setTimeout(() => { const m = $("#modal"); if (!m) return; const q = $("#m-qty"), u = $("#m-unit"), a = $("#m-amount");
      let aT = false; const recalc = () => { if (!aT){ const t = num(q.value) * num(u.value); a.value = t ? Math.round(t) : ""; } };
      const fill = () => { u.dataset.t = ""; lockPrice(u, svcUnit(c, $("#m-service")?.value, $("#m-edgeType")?.value, $("#m-double")?.checked)); if (!u.readOnly && !u.value) u.value = ""; recalc(); };
      m.addEventListener("input", ev => { if (ev.target === a) aT = !!a.value; if (ev.target === q || ev.target === u) recalc(); });
      m.addEventListener("change", ev => { if (["m-service","m-edgeType","m-double"].includes(ev.target.id)){ u.classList.remove("locked"); u.readOnly = false; u.value = ""; m.querySelector(".unlock")?.remove(); fill(); } });
      fill(); }, 40); },
  unlockPrice: e => { const inp = e.parentElement.querySelector("input"); if (!inp) return; inp.readOnly = false; inp.dataset.t = "1"; inp.classList.remove("locked"); inp.focus(); try { inp.select(); } catch (x) {} e.remove(); },

  /* Uslugalar va miqdorlar rejasi */
  prodPlan: e => { const p = getP(e.dataset.id); const pr = p.prod || {}; const svc = [["", "— tanlang —"], ...ST.services.filter(s => s.active !== false).map(s => [s.id, s.name + (s.own ? " (o'z sex)" : "")])];
    const sheets = num(pr.sheets) || sum(p.design?.mats || [], m => m.qty) || "";
    openModal({title:"Stanoklar va uslugalar", wide:true, body:`<div class="form">
      <div class="full sub" style="margin:0">Raspil (kesish)</div>${fld("Usluga", "cutService", pr.cutService || "", {sel:svc})}${fld("Arra", "saw", pr.saw || "", {sel:[["", "—"], ...SAWS.map(s => [s, s])]})}${fld("List soni", "sheets", sheets, {num:true, hint:"material hisobidan o'zi olinadi"})}<div></div>
      <div class="full sub" style="margin:0">Kromka</div>${fld("Usluga", "edgeService", pr.edgeService || "", {sel:svc})}${fld("Kromka turi", "edgeType", pr.edgeType || "0.4 mm", {sel:EDGE_TYPES.map(x => [x, x])})}${fld("Metraj (m)", "meters", pr.meters || "", {num:true})}${fld("Dvaynoy", "double", !!pr.double, {check:"Dvaynoy (ikki qatlam) kromka"})}
      <div class="full sub" style="margin:0">Rover (CNC) va boshqa stanoklar</div>${fld("Rover kerakmi", "rover", !!pr.rover, {check:"Ha, rover bor"})}${fld("Usluga", "roverService", pr.roverService || "", {sel:svc})}${fld("Detal soni", "roverQty", pr.roverQty || "", {num:true})}${fld("Boshqa stanoklar", "machines", pr.machines || "", {ph:"masalan: prisadka, frezer"})}
      ${fld("Izoh", "note", pr.note || "", {area:true, full:true, rows:2})}</div>`,
    submit: async v => { p.prod = {...pr, cutService:v.cutService, saw:v.saw, sheets:num(v.sheets), edgeService:v.edgeService, edgeType:v.edgeType, meters:num(v.meters), double:v.double, rover:v.rover, roverService:v.roverService, roverQty:num(v.roverQty), machines:v.machines.trim(), note:v.note};
      log(p, `Uslugalar: kesish ${svcName(v.cutService)}${v.saw ? " (" + v.saw + ")" : ""}, kromka ${svcName(v.edgeService)} ${v.edgeType}${v.double ? " dvaynoy" : ""}${v.rover ? ", rover " + svcName(v.roverService) : ""}${v.machines ? ", " + v.machines : ""}`); await saveP(p, "Saqlandi"); }}); },

  /* Materiallar ro'yxati va xaridi */
  matAdd: e => { const p = getP(e.dataset.id); const mats = (ST.catalog || []).filter(x => x.kind === "material");
    openModal({title:"Material qo'shish", body:`<div class="form">${fld("Material nomi", "name", "", {req:true, full:true, ph:"masalan: LDSP Kronospan 16 mm oq"})}${fld("List soni", "qty", "", {num:true, req:true})}<div class="fld"><label for="m-price">1 list narxi (so'm)</label><input class="inp r" id="m-price" name="price" inputmode="decimal"><small>Bazada bo'lsa o'zi qo'yiladi</small></div></div><datalist id="dl-mat">${mats.map(x => `<option value="${esc(x.name)}">${esc(mshort(x.price))}</option>`).join("")}</datalist>`,
      submit: async v => { if (!v.name.trim()) throw new Error("Material nomini kiriting"); if (!(num(v.qty) > 0)) throw new Error("List sonini kiriting");
        p.design = {...(p.design || {})}; p.design.mats = [...(p.design.mats || []), {name:v.name.trim(), qty:num(v.qty), price:num(v.price), status:"kerak"}];
        const upd = num(v.price) ? await rememberPrice("material", v.name, v.price, {unit:"list"}) : false;
        log(p, `Material hisobiga: ${v.name.trim()} × ${num(v.qty)} list`); await saveP(p, "Qo'shildi" + (upd ? " · narx bazaga yozildi" : "")); if (upd) await reload(); }});
    setTimeout(() => { const n = $("#m-name"), pr = $("#m-price"); if (!n || !pr) return; n.setAttribute("list", "dl-mat"); const fill = () => lockPrice(pr, num(catFind("material", n.value)?.price)); n.addEventListener("input", fill); n.addEventListener("change", fill); }, 40); },
  matDel: async e => { const p = getP(e.dataset.id); p.design.mats.splice(+e.dataset.i, 1); try { await saveP(p); } catch (x) { toast(x.message); } },
  matCopy: e => { const p = ST.projects.find(x => x.id === e.dataset.id); const pend = matRows(p).filter(f => f.status !== "olindi");
    const t = [`Material: ${pno(p)} ${projectTitle(p)}`, ...pend.map((f, k) => `${k + 1}. ${f.name} — ${num(f.qty)} list${num(f.price) ? ` (${mshort(f.price)})` : ""}`), `Jami taxminan: ${money(sum(pend, f => num(f.qty) * num(f.price)))}`].join("\n");
    navigator.clipboard?.writeText(t).then(() => toast("Ro'yxat nusxalandi"), () => toast("Nusxa olib bo'lmadi")); },
  matBuy: e => { const p = getP(e.dataset.id); const pend = matRows(p).filter(f => f.status !== "olindi"); UI.buyPhotos = [];
    openModal({title:`Material keldi · ${pno(p)}`, wide:true, ok:"Tasdiqlash va xarajatga yozish", body:`<p class="small muted" style="margin-top:0">Narx yoki soni boshqacha bo'lsa shu yerda o'zgartiring — yangi narx bazaga yoziladi. Kelmaganini belgidan chiqaring.</p>
      <div class="buy">${pend.map(f => `<div class="buy-row" data-i="${f.i}"><label class="cbx" style="padding:0"><input type="checkbox" data-b="on" checked> <span><b>${esc(f.name)}</b></span></label>
        <div class="buy-in"><div class="fld"><label>List</label><input class="inp r" data-b="qty" inputmode="decimal" value="${esc(num(f.qty))}"></div><div class="fld"><label>1 list narxi</label><input class="inp r" data-b="price" inputmode="decimal" value="${esc(Math.round(num(f.price)) || "")}"></div></div></div>`).join("")}</div>
      <div class="buy-tot" id="buy-tot"></div>
      <div class="form" style="margin-top:10px"><div class="fld full"><label>Chek / nakladnoy rasmi</label><div id="buy-photos"></div>${photoBtn("buy", p.id, "", "Chekni rasmga olish yoki tanlash")}</div>${fld("Qayerdan olindi", "supplier", "", {})}${fld("Sana", "date", today(), {type:"date"})}</div>`,
      submit: async v => {
        const rows = [...document.querySelectorAll(".buy-row")].map(r => ({i:+r.dataset.i, on:r.querySelector('[data-b="on"]').checked, qty:num(r.querySelector('[data-b="qty"]').value), price:num(r.querySelector('[data-b="price"]').value)})).filter(r => r.on);
        if (!rows.length) throw new Error("Kelgan materialni belgilang");
        if (rows.some(r => !(r.qty > 0) || !(r.price > 0))) throw new Error("Har bir qatorga list soni va narxini kiriting");
        const items = rows.map(r => { const f = p.design.mats[r.i]; return {name:f.name, qty:r.qty, unit:r.price, plan:num(f.price)}; });
        const amount = Math.round(sum(items, x => x.qty * x.unit));
        await B.saveExpense({project_id:p.id, date:v.date, category:"material", service_id:null, amount, details:{items, photos:UI.buyPhotos || [], supplier:v.supplier, sheets:sum(items, x => x.qty), name:items.map(x => x.name).join(", ").slice(0, 120)}, note:""});
        rows.forEach(r => Object.assign(p.design.mats[r.i], {status:"olindi", factQty:r.qty, factPrice:r.price, boughtAt:today(), by:ST.me.name}));
        for (const x of items) await rememberPrice("material", x.name, x.unit, {unit:"list"});
        if (p.design.mats.every(f => f.status === "olindi")) p.prod = {...(p.prod || {}), checks:{...(p.prod?.checks || {}), material:{by:ST.me.name, d:fdate(today())}}};
        log(p, `Material keldi: ${items.length} xil, ${money(amount)}${(UI.buyPhotos || []).length ? ", chek biriktirildi" : ""}`);
        await saveP(p); await reload(); UI.buyPhotos = []; toast("Material xarajatga yozildi: " + money(amount));
      }});
    setTimeout(() => { const box = $("#modal"); const tot = () => { const t = sum([...document.querySelectorAll(".buy-row")].filter(r => r.querySelector('[data-b="on"]').checked), r => num(r.querySelector('[data-b="qty"]').value) * num(r.querySelector('[data-b="price"]').value)); const el = $("#buy-tot"); if (el) el.innerHTML = `Jami: <b>${money(t)}</b>`; }; box?.addEventListener("input", tot); box?.addEventListener("change", tot); tot(); }, 40); },

  /* Furnitura qatori: bazadagi narx qulflangan */
  furnAdd: e => { const p = getP(e.dataset.id); const furns = (ST.catalog || []).filter(x => x.kind === "furnitura");
    openModal({title:"Furnitura qo'shish", body:`<div class="form">${fld("Turi", "type", "Petlya", {sel:FURN_TYPES.map(x => [x, x])})}${fld("Nomi / modeli", "name", "", {ph:"masalan: Blum Clip Top 110°"})}${fld("Soni", "qty", "1", {num:true})}<div class="fld"><label for="m-price">Dona narxi (so'm)</label><input class="inp r" id="m-price" name="price" inputmode="decimal"><small>Bazada bo'lsa o'zi qo'yiladi</small></div></div><datalist id="dl-furn">${furns.map(x => `<option value="${esc(x.name)}">${esc(mshort(x.price))}</option>`).join("")}</datalist>`,
      submit: async v => { if (!v.name.trim() && !v.type) throw new Error("Nomini kiriting"); const name = v.name.trim() || v.type;
        p.design = {...(p.design || {})}; p.design.furn = [...(p.design.furn || []), {type:v.type, name, qty:num(v.qty) || 1, price:num(v.price), status:"kerak"}];
        const upd = num(v.price) ? await rememberPrice("furnitura", name, v.price, {unit:"dona", type:v.type}) : false;
        log(p, `Furnitura ro'yxatiga: ${name} × ${num(v.qty) || 1}`); await saveP(p, "Qo'shildi" + (upd ? " · narx bazaga yozildi" : "")); if (upd) await reload(); }});
    setTimeout(() => { const n = $("#m-name"), pr = $("#m-price"); if (!n || !pr) return; n.setAttribute("list", "dl-furn"); const fill = () => { const c = catFind("furnitura", n.value); lockPrice(pr, num(c?.price)); if (c?.type){ const t = $("#m-type"); if (t) t.value = c.type; } }; n.addEventListener("input", fill); n.addEventListener("change", fill); }, 40); },

  /* Hisobot */
  reportSubmit: e => { const p = getP(e.dataset.id); const R = projectReport(p); const open = (p.hand?.unfinished || []).filter(u => !u.done).length;
    const warn = [R.debt > 0 ? `mijoz qarzi ${money(R.debt)}` : "", open ? `${open} ta chala ish` : "", R.staffLeft > 0 ? `xodimlarga ${money(R.staffLeft)} to'lanmagan` : ""].filter(Boolean);
    openModal({title:"Hisobotni topshirish", ok:"Topshirish", body:`${warn.length ? `<p><b style="color:var(--bad)">Diqqat: ${esc(warn.join("; "))}.</b></p>` : ""}<div class="smeta">${[["Daromad", money(R.rev)], ["Xarajat (xodimlar bilan)", money(R.cost)], ["Yalpi foyda", money(R.gross)]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("")}</div><div class="form" style="margin-top:10px">${fld("Izoh", "note", "", {area:true, full:true, rows:2, ph:"masalan: hammasi to'landi, cheklar biriktirildi"})}</div>`,
      submit: async v => { p.report = {at:today(), by:ST.me.id, note:v.note}; log(p, `Hisobot topshirildi: daromad ${money(R.rev)}, xarajat ${money(R.cost)}, foyda ${money(R.gross)}`); await saveP(p, "Hisobot topshirildi — endi loyihani yopish mumkin"); }}); },
  reportUndo: async e => { const p = getP(e.dataset.id); delete p.report; log(p, "Hisobot qaytarildi"); try { await saveP(p, "Hisobot qaytarildi"); } catch (x) { toast(x.message); } }
});
const _close = ACT.close;
ACT.close = e => { const p = ST.projects.find(x => x.id === e.dataset.id); if (!p?.report?.at && p?.status === "faol") return toast("Avval hisobotni topshiring"); return _close(e); };
ACT.reopen = e => { const p = getP(e.dataset.id); p.status = "faol"; p.stage = "hisobot"; delete p.report; log(p, "Loyiha qayta ochildi"); saveP(p, "Qayta ochildi").catch(x => toast(x.message)); };
