"use strict";

/* База API-путей. Путь относительный: браузер достраивает его от адреса
   текущей страницы, поэтому префикс хостинга (например /wishenco/)
   сохраняется сам. Меняется в одном месте. */
const API_BASE = "api/v1";
const app = document.getElementById("app");
const modalRoot = document.getElementById("modalRoot");
const qs = (sel, root) => (root || document).querySelector(sel);

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g,
  c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));

/* ---------- сессия партии ----------
   Свой идентификатор на вкладку: две вкладки/два браузера = две
   независимые игры. Переживает перезагрузку страницы (рестарт),
   умирает вместе со вкладкой. */
/* Сетевой режим: в ссылке есть ?g=КОД — играем компанией в один сад */
const NET_ACTIVE = /(^|[?&])g=/.test(location.search);

let SESSION = (() => {
  let s = null;
  const mg = location.search.match(/[?&]g=([A-Za-z0-9_-]{4,64})/);
  if(mg){
    s = mg[1];
    try { sessionStorage.setItem("wishencoSession", s); } catch(e){}
    return s;
  }
  try { s = sessionStorage.getItem("wishencoSession"); } catch(e){}
  if(!s || !/^[A-Za-z0-9_-]{8,64}$/.test(s)){
    s = (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "")
                            : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
    if(s.length < 8) s = (s + "00000000").slice(0, 8);
    try { sessionStorage.setItem("wishencoSession", s); } catch(e){}
  }
  return s;
})();

let NET_TOKEN = (() => {
  try { return sessionStorage.getItem("wishencoToken:" + SESSION) || null; } catch(e){ return null; }
})();
const netSaveToken = t => {
  NET_TOKEN = t || null;
  try { t ? sessionStorage.setItem("wishencoToken:" + SESSION, NET_TOKEN)
          : sessionStorage.removeItem("wishencoToken:" + SESSION); } catch(e){}
};
const sessionHeaders = () => ({ "X-Game-Session": SESSION, ...(NET_TOKEN ? { "X-Player-Token": NET_TOKEN } : {}) });

const API = {
  async get(url){
    try{
      const r = await fetch(url, { headers: sessionHeaders() });
      let d = null; try{ d = await r.json(); }catch(e){}
      return { ok:r.ok, status:r.status, data:d };
    }catch(e){
      toast("Ошибка сети");
      return { ok:false, status:0, data:null };
    }
  },
  async post(url, body){
    try{
      const r = await fetch(url, {
        method:"POST",
        headers:{ "Content-Type":"application/json", ...sessionHeaders() },
        body: JSON.stringify(body)
      });
      let d = null; try{ d = await r.json(); }catch(e){}
      return { ok:r.ok, status:r.status, data:d };
    }catch(e){
      toast("Ошибка сети");
      return { ok:false, status:0, data:null };
    }
  },
  async del(url){
    try{
      const r = await fetch(url, { method:"DELETE", headers: sessionHeaders() });
      let d = null; try{ d = await r.json(); }catch(e){}
      return { ok:r.ok, status:r.status, data:d };
    }catch(e){
      toast("Ошибка сети");
      return { ok:false, status:0, data:null };
    }
  }
};

let toastLast = "", toastLastAt = 0;
function toast(msg){
  const now = Date.now();
  if(msg && msg === toastLast && now - toastLastAt < 1200) return;
  toastLast = msg; toastLastAt = now;
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

/* ---------- палитра 52 ярких цвета по id ---------- */
function hsl2rgb(h, s, l){
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map(v => Math.round(v * 255));
}
function luminance(rgb){
  const [r, g, b] = rgb.map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function pillStyle(id){
  const i = ((id - 1) % 52 + 52) % 52;
  const h = Math.round(i * 137.508) % 360;
  const s = i % 2 ? 88 : 74;
  const l = i % 2 ? 58 : 50;
  const txt = luminance(hsl2rgb(h, s, l)) > 0.5 ? "#33254f" : "#ffffff";
  const top = `hsl(${h},${s}%,${Math.min(l + 16, 93)}%)`;
  const bottom = `hsl(${h},${s}%,${Math.max(l - 14, 20)}%)`;
  const edge = `hsl(${h},${s}%,${Math.max(l - 24, 15)}%)`;
  return `background:linear-gradient(180deg,${top},${bottom});color:${txt};--pill-edge:${edge};`;
}

function turnHeader(user){
  return `<h2 class="center turn">Ходит: <span class="turn-pill" style="${pillStyle(user.id)}">${esc(user.name)}</span></h2>`;
}

function confetti(n){
  n = n || 90;
  const colors = ["#ff5b8d","#ffd23f","#4cd15a","#40c4ff","#b06bff","#ff8a3d","#ff4d4d","#2ee6a8"];
  for(let i = 0; i < n; i++){
    const d = document.createElement("div");
    d.className = "confetti";
    d.style.left = Math.random() * 100 + "vw";
    d.style.background = colors[i % colors.length];
    d.style.width = (6 + Math.random() * 9) + "px";
    d.style.height = (10 + Math.random() * 12) + "px";
    d.style.borderRadius = Math.random() < 0.4 ? "50%" : "3px";
    d.style.animationDuration = (1.6 + Math.random() * 1.7) + "s";
    d.style.animationDelay = (Math.random() * 0.5) + "s";
    d.style.opacity = "0.95";
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 4200);
  }
}

/* ---------- слайд: форма игроков ---------- */
function showSetup(){
  let n = 2;
  app.innerHTML = `
    <section class="slide">
      <h2 class="center">Кто играет?</h2>
      <p class="muted center">Занесите имена игроков — минимум двое</p>
      <form id="setupForm" class="setup">
        <div id="fields">
          <label>Игрок 1<input placeholder="Имя игрока 1" autocomplete="off"></label>
          <label>Игрок 2<input placeholder="Имя игрока 2" autocomplete="off"></label>
        </div>
        <button type="button" id="addPlayer" class="add-btn" title="Добавить игрока">+<span>Добавить игрока</span></button>
        <div class="btn-row" style="justify-content:flex-start">
          <button class="btn primary big" type="submit">Играть</button>
          <button class="btn big" type="button" id="createGardenBtn">🌸 Создать сад</button>
        </div>
      </form>
    </section>`;

  qs("#addPlayer").onclick = () => {
    n++;
    const label = document.createElement("label");
    label.innerHTML = `Игрок ${n}<input placeholder="Имя игрока ${n}" autocomplete="off">`;
    qs("#fields").appendChild(label);
    qs("#fields").lastElementChild.querySelector("input").focus();
  };

  qs("#createGardenBtn").onclick = netCreateFlow;

  qs("#setupForm").onsubmit = async e => {
    e.preventDefault();
    const names = Array.from(qs("#fields").querySelectorAll("input"))
      .map(i => i.value.trim()).filter(Boolean);
    if(names.length < 2){ toast("Нужно минимум два игрока"); return; }
    const res = await API.post(API_BASE + "/users/create", names);
    if(res.ok && res.data && Array.isArray(res.data.users)){
      showPlayers(res.data.users);
    } else {
      toast("Не удалось создать игроков");
    }
  };
}

/* ---------- слайд: игроки и вишенки ---------- */
let users = [];
let cherries = new Set();

function showPlayers(list, premark){
  users = list;
  cherries = new Set((premark || []).filter(u => u.isCherry).map(u => u.id));
  app.innerHTML = `
    <section class="slide">
      <h2 class="center">Выберите вишенок 🍒</h2>
      <p class="muted center">Щёлкните по пилюле, чтобы отметить вишенку — она исполнит желание</p>
      <div class="pill-grid" id="pillGrid"></div>
      <div id="savedHost"></div>
      <div class="btn-row">
        <button class="btn primary big" id="makeBtn" disabled>Загадать</button>
        <button class="btn big" id="randomBtn">Случайно</button>
      </div>
    </section>`;

  function renderGrid(){
    qs("#pillGrid").innerHTML = users.map(u => `
      <button class="pill" style="${pillStyle(u.id)}" data-id="${u.id}">
        ${cherries.has(u.id) ? '<span class="cherry-ic">🍒</span>' : ""}
        <span>${esc(u.name)}</span>
      </button>`).join("");
    qs("#makeBtn").disabled = cherries.size === 0;
  }
  renderGrid();

  qs("#pillGrid").onclick = e => {
    const pill = e.target.closest(".pill");
    if(!pill) return;
    const id = Number(pill.dataset.id);
    if(cherries.has(id)) cherries.delete(id); else cherries.add(id);
    renderGrid();
  };

  qs("#randomBtn").onclick = openRandomModal;

  // Сохранённые пилюли прошлых игр — видны сразу, до первого хода
  const renderSavedHost = async () => {
    await loadSaved();
    const host = qs("#savedHost");
    if(host){
      host.innerHTML = savedBlockHTML(savedPills);
      bindSavedBlock(host, savedPills, renderSavedHost);
    }
  };
  renderSavedHost();

  // FIX: бэкенд возвращает { users: [...] }, а не { user: {...} }.
  // Ход получает первый игрок-не-вишенка — та же логика, что в setCherries().
  qs("#makeBtn").onclick = async () => {
    const res = await API.post(API_BASE + "/cherry/set", {"cherries": Array.from(cherries)});
    if(NET_ACTIVE){ netApplyResponse(res, "Не удалось назначить вишенок"); return; }
    if(res.ok && res.data && Array.isArray(res.data.users) && res.data.users.length){
      const turnUser = res.data.users.find(u => !u.isCherry) || res.data.users[0];
      showExecutor(turnUser);
    } else {
      toast("Не удалось назначить вишенок");
    }
  };

  function openRandomModal(){
    modalRoot.innerHTML = `
      <div class="overlay" id="ovl">
        <div class="modal">
          <h3 style="margin:0">Сколько вишенок отметить?</h3>
          <input id="cnt" type="number" min="1" max="${users.length}" value="1">
          <div class="btn-row" style="margin-top:2px">
            <button class="btn primary" id="okRnd">Отметить</button>
            <button class="btn" id="cancelRnd">Отмена</button>
          </div>
        </div>
      </div>`;
    const close = () => { modalRoot.innerHTML = ""; };
    qs("#cancelRnd").onclick = close;
    qs("#ovl").onclick = e => { if(e.target.id === "ovl") close(); };
    qs("#okRnd").onclick = () => {
      let n = parseInt(qs("#cnt").value, 10);
      if(isNaN(n) || n < 1) n = 1;
      n = Math.min(n, users.length);
      const shuffled = users.slice().sort(() => Math.random() - 0.5);
      cherries = new Set(shuffled.slice(0, n).map(u => u.id));
      close();
      renderGrid();
      confetti(50);
    };
  }
}

/* ---------- слайд: исполнитель желания ---------- */
let execByCherry = null; // способ исполнения текущей партии: true — вишенка делает сама, false — над вишенкой
function showExecutor(user){
  let byCherry = null;
  app.innerHTML = `
    <section class="slide">
      ${turnHeader(user)}
      <h3 class="center">Как исполнится желание?</h3>
      <div class="choice-row">
        <button type="button" class="choice" data-v="1">
          <span class="ci">🍒</span>Вишенкой<small>желание делает вишенка</small>
        </button>
        <button type="button" class="choice" data-v="0">
          <span class="ci">🎯</span>На вишенке<small>исполнение направлено на вишенку — например, «дёргать вишенку за ухо 5 раз»</small>
        </button>
      </div>
      <div class="btn-row">
        <button class="btn primary big" id="selectBtn" disabled>Выбрать</button>
      </div>
    </section>`;

  app.querySelectorAll(".choice").forEach(btn => {
    btn.onclick = () => {
      byCherry = btn.dataset.v === "1";
      app.querySelectorAll(".choice").forEach(b => b.classList.toggle("picked", b === btn));
      qs("#selectBtn").disabled = false;
    };
  });

  qs("#selectBtn").onclick = async () => {
    const res = await API.post(API_BASE + "/cherry/select", { byCherry });
    if(NET_ACTIVE){ netApplyResponse(res, "Не удалось выбрать способ исполнения"); return; }
    if(res.ok && res.data && res.data.user){
      execByCherry = !!byCherry;
      showChoiceSlide(res.data.user, "Загадай желание!", null, res.data.wishes || [], "Загадать");
    } else {
      toast("Не удалось выбрать способ исполнения");
    }
  };
}

/* ---------- слайд выбора: желания / варианты ---------- */
function showChoiceSlide(user, heading, parentId, wishes, btnLabel){
  const items = (wishes || []).map(w => ({ id:w.id, title:w.title }));
  let selected = null;

  app.innerHTML = `
    <section class="slide">
      ${turnHeader(user)}
      <h3 class="center">${esc(heading)}</h3>
      <div class="cols">
        <div class="col-list" id="list"></div>
        <form id="addForm" class="side-form">
          <label>${parentId == null
            ? (execByCherry ? "Свой вариант — что вишенка делает (танцует, ищет…)"
                            : "Свой вариант — что делают над вишенкой (дёргать, гладить…)")
            : "Свой вариант"}<input id="wishInput" autocomplete="off"></label>
          <div class="error" id="wishErr"></div>
          <button class="btn green" type="submit">Добавить</button>
        </form>
      </div>
      <div class="big-center" id="bigCenter"></div>
      <div class="btn-row">
        <button class="btn primary big" id="makeBtn" disabled>${esc(btnLabel)}</button>
      </div>
    </section>`;

  const listEl = qs("#list");
  const centerEl = qs("#bigCenter");
  const makeBtn = qs("#makeBtn");

  function renderList(){
    listEl.innerHTML = items.map(w => `
      <button type="button" class="row ${selected === w.id ? "selected" : ""}" data-id="${w.id}">${esc(w.title)}</button>
    `).join("");
    if(!items.length) listEl.innerHTML = `<p class="muted">Пока пусто — добавьте свой вариант справа</p>`;
  }
  renderList();

  function pick(id){
    if(selected === id){
      selected = null;
      centerEl.innerHTML = "";
      makeBtn.disabled = true;
      renderList();
      return;
    }
    selected = id;
    renderList();
    const item = items.find(w => w.id === id);
    centerEl.innerHTML = `<div class="wish-big">${esc(item.title)}</div>`;
    makeBtn.disabled = false;
    confetti();
  }

  listEl.onclick = e => {
    const row = e.target.closest(".row");
    if(row) pick(Number(row.dataset.id));
  };

  qs("#addForm").onsubmit = async e => {
    e.preventDefault();
    const errEl = qs("#wishErr");
    errEl.textContent = "";
    const value = qs("#wishInput").value.trim();
    if(!value) return;
    const res = await API.post(API_BASE + "/wish/create", { parentId, title:value });
    if(NET_ACTIVE){
      if(!res.ok){ errEl.textContent = (res.data && res.data.message) || "Не удалось добавить вариант"; return; }
      if(!netApplyResponseData(res.data)) { netPollSoon(); }
      return;
    }
    if(!res.ok){
      errEl.textContent = (res.data && res.data.message) || "Не удалось добавить вариант";
      return;
    }
    const w = { id:res.data.id, title:res.data.title || value };
    items.push(w);
    renderList();
    pick(w.id);
    qs("#wishInput").value = "";
  };

  makeBtn.onclick = async () => {
    if(selected == null) return;
    const res = await API.post(API_BASE + "/wish/make", { id:selected });
    if(NET_ACTIVE){ netApplyResponse(res, "Не удалось загадать желание"); return; }
    if(res.ok && res.data){
      handleMakeResponse(res.data);
    } else {
      toast("Не удалось загадать желание");
    }
  };
}

function handleMakeResponse(data){
  if(NET_ACTIVE){ if(!netApplyResponseData(data)) netPollSoon(); return; }
  if(data.showConditions){
    showExecutionSlide(data.user, data.wish);
  } else {
    showChoiceSlide(data.user, data.wish.title, data.wish.id, data.wishes || [], "Далее");
  }
}

/* ---------- общие функции для слайдов условий ---------- */
function condRowsHTML(conditions, mode, selectedCondition, assignments){
  return conditions.map(c => {
    const isSel = (mode === "general" && selectedCondition === c.id) ||
                  Object.values(assignments).includes(c.id);
    return `<button type="button" class="row ${isSel ? "selected" : ""}" data-id="${c.id}">${esc(c.title)}</button>`;
  }).join("") || `<p class="muted">Условий пока нет — создайте своё справа</p>`;
}

function splitTableHTML(cherryList, mode, pickedCherry, assignments, condTitle){
  if(mode !== "split") return "";
  return `<div class="cond-table">
    ${cherryList.map(c => `
      <button type="button" class="cond-row ${pickedCherry === c.id ? "picked" : ""}" data-id="${c.id}">
        <span class="pill-mini" style="${pillStyle(c.id)}">${esc(c.name)}</span>
        <span class="cond-val">${assignments[c.id] != null ? esc(condTitle(assignments[c.id])) : "—"}</span>
      </button>`).join("")}
  </div>`;
}

function bindConditionInteractions(root, st){
  root.querySelector("#condList").onclick = e => {
    const row = e.target.closest(".row");
    if(!row) return;
    const id = Number(row.dataset.id);
    if(st.mode === "general"){
      st.selectedCondition = st.selectedCondition === id ? null : id;
    } else {
      if(st.pickedCherry == null){ toast("Сначала выберите вишенку в таблице"); return; }
      st.assignments[st.pickedCherry] = (st.assignments[st.pickedCherry] === id) ? null : id;
    }
    st.rerender();
  };
  const table = root.querySelector(".cond-table");
  if(table){
    table.onclick = e => {
      const row = e.target.closest(".cond-row");
      if(!row) return;
      st.pickedCherry = (st.pickedCherry === Number(row.dataset.id)) ? null : Number(row.dataset.id);
      st.rerender();
    };
  }
  root.querySelector("#modeBtn").onclick = () => {
    st.mode = st.mode === "general" ? "split" : "general";
    st.rerender();
  };
  // На /wish/complete уходит и флаг галочки «сохранить события»:
  // без него бэкенд не сохраняет пилюли на доску.
  const sendConditions = async payload => {
    const body = { conditions: payload };
    if(st.endpoint === API_BASE + "/wish/complete") body.saveEvents = saveEventsFlag;
    const res = await API.post(st.endpoint, body);
    if(NET_ACTIVE){
      if(!res.ok){ toast((res.data && res.data.message) || "Ошибка отправки"); return; }
      saveEventsFlag = false;
      if(!netApplyResponseData(res.data)) netPollSoon();
      return;
    }
    if(res.ok && res.data){
      if(st.endpoint === API_BASE + "/wish/complete") saveEventsFlag = false;
      st.onDone(res.data);
    } else toast("Ошибка отправки");
  };
  root.querySelector("#skipBtn").onclick = () => sendConditions([]);
  root.querySelector("#setBtn").onclick = () => {
    if(!st.allFilled()) return;
    const payload = st.mode === "general"
      ? (st.selectedCondition != null ? [{ userId:null, conditionId:st.selectedCondition }] : [])
      : st.cherryList.map(c => ({ userId:c.id, conditionId:st.assignments[c.id] }));
    sendConditions(payload);
  };
}

function bindForms(root, forms){
  root.querySelectorAll("form.stack").forEach(form => {
    const f = forms[Number(form.dataset.fi)];
    form.onsubmit = async e => {
      e.preventDefault();
      const errEl = form.querySelector(".error");
      errEl.textContent = "";
      const value = form.querySelector("input").value.trim();
      if(!value) return;
      await f.submit(value, errEl);
    };
  });
}

/* Галочка «сохранить события» на экране условия исполнения: живёт до
   отправки /wish/complete — там события уходят в кэш и остаются на доске. */
let saveEventsFlag = false;

/* ---------- доска сохранённых пилюль ----------
   Пилюли прошлых игр лежат в кэше (wishenco:saved) и приходят с бэкенда:
   их рисуют на слайде вишенок, на доске событий, на «Действиях» и в «Готово!». */
let savedPills = [];

async function loadSaved(){
  const res = await API.get(API_BASE + "/wish/saved");
  if(res.ok && res.data && Array.isArray(res.data.saved)) savedPills = res.data.saved;
  return savedPills;
}

// Совпадающие с пилюлями текущей партии не показываем второй раз.
const savedKeyOf = s => [
  s.user && s.user.id,
  s.condition && s.condition.id,
  s.action || "",
  (s.finish && s.finish.title) || ""
].join("|");

function freshSaved(current){
  if(!current || !current.length) return savedPills;
  const cur = new Set(current.map(savedKeyOf));
  return savedPills.filter(s => !cur.has(savedKeyOf(s)));
}

function savedBlockHTML(list){
  if(!list.length) return "";
  return `
    <h3 class="center">Сохранённые события 📌</h3>
    <div class="pill-grid">
      ${list.map((s, i) => `
        <button type="button" class="pill saved-pill" style="${pillStyle(s.user.id)}" data-si="${i}">
          <span class="pin">📌</span><span>${esc(s.condition.title)}</span>
          <span class="pill-del" data-sd="${i}" title="Удалить пилюлю">×</span>
        </button>`).join("")}
    </div>`;
}

async function deleteSaved(pill, rerender){
  const res = await API.del(API_BASE + "/wish/saved/" + pill.id);
  if(res.ok || res.status === 404){
    savedPills = savedPills.filter(s => s.id !== pill.id);
    toast("Пилюля удалена");
  } else {
    toast("Не удалось удалить пилюлю");
  }
  if(rerender) rerender();
}

function bindSavedBlock(root, list, rerender){
  root.querySelectorAll(".saved-pill").forEach(p => {
    p.onclick = e => {
      const del = e.target.closest(".pill-del");
      if(del){ e.stopPropagation(); deleteSaved(list[Number(del.dataset.sd)], rerender); return; }
      showSavedDetail(list[Number(p.dataset.si)], rerender);
    };
  });
}

function showSavedDetail(pill, rerender){
  modalRoot.innerHTML = `
    <div class="overlay" id="ovl">
      <div class="modal">
        <h3 class="center">Сохранённая пилюля 📌</h3>
        <div class="big-center"><div class="wish-big">${esc(pill.user.name)}: ${esc(pill.action)}</div></div>
        ${pill.finish ? `
          <div class="cond-final">
            <b>Условие выхода:</b>
            <div>${esc(pill.finish.title)}</div>
          </div>` : ""}
        <div class="btn-row">
          <button class="btn" id="delSaved">Удалить пилюлю</button>
          <button class="btn primary" id="closeSaved">Назад</button>
        </div>
      </div>
    </div>`;
  const close = () => { modalRoot.innerHTML = ""; };
  qs("#closeSaved").onclick = close;
  qs("#ovl").onclick = e => { if(e.target.id === "ovl") close(); };
  qs("#delSaved").onclick = async () => {
    close();
    await deleteSaved(pill, rerender);
  };
}

/* ---------- слайд условий исполнения ---------- */
async function showExecutionSlide(user, wish, pre){
  const res = (pre && pre.__net) ? { ok:true, data:pre } : await API.get(API_BASE + "/wish/conditions/list?wishId=" + wish.id);
  if(!res.ok || !res.data){ toast("Не удалось загрузить условия"); return; }
  const conditions = res.data.conditions || [];
  const cherryList = res.data.cherries || [];

  const st = { mode:"general", assignments:{}, selectedCondition:null, pickedCherry:null };
  const condTitle = id => {
    const c = conditions.find(x => x.id === id);
    return c ? c.title : "";
  };
  const allFilled = () => st.mode !== "split" || cherryList.every(c => st.assignments[c.id] != null);

  function render(){
    app.innerHTML = `
      <section class="slide">
        ${turnHeader(user)}
        <h3 class="center">Создать дополнительный вопрос или условия</h3>
        <div class="cols">
          <div class="col-list" id="condList">${condRowsHTML(conditions, st.mode, st.selectedCondition, st.assignments)}</div>
          <div class="side-form">
            <form class="stack" data-fi="0">
              <label>Дополнительный вопрос<input autocomplete="off"></label>
              <div class="error"></div>
              <button class="btn green" type="submit">Создать</button>
            </form>
            <form class="stack" data-fi="1">
              <label>Условие<input autocomplete="off"></label>
              <div class="error"></div>
              <button class="btn green" type="submit">Задать</button>
            </form>
          </div>
        </div>
        <div class="mid">
          <h3 class="center">Условие исполнения</h3>
          <p class="muted center">Пропустите ход если не требуется</p>
          <div class="center">
            <button class="btn" id="modeBtn">${st.mode === "general" ? "Разделить условия" : "Общее условие"}</button>
          </div>
          ${splitTableHTML(cherryList, st.mode, st.pickedCherry, st.assignments, condTitle)}
        </div>
        <div class="btn-row">
          <label class="save-check"><input type="checkbox" id="saveCheck" ${saveEventsFlag ? "checked" : ""}> Сохранить события на доске — останутся и в следующих играх</label>
          <button class="btn" id="skipBtn">Пропустить</button>
          <button class="btn primary big" id="setBtn" ${allFilled() ? "" : "disabled"}>Задать</button>
        </div>
      </section>`;

    bindConditionInteractions(app, {
      ...st,
      get mode(){ return st.mode; }, set mode(v){ st.mode = v; },
      get assignments(){ return st.assignments; },
      get selectedCondition(){ return st.selectedCondition; }, set selectedCondition(v){ st.selectedCondition = v; },
      get pickedCherry(){ return st.pickedCherry; }, set pickedCherry(v){ st.pickedCherry = v; },
      cherryList, endpoint:API_BASE + "/wish/condition/set",
      allFilled,
      rerender: render,
      onDone: data => showFinalSlide(data)
    });

    bindForms(app, [
      {
        submit: async (value, errEl) => {
          const r = await API.post(API_BASE + "/wish/add", { parentId:wish.id, title:value });
          if(NET_ACTIVE){
            if(!r.ok){ errEl.textContent = (r.data && r.data.message) || "Не удалось добавить вопрос"; return; }
            if(!netApplyResponseData(r.data)) netPollSoon();
            return;
          }
          if(!r.ok){
            errEl.textContent = (r.data && r.data.message) || "Не удалось добавить вопрос";
            return;
          }
          showChoiceSlide(r.data.user, r.data.wish.title, r.data.wish.id, r.data.wishes || [], "Далее");
        }
      },
      {
        submit: async (value, errEl) => {
          const r = await API.post(API_BASE + "/condition/create", { title:value, trigger:true });
          if(NET_ACTIVE){
            if(!r.ok){ errEl.textContent = (r.data && r.data.message) || "Не удалось добавить условие"; return; }
            if(r.data && r.data.id){ conditions.push(r.data); if(st.mode === "general") st.selectedCondition = r.data.id; render(); confetti(40); }
            netPollSoon();
            return;
          }
          if(!r.ok){
            errEl.textContent = (r.data && r.data.message) || "Не удалось добавить условие";
            return;
          }
          conditions.push(r.data);
          if(st.mode === "general") st.selectedCondition = r.data.id;
          else if(st.pickedCherry != null) st.assignments[st.pickedCherry] = r.data.id;
          render();
          confetti(40);
        }
      }
    ]);

    qs("#saveCheck").onchange = e => { saveEventsFlag = e.target.checked; };
  }

  render();
}

/* ---------- финальный слайд: условие завершения ---------- */
function showFinalSlide(data){
  const user = data.user;
  const triggerConditions = data.triggerConditions || [];
  const cherryList = data.cherries || [];
  const conditions = data.conditions || [];

  const st = { mode:"general", assignments:{}, selectedCondition:null, pickedCherry:null };
  const condTitle = id => {
    const c = conditions.find(x => x.id === id);
    return c ? c.title : "";
  };
  const allFilled = () => st.mode !== "split" || cherryList.every(c => st.assignments[c.id] != null);

  function render(){
    const tcBlock = triggerConditions.length ? `
      <div class="cond-final">
        <b>Желание исполнится если:</b>
        ${triggerConditions.map(t => `<div>Для ${esc(t.userName)} ${esc(t.title)}</div>`).join("")}
      </div>` : "";

    app.innerHTML = `
      <section class="slide">
        ${turnHeader(user)}
        ${tcBlock}
        <div class="cols">
          <div class="col-list" id="condList">${condRowsHTML(conditions, st.mode, st.selectedCondition, st.assignments)}</div>
          <div class="side-form">
            <form class="stack" data-fi="0">
              <label>Добавить условие завершения<input autocomplete="off"></label>
              <div class="error"></div>
              <button class="btn green" type="submit">Добавить</button>
            </form>
          </div>
        </div>
        <div class="mid">
          <h3 class="center">Условие завершения</h3>
          <p class="muted center">Пропустите ход если не требуется</p>
          <div class="center">
            <button class="btn" id="modeBtn">${st.mode === "general" ? "Разделить условия" : "Общее условие"}</button>
          </div>
          ${splitTableHTML(cherryList, st.mode, st.pickedCherry, st.assignments, condTitle)}
        </div>
        <div class="btn-row">
          <button class="btn" id="skipBtn">Пропустить</button>
          <button class="btn primary big" id="setBtn" ${allFilled() ? "" : "disabled"}>Готово</button>
        </div>
      </section>`;

    bindConditionInteractions(app, {
      get mode(){ return st.mode; }, set mode(v){ st.mode = v; },
      get assignments(){ return st.assignments; },
      get selectedCondition(){ return st.selectedCondition; }, set selectedCondition(v){ st.selectedCondition = v; },
      get pickedCherry(){ return st.pickedCherry; }, set pickedCherry(v){ st.pickedCherry = v; },
      cherryList, endpoint:API_BASE + "/wish/complete",
      allFilled,
      rerender: render,
      onDone: data => showResult(data)
    });

    bindForms(app, [
      {
        submit: async (value, errEl) => {
          const r = await API.post(API_BASE + "/condition/create", { title:value, trigger:false });
          if(NET_ACTIVE){
            if(!r.ok){ errEl.textContent = (r.data && r.data.message) || "Не удалось добавить условие"; return; }
            if(r.data && r.data.id){ conditions.push(r.data); if(st.mode === "general") st.selectedCondition = r.data.id; render(); confetti(40); }
            netPollSoon();
            return;
          }
          if(!r.ok){
            errEl.textContent = (r.data && r.data.message) || "Не удалось добавить условие";
            return;
          }
          conditions.push(r.data);
          if(st.mode === "general") st.selectedCondition = r.data.id;
          else if(st.pickedCherry != null) st.assignments[st.pickedCherry] = r.data.id;
          render();
          confetti(40);
        }
      }
    ]);
  }

  render();
}

/* ---------- слайд событий и действий ---------- */
function showResult(data){
  if(Array.isArray(data.saved)) savedPills = data.saved;
  const conds = data.conditions || [];
  const acts = data.actions || [];
  const fins = data.finishes || [];
  const generalFin = data.finishGeneral || null;
  if(conds.length) showEvents(conds, generalFin);
  else if(acts.length || fins.length || generalFin) showActions(acts, fins, generalFin);
  else showEnd();
}

function showEvents(conds, generalFin){
  let viewing = null; // null | { type:"cur"|"saved", i }
  function render(){
    const savedList = freshSaved(conds);
    if(viewing == null){
      app.innerHTML = `
        <section class="slide">
          <h2 class="center">События! 🎲</h2>
          <p class="muted center">Нажмите на пилюлю, чтобы увидеть действие</p>
          <div class="pill-grid">
            ${conds.map((c, i) => `
              <button type="button" class="pill" style="${pillStyle(c.user.id)}" data-i="${i}">${esc(c.condition.title)}</button>`).join("")}
          </div>
          ${savedBlockHTML(savedList)}
        </section>`;
      app.querySelectorAll(".pill:not(.saved-pill)").forEach(p => {
        p.onclick = () => { viewing = { type:"cur", i:Number(p.dataset.i) }; render(); };
      });
      bindSavedBlock(app, savedList, render);
    } else if(viewing.type === "cur"){
      const c = conds[viewing.i];
      const fin = c.finish || generalFin;
      app.innerHTML = `
        <section class="slide">
          <div class="big-center" style="min-height:180px">
            <div class="wish-big">${esc(c.user.name)}: ${esc(c.action)}</div>
          </div>
          ${fin ? `
          <div class="cond-final">
            <b>Условие выхода:</b>
            <div>${esc(fin.title)}</div>
          </div>` : ""}
          <div class="btn-row">
            <button class="btn primary big" id="backBtn">Готово</button>
          </div>
        </section>`;
      qs("#backBtn").onclick = () => { viewing = null; render(); };
    } else {
      const s = savedList[viewing.i];
      if(!s){ viewing = null; render(); return; }
      app.innerHTML = `
        <section class="slide">
          <div class="big-center" style="min-height:180px">
            <div class="wish-big">📌 ${esc(s.user.name)}: ${esc(s.action)}</div>
          </div>
          ${s.finish ? `
          <div class="cond-final">
            <b>Условие выхода:</b>
            <div>${esc(s.finish.title)}</div>
          </div>` : ""}
          <div class="btn-row">
            <button class="btn" id="delSavedBtn">Удалить пилюлю</button>
            <button class="btn primary big" id="backBtn">Готово</button>
          </div>
        </section>`;
      qs("#backBtn").onclick = () => { viewing = null; render(); };
      qs("#delSavedBtn").onclick = async () => {
        await deleteSaved(s, null);
        viewing = null; render();
      };
    }
  }
  render();
}

function showActions(acts, fins, generalFin){
  function render(){
    app.innerHTML = `
    <section class="slide">
      <h2 class="center">Действия! 🎉</h2>
      <ul class="actions">
        ${acts.map(a => `
          <li><span class="pill-mini" style="${pillStyle(a.user.id)}">${esc(a.user.name)}</span> ${esc(a.action)}</li>`).join("")}
      </ul>
      ${generalFin ? `
        <div class="cond-final">
          <b>Условие выхода:</b>
          <div>${esc(generalFin.title)}</div>
        </div>` : fins.length ? `
        <div class="cond-final">
          <b>Условие выхода:</b>
          ${fins.map(f => `
            <div><span class="pill-mini" style="${pillStyle(f.user.id)}">${esc(f.user.name)}</span> ${esc(f.condition.title)}</div>`).join("")}
        </div>` : ""}
      <p class="muted center">Игра началась — вишенки следят за условиями выхода, черенки 🌿 за исполнением</p>
      <div id="savedHost"></div>
    </section>`;
    const renderSavedHost = async () => {
      await loadSaved();
      const host = qs("#savedHost");
      if(host){
        host.innerHTML = savedBlockHTML(savedPills);
        bindSavedBlock(host, savedPills, render);
      }
    };
    renderSavedHost();
  }
  render();
}

function showEnd(){
  app.innerHTML = `
    <section class="slide">
      <h2 class="center">Готово! 🎉</h2>
      <p class="center muted">Желание загадано, условий нет — приятной игры!</p>
      <div id="savedHost"></div>
    </section>`;
  const renderSavedHost = async () => {
    await loadSaved();
    const host = qs("#savedHost");
    if(host){
      host.innerHTML = savedBlockHTML(savedPills);
      bindSavedBlock(host, savedPills, renderSavedHost);
    }
  };
  renderSavedHost();
}

/* ---------- модалка «Как играть» ---------- */
function openHelpModal(){
  modalRoot.innerHTML = `
    <div class="overlay" id="ovl">
      <div class="modal help-modal">
        <button class="help-close" id="helpClose" title="Закрыть" aria-label="Закрыть">×</button>
        <h2 class="center" style="margin:0">Как играть? 🍒</h2>
        <div class="help-scroll">
          <p><b>WishEnCo</b> — игра в желания. Все вместе придумывают смешное желание и выбирают <b>вишенок 🍒</b> — тех, кто будет его исполнять. Например: «вишенка пьёт воду, если в фильме поздороваются, — до 2 глотков». Побеждает не счёт очков, а настроение — очков тут просто нет.</p>

          <h3 class="help-h">Кто есть кто</h3>
          <div class="help-roles">
            <div>🍒 <b>Вишенка</b> — исполнитель. Желание не придумывает и не ходит: ждёт, пока черенки его соберут.</div>
            <div>🌿 <b>Черенки</b> — стебельки, на которых держатся вишенки 🍒. Это оставшиеся игроки: по очереди собирают желание, а потом следят, когда оно сработает.</div>
          </div>

          <h3 class="help-h">Ход за ходом</h3>
          <div class="help-step"><span class="help-num">1</span><div><b>Имена.</b> Занесите всех, минимум двое — каждому своё поле, «+» добавляет строку.</div></div>
          <div class="help-step"><span class="help-num">2</span><div><b>Вишенки.</b> Щёлкайте по пилюлям, чтобы отметить исполнителей — можно нескольких. <b>Хотя бы один игрок должен остаться не-вишенкой</b>, иначе некому ходить — игра не пропустит. Кнопка «Случайно» отметит за вас любое число.</div></div>
          <div class="help-step"><span class="help-num">3</span><div><b>Как исполнять</b> — выбирает первый не-вишенка:<br>🍒 <b>«Вишенкой»</b> — вишенка сама делает действие («вишенка пьёт воду»);<br>🎯 <b>«На вишенке»</b> — действие направлено на вишенку («вишенку дёргают за ухо 5 раз»).</div></div>
          <div class="help-step"><span class="help-num">4</span><div><b>Действие.</b> Выберите из списка или придумайте своё справа — кнопка «Добавить». <b>Список уже отфильтрован</b> под способ из шага 3:<br>🍒 «Вишенкой» — действие отвечает на вопрос «Что делает?»: «Танцует», «Гуляет», «Ищет»;<br>🎯 «На вишенке» — на вопрос «Что делать?»: «Дёргать», «Гладить», «Ущипнуть». Списки не смешиваются. Нажали «Загадать» — ход перешёл следующему игроку.</div></div>
          <div class="help-step"><span class="help-num">5</span><div><b>Дополнительные вопросы</b> (необязательно). Уточняют действие: «Что пьёт?», «Где гуляет?»». Ответ — конкретное слово: «воду», «в парке». Игроки по очереди создают вопрос и дают ответ, пока вопросы не кончатся.</div></div>
          <div class="help-step"><span class="help-num">6</span><div><b>Условие исполнения</b> — «желание сработает, если…». Например: «если в фильме поздороваются». Можно <b>пропустить</b>, если оно не нужно. Кнопка «Общее условие» — одно на всех вишенок, «Разделить условия» — каждой своя: сначала щёлкните вишенку в таблице, потом условие. Здесь же можно добавить ещё один дополнительный вопрос.</div></div>
          <div class="help-step"><span class="help-num">7</span><div><b>Условие завершения</b> — «когда остановиться»: «2 глотка», «5 минут», «одна песня». Тоже можно пропустить. Нажали «Готово» — желание собрано и начинает жить!</div></div>

          <h3 class="help-h">Что происходит дальше</h3>
          <p>Следим за условиями в реальной жизни. <b>Черенки</b> следят за условием исполнения: «в фильме поздоровались!» — бегом к вишенке сообщать. <b>Вишенка</b> сама следит за своим условием завершения: сделала 2 глотка — объявляет, что желание исполнено.</p>

          <h3 class="help-h">Пример партии</h3>
          <div class="help-ex">
            Игроки: Вова, Юля, Миша, Катя.<br>
            1. Вишенки — Вова и Миша.<br>
            2. Юля выбрала «Вишенкой» Мишу и Вову.<br>
            3. Катя придумала действие «Пьёт».<br>
            4. Юля добавила вопрос «Что пьёт?».<br>
            5. Катя ввела ответ «воду».<br>
            6. Юля задала условия исполнения: Вова пьёт воду, <b>если в фильме поздороваются</b>; Миша пьёт воду, <b>если в фильме попрощаются</b>.<br>
            7. Катя задала условие завершения «2 глотка» — общее для всех.<br>
            8. Катя заметила: в фильме попрощались! Сообщила Мише.<br>
            9. Миша выпил воды, сделал 2 глотка и объявил: желание исполнено 🎉
          </div>

          <h3 class="help-h">Спорные моменты</h3>
          <div class="help-faq">
            <details><summary>Может ли вишенка придумывать желание?</summary><p>Нет. Желание собирают черенки по очереди, вишенки только ждут и потом исполняют. Это честно: исполнять чужое веселье — уже работа 🙂</p></details>
            <details><summary>Все стали вишенками — что делать?</summary><p>Игра не даст так сделать: хотя бы один игрок должен остаться не-вишенкой, иначе некому будет ходить и собирать желание.</p></details>
            <details><summary>Передумал после «Загадать» — можно вернуть?</summary><p>Нет: ход уже перешёл следующему игроку. Если компания не против — договоритесь вслух и верните ход словами, приложение это переживёт.</p></details>
            <details><summary>Чем «Общее условие» отличается от «Разделить условия»?</summary><p>«Общее» — одно условие сразу для всех вишенок. «Разделить» — у каждой вишенки своё: выберите её в таблице, потом условие для неё. В режиме разделения нужно заполнить строку каждой вишенки.</p></details>
            <details><summary>Что значит «Пропустить»?</summary><p>Условий не будет вообще. Тогда когда сработает желание — решайте по ходу дела, по общей договорённости.</p></details>
            <details><summary>Обязательно ли задавать вопросы и условия?</summary><p>Нет. Обязательны только имена и вишенки. Минимальная партия — просто действие без всего остального: «вишенка танцует».</p></details>
            <details><summary>Варианты, которые мы добавляли, пропадут?</summary><p>Нет, они сохранятся и появятся в списке в следующих партиях — у всех игроков, даже на другом устройстве.</p></details>
            <details><summary>Что делает кнопка со стрелкой в шапке?</summary><p>Начинает новую партию: имена и вишенки придётся задать заново. Сохранённые пилюли 📌 при этом остаются на доске.</p></details>
            <details><summary>Что за пилюли 📌 под игрой?</summary><p>События прошлых партий, которые вы отметили галочкой «сохранить события» на финальном шаге. Щёлкните пилюлю — увидите событие целиком, крестик на ней — удалить.</p></details>
            <details><summary>Открыл игру во втором окне — вижу другую игру?</summary><p>Да, так задумано: каждая вкладка или окно браузера — отдельная партия, они не мешают друг другу. Играть компанией удобнее с одного экрана.</p></details>
            <details><summary>Кто за чем следит во время игры?</summary><p>Черенки следят за условием исполнения и сообщают вишенке, когда оно наступило. Вишенка следит за условием завершения и сама объявляет, что готово.</p></details>
            <details><summary>Как играть компанией по ссылке?</summary><p>На первом экране нажмите «🌸 Создать сад» — игра даст ссылку, разошлите её остальным (или назовите код). Каждый открывает ссылку, вводит имя и попадает в лобби. Создатель запускает игру — дальше всё как обычно, только ходы видны всем по сети. Вишенка объявляет «Выполнено» кнопкой 🍒 в углу экрана — круг закончится у всех сразу. Если создатель вышел до игры, роль создателя переходит первому из оставшихся.</p></details>
          </div>
        </div>
        <div class="btn-row" style="margin-top:14px">
          <button class="btn primary big" id="helpOk">Всё понятно!</button>
        </div>
      </div>
    </div>`;

  const close = () => {
    document.removeEventListener("keydown", onKey);
    modalRoot.innerHTML = "";
  };
  const onKey = e => { if(e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);

  qs("#helpClose").onclick = close;
  qs("#helpOk").onclick = close;
  qs("#ovl").onclick = e => { if(e.target.id === "ovl") close(); };
}

/* ---------- рестарт ---------- */
document.getElementById("restartBtn").onclick = async () => {
  if(NET_ACTIVE){
    const r2 = await API.post(API_BASE + "/room/reset", {});
    if(!r2.ok){ toast((r2.data && r2.data.message) || "Не удалось начать новую игру"); return; }
    if(!netApplyResponseData(r2.data)) netPollSoon();
    return;
  }
  const res = await API.get(API_BASE + "/restart");
  if(res.status === 201) location.reload();
  else toast("Не удалось начать новую игру");
};

document.getElementById("helpBtn").onclick = openHelpModal;

/* ---------- старт ---------- */
(async function init(){
  if(NET_ACTIVE){ netInit(); return; }
  const res = await API.get(API_BASE + "/cherry/get");
  if(res.ok && res.data && Array.isArray(res.data.users) && res.data.users.length){
    showPlayers(res.data.users);
  } else {
    showSetup();
  }
})();


/* ============================================================
   🌸 Вишнёвый сад — сетевой режим по ссылке ?g=КОД
   Опрос /room/status раз в 2,5 с; перерисовка только при смене
   ревизии; во время набора текста экран не дёргается.
   ============================================================ */

let NET_SNAP = null;
let NET_REV = -1;
let NET_TIMER = null;
let NET_TYPING = false;
let NET_PENDING = null;
let NET_LOOP = false;

const netExtract = data => (data && typeof data === "object" && data.snapshot) ? data.snapshot : (data && data.stage ? data : null);
const netSnapshotOf = res => netExtract(res && res.data);
const netMeId = s => (s.me && typeof s.me === "object") ? s.me.id : (s.me != null ? s.me : null);
const netMyPlayer = s => (s.players || []).find(p => p.id === netMeId(s)) || null;
const netTurnUser = s => s.turnPlayer || ((s.players || []).find(p => p.isTurn) || null);
const netLink = () => location.origin + location.pathname + "?g=" + encodeURIComponent(SESSION);
const netLeaveUrl = () => location.pathname;

function netApplyResponseData(data){
  const snap = netExtract(data);
  if(!snap) return false;
  netRender(snap);
  return true;
}

function netApplyResponse(res, errFallback){
  if(!res.ok){
    toast((res.data && res.data.message) || errFallback || "Ошибка");
    return;
  }
  if(!netApplyResponseData(res.data)) netPollSoon();
}

function clearNetFloat(){
  const el = document.getElementById("netFloatDone");
  if(el) el.remove();
}

function netShowFloat(label, onClick){
  clearNetFloat();
  const b = document.createElement("button");
  b.id = "netFloatDone";
  b.className = "net-float";
  b.innerHTML = label;
  b.onclick = onClick;
  document.body.appendChild(b);
}

/* ---------- вход в сад ---------- */
function netShowEntrance(){
  clearNetFloat();
  app.innerHTML = `
    <section class="slide">
      <h2 class="center">🌸 Вишнёвый сад</h2>
      <p class="muted center">Вас пригласили в сад — представьтесь, и создатель вас запустит</p>
      <form id="netJoinForm" class="setup">
        <label>Ваше имя<input id="netName" autocomplete="off"></label>
        <div class="error" id="netJoinErr"></div>
        <button class="btn primary big" type="submit">Войти в сад</button>
      </form>
    </section>`;
  qs("#netJoinForm").onsubmit = async e => {
    e.preventDefault();
    const errEl = qs("#netJoinErr");
    errEl.textContent = "";
    const name = qs("#netName").value.trim();
    if(!name){ errEl.textContent = "Введите имя"; return; }
    const r = await API.post(API_BASE + "/room/join", { name });
    if(r.ok){
      const snap = netSnapshotOf(r);
      if(snap){ netRender(snap); return; }
    }
    const msg = (r.data && r.data.message) || "Не удалось войти в сад";
    if(r.status === 404){ netShowClosed(); return; }
    errEl.textContent = msg;
  };
  qs("#netName").focus();
}

function netShowClosed(){
  clearNetFloat();
  app.innerHTML = `
    <section class="slide">
      <h2 class="center">Сад закрылся 🥀</h2>
      <p class="muted center">Игра по этой ссылке уже закончилась или всех распустили</p>
      <div class="btn-row">
        <button class="btn primary big" id="netClosedPlay">Играть локально</button>
      </div>
    </section>`;
  qs("#netClosedPlay").onclick = () => { location.href = netLeaveUrl(); };
}

/* ---------- лобби ---------- */
function netShowLobby(s){
  clearNetFloat();
  const isH = !!s.isHost;
  const players = s.players || [];
  const mine = netMyPlayer(s);
  const myReady = !!(mine && mine.ready);
  app.innerHTML = `
    <section class="slide">
      <h2 class="center">🌸 Вишнёвый сад — лобби</h2>
      <div class="net-share">
        <input readonly id="netLinkInp" value="${esc(netLink())}">
        <button class="btn" id="netCopyBtn" title="Скопировать ссылку">Скопировать</button>
      </div>
      <p class="muted center">Отправьте ссылку друзьям — или назовите код: <b>${esc(SESSION)}</b></p>
      <div class="net-players">
        ${players.map(p => `
          <div class="net-player">
            <span class="pill-mini" style="${pillStyle(p.id)}">${esc(p.name)}</span>
            ${p.isHost ? '<span class="net-crown" title="Создатель">👑</span>' : ""}
            <span class="net-ready ${p.ready ? "on" : ""}">${p.ready ? "✅ готов" : "⏳ готовится"}</span>
            ${isH && !p.isHost ? `<button class="net-kick" data-id="${p.id}" title="Убрать из сада">✕</button>` : ""}
          </div>`).join("") || '<p class="muted">Пока никого нет</p>'}
      </div>
      <div class="net-limit">
        ${isH ? `
          <button class="btn" id="netLimMinus" ${s.limit ? "" : "disabled"}>−</button>
          <span class="net-lim-val">${s.limit ? "Лимит: " + esc(String(s.limit)) : "Без лимита"}</span>
          <button class="btn" id="netLimPlus" ${s.limit >= 8 ? "disabled" : ""}>+</button>
          <span class="muted">0 — без лимита</span>` :
          `<span class="muted">${s.limit ? "Лимит игроков: " + esc(String(s.limit)) : "Лимит не задан"}</span>`}
      </div>
      <div class="btn-row">
        <button class="btn primary big" id="netReadyBtn">${myReady ? "Я не готов" : "Я готов"}</button>
        ${isH ? `<button class="btn green big" id="netStartBtn" ${s.canStart ? "" : "disabled"}>Начать игру</button>` : ""}
        <button class="btn" id="netLeaveBtn">Выйти из сада</button>
      </div>
    </section>`;

  qs("#netCopyBtn").onclick = async () => {
    const inp = qs("#netLinkInp");
    try {
      await navigator.clipboard.writeText(inp.value);
      toast("Ссылка скопирована 🌸");
    } catch(e){
      inp.focus(); inp.select();
      try { document.execCommand("copy"); toast("Ссылка скопирована 🌸"); }
      catch(e2){ toast("Скопируйте ссылку вручную"); }
    }
  };

  qs("#netReadyBtn").onclick = async () => {
    const r = await API.post(API_BASE + "/room/ready", { ready: !myReady });
    netApplyResponse(r, "Не удалось переключить готовность");
  };

  const limTo = async d => {
    const n = Math.max(0, Math.min(8, (Number(s.limit) || 0) + d));
    const r = await API.post(API_BASE + "/room/limit", { limit: n });
    netApplyResponse(r, "Не удалось задать лимит");
  };
  const plus = qs("#netLimPlus");
  const minus = qs("#netLimMinus");
  if(plus) plus.onclick = () => limTo(1);
  if(minus) minus.onclick = () => limTo(-1);

  const startBtn = qs("#netStartBtn");
  if(startBtn) startBtn.onclick = async () => {
    const r = await API.post(API_BASE + "/room/start", {});
    netApplyResponse(r, "Не удалось начать игру");
  };

  qs("#netLeaveBtn").onclick = async () => {
    const r = await API.post(API_BASE + "/room/leave", {});
    netSaveToken(null);
    if(r.ok){ location.href = netLeaveUrl(); return; }
    toast((r.data && r.data.message) || "Не удалось выйти");
  };

  app.querySelectorAll(".net-kick").forEach(b => {
    b.onclick = async () => {
      const r = await API.post(API_BASE + "/room/kick", { id: Number(b.dataset.id) });
      netApplyResponse(r, "Не удалось убрать игрока");
    };
  });
}

/* ---------- выбор вишенок / способа исполнения ---------- */
function netShowCherrySel(s){
  if(s.isHost){
    showPlayers(s.players);
    return;
  }
  netSpectator(s, "Создатель выбирает вишенок 🍒");
}

function netShowExecSel(s){
  if(s.isMyTurn){
    execByCherry = (s.byCherry === true || s.byCherry === false) ? s.byCherry : execByCherry;
    showExecutor(s.turnPlayer);
    return;
  }
  netSpectator(s, "Выбирает способ исполнения — 🍒 вишенкой или 🎯 над вишенкой");
}

/* ---------- сборка желания ---------- */
function netShowWishes(s){
  if(!s.isMyTurn){ netSpectator(s, "Собирает желание"); return; }
  const parent = (s.wish && s.wish.id != null) ? s.wish : null;
  const heading = parent ? parent.title : "Загадай желание!";
  const label = parent ? "Далее" : "Загадать";
  showChoiceSlide(s.turnPlayer, heading, parent ? parent.id : null, s.wishes || [], label);
}

function netShowExec(s){
  if(!s.isMyTurn){ netSpectator(s, "Задаёт условие исполнения"); return; }
  const pre = { __net: true, conditions: s.conditions || [], cherries: s.cherries || [] };
  showExecutionSlide(s.turnPlayer, s.wish || { id:null, title:"" }, pre);
}

function netShowFinish(s){
  if(!s.isMyTurn){ netSpectator(s, "Задаёт условие завершения"); return; }
  showFinalSlide({
    user: s.turnPlayer,
    triggerConditions: s.triggerConditions || [],
    cherries: s.cherries || [],
    conditions: s.conditions || []
  });
}

/* ---------- итог + кнопка «Выполнено» ---------- */
function netShowDone(s){
  if(s.result) showResult(s.result);
  else netSpectator(s, "Желание собрано");
  const mine = netMyPlayer(s);
  if(s.needsDone && mine && mine.isCherry){
    netShowFloat("🍒 Выполнено", async () => {
      const r = await API.post(API_BASE + "/room/done", {});
      netApplyResponse(r, "Не удалось объявить выполнение");
    });
  }
}

/* ---------- экран зрителя ---------- */
function netPathHTML(path){
  if(!Array.isArray(path) || !path.length) return "";
  return `<div class="net-path">
    ${path.map(item => {
      if(typeof item === "string") return `<div class="net-path-row">${esc(item)}</div>`;
      const who = (item.user && (item.user.name || item.user.id)) || item.name || "";
      const what = item.text || item.title || item.action || "";
      return `<div class="net-path-row">${who ? `<span class="pill-mini" style="${pillStyle(who.id || 1)}">${esc(who.name || who)}</span> ` : ""}${esc(what)}</div>`;
    }).join("")}
  </div>`;
}

function netSpectator(s, hint){
  clearNetFloat();
  const u = netTurnUser(s);
  const execS = s.execSummary ? (typeof s.execSummary === "string" ? s.execSummary : "") : "";
  const trigS = s.triggerSummary ? (typeof s.triggerSummary === "string" ? s.triggerSummary : "") : "";
  app.innerHTML = `
    <section class="slide">
      ${u ? turnHeader(u) : '<h2 class="center">Ходит другой игрок…</h2>'}
      <p class="muted center">${esc(hint)} — экран обновится сам</p>
      ${netPathHTML(s.actionPath)}
      ${execS ? `<div class="cond-final"><b>Условие исполнения:</b><div>${esc(execS)}</div></div>` : ""}
      ${trigS ? `<div class="cond-final"><b>Условие завершения:</b><div>${esc(trigS)}</div></div>` : ""}
    </section>`;
}

/* ---------- диспетчер стадий ---------- */
function netRender(snap){
  if(!snap || !snap.stage) return;
  if(NET_TYPING){ NET_PENDING = snap; return; }
  NET_PENDING = null;
  NET_SNAP = snap;
  if(typeof snap.rev === "number") NET_REV = snap.rev;
  if(snap.code && snap.code !== SESSION){
    SESSION = snap.code;
    try { sessionStorage.setItem("wishencoSession", SESSION); } catch(e){}
  }
  clearNetFloat();
  switch(snap.stage){
    case "entrance":
    case "absent":    netShowEntrance(); break;
    case "lobby":     netShowLobby(snap); break;
    case "cherrySel": netShowCherrySel(snap); break;
    case "execSel":   netShowExecSel(snap); break;
    case "wishes":    netShowWishes(snap); break;
    case "exec":      netShowExec(snap); break;
    case "finish":    netShowFinish(snap); break;
    case "done":      netShowDone(snap); break;
    case "closed":    netShowClosed(); break;
    default:          netSpectator(snap, "Ходит другой игрок");
  }
}

/* ---------- создание сада с первого экрана ---------- */
function netCreateFlow(){
  modalRoot.innerHTML = `
    <div class="overlay" id="ovl">
      <div class="modal">
        <h3 style="margin:0">Создать вишнёвый сад 🌸</h3>
        <p class="muted" style="margin:2px 0 8px">Вы станете создателем и получите ссылку для друзей</p>
        <input id="netCreateName" autocomplete="off" placeholder="Ваше имя">
        <div class="error" id="netCreateErr"></div>
        <div class="btn-row" style="margin-top:8px">
          <button class="btn primary" id="netCreateOk">Создать сад</button>
          <button class="btn" id="netCreateCancel">Отмена</button>
        </div>
      </div>
    </div>`;
  const close = () => { modalRoot.innerHTML = ""; };
  qs("#netCreateCancel").onclick = close;
  qs("#ovl").onclick = e => { if(e.target.id === "ovl") close(); };
  qs("#netCreateOk").onclick = async () => {
    const errEl = qs("#netCreateErr");
    errEl.textContent = "";
    const name = qs("#netCreateName").value.trim();
    if(!name){ errEl.textContent = "Введите имя"; return; }
    const r = await API.post(API_BASE + "/room/create", { name });
    if(!r.ok){ errEl.textContent = (r.data && r.data.message) || "Не удалось создать сад"; return; }
    const d = r.data || {};
    const tok = d.token || d.playerToken || d.player_token;
    if(tok) netSaveToken(tok);
    const code = d.code || d.roomCode || d.room;
    if(code && code !== SESSION){
      SESSION = code;
      try { sessionStorage.setItem("wishencoSession", SESSION); } catch(e){}
    }
    history.replaceState(null, "", location.pathname + "?g=" + encodeURIComponent(SESSION));
    close();
    if(!netApplyResponseData(d)) netPollSoon();
  };
  qs("#netCreateName").focus();
}

/* ---------- опрос ---------- */
async function netPoll(){
  if(!NET_ACTIVE || !NET_LOOP) return;
  clearTimeout(NET_TIMER);
  let snap = null;
  try {
    const r = await API.get(API_BASE + "/room/status");
    snap = netSnapshotOf(r);
  } catch(e){}
  if(snap){
    if(NET_TYPING){ NET_PENDING = snap; }
    else if(typeof snap.rev !== "number" || snap.rev !== NET_REV || snap.stage === "done") netRender(snap);
  }
  NET_TIMER = setTimeout(netPoll, 2500);
}

function netPollSoon(){
  if(!NET_ACTIVE) return;
  clearTimeout(NET_TIMER);
  NET_TIMER = setTimeout(netPoll, 150);
}

function netInit(){
  if(NET_LOOP) return;
  NET_LOOP = true;
  document.addEventListener("focusin", e => {
    if(e.target.matches("input, textarea")) NET_TYPING = true;
  });
  document.addEventListener("focusout", () => {
    NET_TYPING = false;
    if(NET_PENDING){ const p = NET_PENDING; NET_PENDING = null; netRender(p); }
  });
  netPollSoon();
}
