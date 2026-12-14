/* حساب الصافي والأنصبة — منطق التطبيق */
(function () {
  'use strict';

  /* ================= الإعدادات والثوابت ================= */
  const KEYS = {
    records: 'safi_app_records_v1',
    settlements: 'safi_app_settlements_v1',
    locations: 'safi_app_locations_v1'
  };

  const GROUPS = {
    car: {
      label: '🚚 السيارة', short: 'السيارة',
      options: [
        { key: 'diesel', icon: '⛽', label: 'ديزل', custom: false },
        { key: 'oil', icon: '🛢️', label: 'زيت', custom: false },
        { key: 'clean', icon: '🧽', label: 'نظافة', custom: false },
        { key: 'car_other', icon: '➕', label: 'أخرى', custom: true, ph: 'اكتب تفاصيل مصروف السيارة...' }
      ]
    },
    fathi: {
      label: '🧑 فتحي', short: 'فتحي',
      options: [
        { key: 'living', icon: '🏠', label: 'المعيشة', custom: false },
        { key: 'debts', icon: '💳', label: 'ديون', custom: false },
        { key: 'fathi_other', icon: '➕', label: 'أخرى', custom: true, ph: 'اكتب تفاصيل مصروف فتحي...' }
      ]
    },
    basheer: {
      label: '🏢 بشير', short: 'بشير',
      options: [
        { key: 'basheer_special', icon: '📝', label: 'تفصيل مخصوص', custom: true, ph: 'اكتب التفصيل المخصوص لبشير...' }
      ]
    }
  };

  const LOCALE = 'ar-SA-u-ca-gregory-nu-arab';
  const fmtMoneyIntl = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtIntIntl = new Intl.NumberFormat(LOCALE);
  const fmtDateIntl = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
  const fmtTimeIntl = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });
  const fmtMonthIntl = new Intl.DateTimeFormat(LOCALE, { month: 'long', year: 'numeric' });
  const fmtDayIntl = new Intl.DateTimeFormat(LOCALE, { weekday: 'long' });
  const fmtLongIntl = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const $ = (id) => document.getElementById(id);
  const money = (n) => fmtMoneyIntl.format(Number(n) || 0);
  const signedMoney = (n) => (n < 0 ? '-' : '') + money(Math.abs(n));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const monthKey = (d) => d.getFullYear() + '-' + (d.getMonth() + 1);
  const toDateInput = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const toTimeInput = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes());

  /* ================= التخزين ================= */
  function read(key) {
    try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; }
    catch (_) { return []; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); }
    catch (_) { toast('⚠️ تعذر الحفظ — مساحة التخزين ممتلئة', true); }
  }

  /* ================= قراءة التواريخ (يدعم النسخ الاحتياطية القديمة) ================= */
  const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩', FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  function latinDigits(s) {
    return String(s || '').replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d)).replace(/[۰-۹]/g, (d) => FA_DIGITS.indexOf(d));
  }
  const AR_MONTHS = { 'يناير': 0, 'فبراير': 1, 'مارس': 2, 'أبريل': 3, 'ابريل': 3, 'إبريل': 3, 'مايو': 4, 'يونيو': 5, 'يوليو': 6, 'أغسطس': 7, 'اغسطس': 7, 'سبتمبر': 8, 'أكتوبر': 9, 'اكتوبر': 9, 'نوفمبر': 10, 'ديسمبر': 11 };

  function parseLegacyDate(r) {
    if (r.ts) { const d = new Date(r.ts); if (!isNaN(d)) return d; }
    if (r.createdAt) { const d = new Date(r.createdAt); if (!isNaN(d)) return d; }
    const ds = latinDigits(r.date), ts = latinDigits(r.time);
    let y, m, day;
    let mm = ds.match(/(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
    if (mm) { y = +mm[1]; m = +mm[2] - 1; day = +mm[3]; }
    else {
      mm = ds.match(/(\d{1,2})\s+([^\s\d]+)\s+(\d{4})/);
      if (mm && AR_MONTHS[mm[2]] !== undefined) { day = +mm[1]; m = AR_MONTHS[mm[2]]; y = +mm[3]; }
    }
    if (y === undefined && r.month) {
      const k = String(r.month).split('-');
      if (k.length === 2) { y = +k[0]; m = +k[1] - 1; day = 1; }
    }
    if (y !== undefined) {
      let h = 12, mi = 0, se = 0;
      const tm = ts.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
      if (tm) {
        h = +tm[1]; mi = +tm[2]; se = +(tm[3] || 0);
        if (/م|PM/i.test(ts) && h < 12) h += 12;
        if (/ص|AM/i.test(ts) && h === 12) h = 0;
      }
      const d = new Date(y, m, day, h, mi, se);
      if (!isNaN(d)) return d;
    }
    const byId = new Date(Number(r.id));
    return isNaN(byId) ? new Date() : byId;
  }

  function inferGroup(r) {
    if (r.expenseGroup && GROUPS[r.expenseGroup]) return r.expenseGroup;
    const t = [r.cat, r.catLabel, r.catAr, r.detail].filter(Boolean).join(' ');
    if (/بشير/.test(t)) return 'basheer';
    if (/فتحي|معيشة|المعيشة|ديون|دين|living|debts|home|special/.test(t)) return 'fathi';
    return 'car';
  }

  function stampDate(obj, d) {
    obj.ts = d.toISOString();
    obj.month = monthKey(d);
    obj.date = fmtDateIntl.format(d);
    obj.time = fmtTimeIntl.format(d);
    return obj;
  }

  function normalizeRecord(raw) {
    const r = Object.assign({}, raw);
    r.id = r.id || Date.now() + Math.random();
    r.amount = Number(r.amount) || 0;
    r.type = r.type === 'income' ? 'income' : 'expense';
    stampDate(r, parseLegacyDate(r));
    if (r.type === 'income') {
      r.cat = 'income';
      r.location = String(r.location || '').trim();
      r.catLabel = r.location ? '💵 دخل — ' + r.location : '💵 دخل';
      r.catAr = r.location ? 'إيراد - ' + r.location : 'إيراد عام';
    } else {
      r.expenseGroup = inferGroup(r);
      const g = GROUPS[r.expenseGroup];
      r.expenseGroupLabel = g.short;
      const opt = g.options.find((o) => o.key === r.cat);
      if (opt) {
        r.catLabel = g.label + ' / ' + opt.icon + ' ' + opt.label;
        r.catAr = g.short + ' - ' + opt.label;
      } else if (!r.catLabel) {
        r.catLabel = g.label;
        r.catAr = g.short;
      }
      r.detail = String(r.detail || '').trim();
    }
    return r;
  }

  function normalizeSettlement(raw) {
    const s = Object.assign({}, raw);
    s.id = s.id || Date.now() + Math.random();
    s.amount = Number(s.amount) || 0;
    stampDate(s, parseLegacyDate(s));
    return s;
  }

  /* ================= الحالة ================= */
  let records = read(KEYS.records).map(normalizeRecord);
  let settlements = read(KEYS.settlements).map(normalizeSettlement);
  let locations = read(KEYS.locations).map((x) => String(x || '').trim()).filter(Boolean);
  const state = { mode: 'income', group: 'car', cat: null, viewed: firstOfMonth(new Date()) };

  function firstOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function sortByDate(list) { return list.sort((a, b) => (new Date(b.ts) - new Date(a.ts)) || (Number(b.id) - Number(a.id))); }
  function saveRecords() { sortByDate(records); write(KEYS.records, records); }
  function saveSettlements() { sortByDate(settlements); write(KEYS.settlements, settlements); }
  function saveLocations() { write(KEYS.locations, locations); }

  /* ================= الحساب ================= */
  // صافي التشغيل = الدخل − مصاريف السيارة
  // نصيبك = ثلث صافي التشغيل − مصاريف فتحي
  // نصيب الشركة = ثلثا صافي التشغيل − مصاريف بشير
  function calcSummary(list) {
    let income = 0, car = 0, fathi = 0, basheer = 0;
    list.forEach((r) => {
      const a = Number(r.amount) || 0;
      if (r.type === 'income') income += a;
      else if (r.expenseGroup === 'fathi') fathi += a;
      else if (r.expenseGroup === 'basheer') basheer += a;
      else car += a;
    });
    const expense = car + fathi + basheer;
    const operationalNet = income - car;
    const userShare = operationalNet / 3 - fathi;
    const companyShare = (operationalNet * 2) / 3 - basheer;
    return { income, expense, car, fathi, basheer, operationalNet, userShare, companyShare, net: userShare + companyShare };
  }
  const viewedKey = () => monthKey(state.viewed);
  const monthRecords = (key) => records.filter((r) => r.month === key);
  const monthSettlements = (key) => settlements.filter((s) => s.month === key);

  /* ================= العرض ================= */
  function renderSummary() {
    const key = viewedKey();
    const s = calcSummary(monthRecords(key));
    const paidList = monthSettlements(key);
    const paid = paidList.reduce((t, x) => t + x.amount, 0);
    const remaining = s.companyShare - paid;
    const now = new Date();
    const isCurrent = state.viewed.getFullYear() === now.getFullYear() && state.viewed.getMonth() === now.getMonth();
    const monthName = fmtMonthIntl.format(state.viewed);

    $('monthLabel').textContent = '📅 صافي أرباح شهر ' + monthName;
    $('monthNext').disabled = isCurrent;

    const netEl = $('topNet');
    netEl.textContent = signedMoney(s.net);
    netEl.className = 'net-big' + (s.net > 0 ? ' pos' : s.net < 0 ? ' neg' : '');
    $('topDriver').textContent = signedMoney(s.userShare);
    $('topCompany').textContent = signedMoney(remaining);
    $('topCompanyNote').textContent = remaining < 0
      ? 'تم التسليم بزيادة ' + money(-remaining) + ' ريال — المسدد ' + money(paid) + ' ريال'
      : 'تم تسليمه ' + money(paid) + ' ريال من إجمالي ' + signedMoney(s.companyShare) + ' ريال';

    $('coGross').textContent = signedMoney(s.companyShare);
    $('coPaid').textContent = money(paid);
    $('coRemain').textContent = signedMoney(remaining);

    $('monthIncome').textContent = money(s.income);
    $('monthExpense').textContent = money(s.expense);
    $('breakCar').textContent = money(s.car);
    $('breakFathi').textContent = money(s.fathi);
    $('breakBasheer').textContent = money(s.basheer);

    // صفحة السجلات
    $('hsTitle').textContent = '📊 ملخص شهر ' + monthName;
    $('hsIncome').textContent = money(s.income);
    $('hsExpense').textContent = money(s.expense);
    $('hsNet').textContent = signedMoney(s.net);
    $('hcPaid').textContent = money(paid);
    $('hcRemain').textContent = signedMoney(remaining);
    $('hcCount').textContent = fmtIntIntl.format(paidList.length);
    $('histBadge').textContent = fmtIntIntl.format(records.length);

    $('setList').innerHTML = paidList.length
      ? paidList.map((x) => `
        <div class="set-item">
          <div><div class="a">${money(x.amount)} ريال</div><div class="rec-date">🕐 ${esc(x.date)} — ${esc(x.time)}</div></div>
          <div class="bt">
            <button type="button" data-act="edit-set" data-id="${x.id}" aria-label="تعديل">✏️</button>
            <button type="button" data-act="del-set" data-id="${x.id}" aria-label="حذف">🗑️</button>
          </div>
        </div>`).join('')
      : '<div class="empty" style="padding:10px">لا توجد عمليات تسليم في هذا الشهر</div>';
  }

  function recordTitle(r) {
    if (r.type === 'income') return r.catLabel;
    return r.catLabel + (r.detail ? ' — ' + r.detail : '');
  }

  function renderHistory() {
    const list = $('historyList');
    if (!records.length) { list.innerHTML = '<div class="empty">📭 لا توجد سجلات بعد</div>'; return; }
    list.innerHTML = records.map((r) => {
      const inc = r.type === 'income';
      return `
      <div class="rec ${inc ? 'inc' : 'exp'}">
        <div class="rec-h">
          <div>
            <div class="rec-date">🕐 ${esc(r.date)} — ${esc(r.time)}</div>
            <div class="rec-cat">${esc(recordTitle(r))}</div>
          </div>
          <div style="text-align:left">
            <div class="rec-amt">${money(r.amount)}</div>
            <span class="rec-badge">${inc ? 'دخل' : esc(r.expenseGroupLabel || 'مصروف')}</span>
          </div>
        </div>
        <div class="rec-acts">
          <button type="button" data-act="pdf" data-id="${r.id}">📄 تصدير PDF</button>
          <button type="button" data-act="edit" data-id="${r.id}">✏️ تعديل</button>
          <button type="button" class="del" data-act="del" data-id="${r.id}" aria-label="حذف">🗑️</button>
        </div>
      </div>`;
    }).join('');
  }

  function renderLocations() {
    $('locList').innerHTML = locations.map((l) => `<option value="${esc(l)}"></option>`).join('');
    $('locChips').innerHTML = locations.map((l, i) => `
      <span class="loc-chip"><span class="t" data-loc="${i}">${esc(l)}</span><button type="button" class="x" data-loc-del="${i}" aria-label="حذف المكان">×</button></span>`).join('');
  }

  function refreshAll() { renderSummary(); renderHistory(); }

  /* ================= الإدخال ================= */
  function setMode(mode) {
    state.mode = mode;
    const inc = mode === 'income';
    $('modeIncome').className = 'mode-btn' + (inc ? ' on-income' : '');
    $('modeExpense').className = 'mode-btn' + (inc ? '' : ' on-expense');
    $('incomeSection').hidden = !inc;
    $('expenseSection').hidden = inc;
    $('amountBox').className = 'amount-box' + (inc ? '' : ' exp');
    clearError();
  }

  function selectGroup(g) {
    state.group = GROUPS[g] ? g : 'car';
    state.cat = null;
    document.querySelectorAll('.group-btn').forEach((b) => b.classList.toggle('on', b.dataset.g === state.group));
    $('cats').innerHTML = GROUPS[state.group].options.map((o) =>
      `<button type="button" class="cat-btn" data-cat="${o.key}"><span class="ic">${o.icon}</span>${o.label}</button>`).join('');
    // إذا كان في القسم خيار واحد فقط يتم اختياره تلقائيًا
    if (GROUPS[state.group].options.length === 1) selectCat(GROUPS[state.group].options[0].key);
    else updateDetailField();
    clearError();
  }

  function currentOption() {
    return state.cat ? GROUPS[state.group].options.find((o) => o.key === state.cat) : null;
  }

  function selectCat(key) {
    state.cat = key;
    document.querySelectorAll('.cat-btn').forEach((b) => b.classList.toggle('on', b.dataset.cat === key));
    updateDetailField();
    clearError();
  }

  function updateDetailField() {
    const o = currentOption();
    const show = !!(o && o.custom);
    $('detailWrap').hidden = !show;
    if (show) $('detailInput').placeholder = o.ph || 'اكتب التفاصيل هنا...';
  }

  function showError(msg) { const e = $('errorMsg'); e.textContent = msg; e.classList.add('show'); }
  function clearError() { $('errorMsg').classList.remove('show'); }

  function readDateTime(dateId, timeId) {
    const dv = $(dateId).value, tv = $(timeId).value;
    const now = new Date();
    if (!dv) return now;
    const [y, m, d] = dv.split('-').map(Number);
    const [h, mi] = (tv || toTimeInput(now)).split(':').map(Number);
    const dt = new Date(y, m - 1, d, h || 0, mi || 0, 0);
    return isNaN(dt) ? now : dt;
  }
  const touched = { entry: false, set: false, edit: false };
  function setNow(prefix) {
    touched[prefix] = false;
    const now = new Date();
    $(prefix + 'Date').value = toDateInput(now);
    $(prefix + 'Time').value = toTimeInput(now);
    updateDayName(prefix);
  }
  function updateDayName(prefix) {
    const el = $(prefix + 'Day');
    if (!el) return;
    const dv = $(prefix + 'Date').value;
    el.textContent = dv ? '📆 ' + fmtLongIntl.format(readDateTime(prefix + 'Date', prefix + 'Time')) : '';
  }

  function addEntry() {
    const amount = parseFloat($('amountInput').value);
    if (!isFinite(amount) || amount <= 0) return showError('⚠️ يرجى إدخال قيمة صحيحة أكبر من صفر');
    if (!touched.entry) setNow('entry'); // لو لم يغيّر المستخدم التاريخ يُستخدم الوقت الحالي لحظة الإضافة
    const dt = readDateTime('entryDate', 'entryTime');
    let rec = { id: Date.now(), type: state.mode, amount: Math.round(amount * 100) / 100 };

    if (state.mode === 'income') {
      rec.location = $('locInput').value.trim();
    } else {
      const o = currentOption();
      if (!o) return showError('⚠️ اختر السيارة أو فتحي أو بشير ثم اختر نوع المصروف');
      const detail = $('detailInput').value.trim();
      if (o.custom && !detail) return showError('⚠️ اكتب التفاصيل المطلوبة أولاً');
      rec.cat = o.key;
      rec.expenseGroup = state.group;
      rec.detail = o.custom ? detail : '';
    }
    stampDate(rec, dt);
    rec = normalizeRecord(rec);
    records.push(rec);
    saveRecords();

    // إظهار شهر السجل الذي تمت إضافته
    state.viewed = firstOfMonth(dt);
    refreshAll();
    clearValue();
    toast(state.mode === 'income' ? '✅ تم تسجيل الدخل بنجاح' : '✅ تم تسجيل المصروف بنجاح');
  }

  function clearValue() {
    $('amountInput').value = '';
    $('detailInput').value = '';
    clearError();
  }

  function addSettlement() {
    const amount = parseFloat($('setAmount').value);
    if (!isFinite(amount) || amount <= 0) return toast('⚠️ اكتب مبلغ تسليم صحيح أكبر من صفر', true);
    if (!touched.set) setNow('set');
    const dt = readDateTime('setDate', 'setTime');
    const s = stampDate({ id: Date.now(), amount: Math.round(amount * 100) / 100 }, dt);
    settlements.push(s);
    saveSettlements();
    state.viewed = firstOfMonth(dt);
    $('setAmount').value = '';
    refreshAll();
    toast('🏢 تم تسجيل تسليم ' + money(s.amount) + ' ريال للشركة');
  }

  /* ================= الأماكن ================= */
  function saveLocation() {
    const v = $('locInput').value.trim();
    if (!v) return toast('⚠️ اكتب المكان أولاً', true);
    if (!locations.includes(v)) { locations.unshift(v); saveLocations(); renderLocations(); }
    toast('📍 تم حفظ المكان');
  }

  /* ================= الحذف والتعديل ================= */
  let undoTimer = null, undoFn = null;
  function showUndo(text, fn) {
    undoFn = fn;
    $('undoText').textContent = text;
    $('undoBar').classList.add('show');
    clearTimeout(undoTimer);
    undoTimer = setTimeout(hideUndo, 6000);
  }
  function hideUndo() { $('undoBar').classList.remove('show'); undoFn = null; }

  function confirmDialog(title, msg, okText) {
    return new Promise((resolve) => {
      $('confirmTitle').textContent = title;
      $('confirmMsg').textContent = msg;
      $('confirmOk').textContent = okText || 'تأكيد';
      const ov = $('confirmOverlay');
      ov.classList.add('show');
      const done = (v) => { ov.classList.remove('show'); $('confirmOk').onclick = $('confirmCancel').onclick = ov.onclick = null; resolve(v); };
      $('confirmOk').onclick = () => done(true);
      $('confirmCancel').onclick = () => done(false);
      ov.onclick = (e) => { if (e.target === ov) done(false); };
    });
  }

  async function deleteRecord(id) {
    const idx = records.findIndex((r) => String(r.id) === String(id));
    if (idx < 0) return;
    const r = records[idx];
    if (!(await confirmDialog('تأكيد الحذف', 'حذف السجل: ' + recordTitle(r) + ' بمبلغ ' + money(r.amount) + ' ريال؟', 'تأكيد الحذف'))) return;
    records.splice(idx, 1);
    saveRecords(); refreshAll();
    showUndo('تم حذف السجل', () => { records.push(r); saveRecords(); refreshAll(); toast('↩️ تمت استعادة السجل'); });
  }

  async function deleteSettlement(id) {
    const idx = settlements.findIndex((s) => String(s.id) === String(id));
    if (idx < 0) return;
    const s = settlements[idx];
    if (!(await confirmDialog('تأكيد الحذف', 'حذف تسليم الشركة بمبلغ ' + money(s.amount) + ' ريال بتاريخ ' + s.date + '؟', 'تأكيد الحذف'))) return;
    settlements.splice(idx, 1);
    saveSettlements(); refreshAll();
    showUndo('تم حذف التسليم', () => { settlements.push(s); saveSettlements(); refreshAll(); toast('↩️ تمت استعادة التسليم'); });
  }

  async function deleteLocation(i) {
    const name = locations[i];
    if (name === undefined) return;
    if (!(await confirmDialog('حذف مكان محفوظ', 'حذف المكان: ' + name + '؟ (السجلات السابقة لن تتأثر)', 'حذف'))) return;
    locations.splice(i, 1);
    saveLocations(); renderLocations();
    showUndo('تم حذف المكان', () => { locations.splice(i, 0, name); saveLocations(); renderLocations(); });
  }

  const editState = { kind: null, id: null };
  function openEditor(kind, id) {
    const item = (kind === 'record' ? records : settlements).find((x) => String(x.id) === String(id));
    if (!item) return;
    editState.kind = kind; editState.id = id;
    const d = new Date(item.ts);
    $('editTitle').textContent = kind === 'record' ? 'تعديل السجل' : 'تعديل تسليم الشركة';
    $('editAmount').value = item.amount;
    $('editTextWrap').hidden = kind !== 'record' || (item.type === 'expense' && !item.detail && !isCustom(item));
    $('editTextLabel').textContent = item.type === 'income' ? 'مكان الإيراد' : 'التفاصيل';
    $('editText').value = kind === 'record' ? (item.type === 'income' ? item.location : item.detail) || '' : '';
    $('editDate').value = toDateInput(d);
    $('editTime').value = toTimeInput(d);
    updateDayName('edit');
    $('editOverlay').classList.add('show');
  }
  function isCustom(r) {
    const g = GROUPS[r.expenseGroup];
    const o = g && g.options.find((x) => x.key === r.cat);
    return !!(o && o.custom);
  }
  function closeEditor() { $('editOverlay').classList.remove('show'); editState.kind = null; }
  function saveEditor() {
    const amount = parseFloat($('editAmount').value);
    if (!isFinite(amount) || amount <= 0) return toast('⚠️ اكتب مبلغ صحيح أكبر من صفر', true);
    const list = editState.kind === 'record' ? records : settlements;
    const idx = list.findIndex((x) => String(x.id) === String(editState.id));
    if (idx < 0) return closeEditor();
    const dt = readDateTime('editDate', 'editTime');
    const item = Object.assign({}, list[idx], { amount: Math.round(amount * 100) / 100 });
    stampDate(item, dt);
    if (editState.kind === 'record') {
      const text = $('editText').value.trim();
      if (item.type === 'income') item.location = text;
      else if (!$('editTextWrap').hidden) {
        if (isCustom(item) && !text) return toast('⚠️ اكتب التفاصيل المطلوبة', true);
        item.detail = text;
      }
      list[idx] = normalizeRecord(item);
      saveRecords();
    } else {
      list[idx] = item;
      saveSettlements();
    }
    closeEditor();
    refreshAll();
    toast('✏️ تم حفظ التعديل');
  }

  /* ================= التقارير والطباعة ================= */
  function weekBounds(base) {
    const d = new Date(base); d.setHours(0, 0, 0, 0);
    const diff = (d.getDay() + 1) % 7; // الأسبوع يبدأ يوم السبت
    const start = new Date(d); start.setDate(d.getDate() - diff);
    const end = new Date(start); end.setDate(start.getDate() + 6); end.setHours(23, 59, 59, 999);
    return { start, end };
  }

  const PRINT_CSS = `
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Cairo',Tahoma,sans-serif;background:#f6f1e7;color:#3a2e1e;padding:16px}
    .page{max-width:980px;margin:0 auto;background:#fffdf7;border:1px solid #eadfb8;border-radius:22px;overflow:hidden}
    .head{padding:22px 26px;background:linear-gradient(135deg,#fff4c7,#f3e5f5,#e3f2fd)}
    .title{font-size:26px;font-weight:900;color:#8c6a05}.sub{margin-top:4px;color:#7b6d53;font-size:13px}
    .chips{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:18px 22px}
    .chip{background:#fff;border:1px solid #eadfb8;border-radius:16px;padding:10px;text-align:center}
    .lbl{font-size:12px;color:#7b6d53}.val{font-size:19px;font-weight:900;margin-top:4px}
    .blue .val{color:#1565c0}.green .val{color:#2e7d32}.purple .val{color:#7b1fa2}.gold .val{color:#b8860b}.red .val{color:#c62828}
    .section{padding:0 22px 22px}
    table{width:100%;border-collapse:collapse;border:1px solid #eee}
    th{background:#f5e8ad;padding:10px;font-size:13px;color:#5f512f}
    td{padding:9px;border-bottom:1px solid #eee;font-size:13px;text-align:center}
    td.t{text-align:right}
    .foot{padding:14px 22px 20px;color:#7b6d53;font-size:12px;text-align:center}
    .noprint{text-align:center;margin:14px}
    .noprint button{font-family:inherit;font-weight:800;font-size:15px;padding:10px 26px;border:none;border-radius:12px;background:#b8860b;color:#fff;cursor:pointer}
    @media print{body{background:#fff;padding:0}.page{border:none;border-radius:0}.noprint{display:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  `;

  function openPrintWindow(title, bodyHtml) {
    const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">
      <meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
      <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
      <style>${PRINT_CSS}</style></head><body>
      <div class="noprint"><button onclick="window.print()">🖨️ طباعة / حفظ PDF</button></div>
      ${bodyHtml}
      <script>window.addEventListener('load',function(){setTimeout(function(){window.print()},400)})<\/script>
      </body></html>`;
    const w = window.open('', '_blank');
    if (w) { w.document.open(); w.document.write(html); w.document.close(); return; }
    // في حال منع النوافذ المنبثقة: الطباعة من إطار مخفي
    const f = document.createElement('iframe');
    f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px';
    document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(html.replace(/<script>[\s\S]*?<\/script>/, '')); f.contentDocument.close();
    setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 600);
  }

  function reportHtml(title, range, list) {
    const s = calcSummary(list);
    const sorted = list.slice().sort((a, b) => new Date(a.ts) - new Date(b.ts));
    const rows = sorted.map((r, i) => `
      <tr style="background:${i % 2 ? '#f8f4ea' : '#fffdf7'}">
        <td>${esc(r.date)}</td><td>${esc(r.time)}</td><td class="t">${esc(recordTitle(r))}</td>
        <td>${r.type === 'income' ? 'إيراد' : 'مصروف'}</td>
        <td style="font-weight:800;color:${r.type === 'income' ? '#2e7d32' : '#c62828'}">${money(r.amount)}</td>
      </tr>`).join('');
    const chip = (cls, lbl, v) => `<div class="chip ${cls}"><div class="lbl">${lbl}</div><div class="val">${signedMoney(v)}</div></div>`;
    return `<div class="page">
      <div class="head"><div class="title">${esc(title)}</div><div class="sub">${esc(range)}</div>
        <div class="sub">تاريخ الطباعة: ${fmtLongIntl.format(new Date())}</div></div>
      <div class="chips">
        ${chip('green', 'إجمالي الإيراد', s.income)}${chip('red', 'إجمالي المصاريف', s.expense)}${chip('gold', 'الصافي النهائي', s.net)}
        ${chip('blue', 'مصاريف السيارة', s.car)}${chip('green', 'خصم فتحي من نصيبك', s.fathi)}${chip('purple', 'خصم بشير من الشركة', s.basheer)}
        ${chip('blue', 'نصيبك بعد الخصم', s.userShare)}${chip('purple', 'نصيب الشركة بعد الخصم', s.companyShare)}${chip('gold', 'صافي التشغيل قبل خصومات فتحي/بشير', s.operationalNet)}
      </div>
      <div class="section"><table>
        <thead><tr><th>التاريخ</th><th>الوقت</th><th>البيان</th><th>النوع</th><th>المبلغ</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" style="padding:22px;color:#7b6d53">لا توجد بيانات في هذه الفترة</td></tr>'}</tbody>
      </table></div>
      <div class="foot">حساب الصافي والأنصبة</div></div>`;
  }

  function printMonthly() {
    const key = viewedKey();
    const list = monthRecords(key);
    const paid = monthSettlements(key).reduce((t, x) => t + x.amount, 0);
    const name = fmtMonthIntl.format(state.viewed);
    let html = reportHtml('التقرير الشهري — ' + name, 'شهر ' + name, list);
    const s = calcSummary(list);
    html = html.replace('<div class="section">',
      `<div class="chips" style="padding-top:0">
        <div class="chip green"><div class="lbl">تم تسليمه للشركة</div><div class="val">${money(paid)}</div></div>
        <div class="chip purple"><div class="lbl">المتبقي للشركة</div><div class="val">${signedMoney(s.companyShare - paid)}</div></div>
        <div class="chip gold"><div class="lbl">عدد السجلات</div><div class="val">${fmtIntIntl.format(list.length)}</div></div>
      </div><div class="section">`);
    openPrintWindow('التقرير الشهري', html);
  }

  function printWeekly() {
    const { start, end } = weekBounds(new Date());
    const list = records.filter((r) => { const d = new Date(r.ts); return d >= start && d <= end; });
    openPrintWindow('التقرير الأسبوعي', reportHtml('التقرير الأسبوعي', 'من السبت إلى الجمعة — ' + fmtDateIntl.format(start) + ' — ' + fmtDateIntl.format(end), list));
  }

  function printRecord(id) {
    const r = records.find((x) => String(x.id) === String(id));
    if (!r) return;
    const inc = r.type === 'income';
    const color = inc ? '#2e7d32' : '#c62828';
    const html = `<div class="page" style="max-width:640px">
      <div class="head" style="background:${inc ? 'linear-gradient(135deg,#2e7d32,#43a047)' : 'linear-gradient(135deg,#c62828,#e53935)'};color:#fff;text-align:center">
        <div style="font-size:42px">${inc ? '💵' : '📤'}</div>
        <div class="title" style="color:#fff">${inc ? 'سند إيراد' : 'سند مصروف'}</div>
        <div class="sub" style="color:#fff;opacity:.85">رقم السجل: ${esc(String(r.id).split('.')[0])}</div>
      </div>
      <div class="section" style="padding-top:22px">
        <div style="border:2px solid ${color}33;background:${inc ? '#e8f5e9' : '#ffebee'};border-radius:16px;padding:18px;text-align:center;margin-bottom:16px">
          <div class="lbl">المبلغ</div>
          <div style="font-size:34px;font-weight:900;color:${color}">${money(r.amount)}</div>
          <div class="lbl">ريال سعودي</div>
        </div>
        <table>
          <tr><th style="width:35%">البيان</th><td class="t">${esc(recordTitle(r))}</td></tr>
          <tr><th>النوع</th><td class="t">${inc ? 'إيراد' : 'مصروف — ' + esc(r.expenseGroupLabel || '')}</td></tr>
          <tr><th>اليوم</th><td class="t">${fmtDayIntl.format(new Date(r.ts))}</td></tr>
          <tr><th>التاريخ</th><td class="t">${esc(r.date)}</td></tr>
          <tr><th>الوقت</th><td class="t">${esc(r.time)}</td></tr>
        </table>
      </div>
      <div class="foot">حساب الصافي والأنصبة — تاريخ الإصدار: ${fmtLongIntl.format(new Date())}</div></div>`;
    openPrintWindow('سجل المعاملة', html);
  }

  /* ================= النسخ الاحتياطي ================= */
  function exportBackup() {
    const data = { version: 1, app: 'hesab-safi', exportedAt: new Date().toISOString(), records, companySettlements: settlements, savedLocations: locations };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'hesab_backup_' + toDateInput(new Date()) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('📤 تم تصدير النسخة الاحتياطية');
  }

  function importBackup(file) {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || typeof data !== 'object' || !Array.isArray(data.records)) throw new Error('invalid');
        const ok = await confirmDialog('استيراد نسخة احتياطية',
          'سيتم استبدال البيانات الحالية ببيانات الملف (' + fmtIntIntl.format(data.records.length) + ' سجل). هل تريد المتابعة؟', 'استيراد');
        if (!ok) return;
        records = data.records.map(normalizeRecord);
        settlements = (Array.isArray(data.companySettlements) ? data.companySettlements : []).map(normalizeSettlement);
        locations = (Array.isArray(data.savedLocations) ? data.savedLocations : []).map((x) => String(x || '').trim()).filter(Boolean);
        saveRecords(); saveSettlements(); saveLocations();
        state.viewed = firstOfMonth(new Date());
        renderLocations(); refreshAll();
        toast('📥 تم استيراد النسخة الاحتياطية بنجاح');
      } catch (_) {
        toast('⚠️ ملف النسخة الاحتياطية غير صالح', true);
      }
    };
    reader.readAsText(file);
  }

  /* ================= أدوات عامة ================= */
  let toastTimer = null;
  function toast(msg, warn) {
    const t = $('toast');
    t.textContent = msg;
    t.style.background = warn ? 'linear-gradient(135deg,#e65100,#bf360c)' : '';
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function switchTab(tab) {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.page').forEach((p) => p.classList.toggle('active', p.id === 'page-' + tab));
    window.scrollTo({ top: 0 });
  }

  function changeMonth(delta) {
    const t = new Date(state.viewed.getFullYear(), state.viewed.getMonth() + delta, 1);
    if (t > firstOfMonth(new Date())) return;
    state.viewed = t;
    renderSummary();
  }

  /* ================= التثبيت (PWA) ================= */
  let deferredPrompt = null;
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isMobile = isIOS || /Android|Mobile/i.test(ua);
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  function updateInstallBanner() {
    // يظهر الزر في الجوال دائمًا (ما لم يكن التطبيق مثبتًا ومفتوحًا كتطبيق)، وفي الكمبيوتر عند توفر التثبيت
    const show = !isStandalone() && (isMobile || !!deferredPrompt);
    $('installBanner').classList.toggle('show', show);
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    updateInstallBanner();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    $('installBanner').classList.remove('show');
    toast('✅ تم تثبيت التطبيق على جهازك');
  });

  function showInstallSteps() {
    let steps;
    if (isIOS) {
      const safari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
      steps = safari ? [
        'اضغط زر المشاركة <b>⬆️</b> أسفل الشاشة في Safari.',
        'اختر <b>إضافة إلى الشاشة الرئيسية</b> ➕.',
        'اضغط <b>إضافة</b> — هتلاقي أيقونة الشاحنة على شاشة جوالك.'
      ] : [
        'آبل تسمح بالتثبيت على الآيفون من متصفح <b>Safari</b>.',
        'انسخ رابط الصفحة وافتحه في Safari.',
        'اضغط زر المشاركة ⬆️ ثم <b>إضافة إلى الشاشة الرئيسية</b>.'
      ];
    } else {
      steps = [
        'اضغط قائمة المتصفح <b>⋮</b> أعلى الشاشة.',
        'اختر <b>تثبيت التطبيق</b> أو <b>إضافة إلى الشاشة الرئيسية</b>.',
        'اضغط <b>تثبيت</b> — هتلاقي أيقونة الشاحنة على شاشة جوالك.'
      ];
    }
    $('installSteps').innerHTML = steps.map((t) => '<li>' + t + '</li>').join('');
    $('installOverlay').classList.add('show');
  }

  async function installApp() {
    if (deferredPrompt) {
      // تثبيت مباشر (أندرويد / كروم / إيدج / سامسونج)
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (choice && choice.outcome === 'accepted') $('installBanner').classList.remove('show');
      return;
    }
    if (isStandalone()) return toast('✅ التطبيق مثبت بالفعل');
    showInstallSteps();
  }

  /* ================= ربط الأحداث ================= */
  function bind() {
    document.querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
    $('monthPrev').addEventListener('click', () => changeMonth(-1));
    $('monthNext').addEventListener('click', () => changeMonth(1));
    $('modeIncome').addEventListener('click', () => setMode('income'));
    $('modeExpense').addEventListener('click', () => setMode('expense'));
    $('groups').addEventListener('click', (e) => { const b = e.target.closest('.group-btn'); if (b) selectGroup(b.dataset.g); });
    $('cats').addEventListener('click', (e) => { const b = e.target.closest('.cat-btn'); if (b) selectCat(b.dataset.cat); });
    $('addBtn').addEventListener('click', addEntry);
    $('amountInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') addEntry(); });
    $('amountInput').addEventListener('input', clearError);
    $('setAddBtn').addEventListener('click', addSettlement);
    $('locSaveBtn').addEventListener('click', saveLocation);
    $('locChips').addEventListener('click', (e) => {
      const t = e.target.closest('[data-loc]'), x = e.target.closest('[data-loc-del]');
      if (x) deleteLocation(+x.dataset.locDel);
      else if (t) $('locInput').value = locations[+t.dataset.loc] || '';
    });
    document.querySelectorAll('[data-now]').forEach((b) => b.addEventListener('click', () => setNow(b.dataset.now)));
    ['entry', 'set', 'edit'].forEach((p) => ['Date', 'Time'].forEach((s) => $(p + s).addEventListener('change', () => { touched[p] = true; updateDayName(p); })));

    $('btnMonthly').addEventListener('click', printMonthly);
    $('btnWeekly').addEventListener('click', printWeekly);
    $('btnClearVal').addEventListener('click', clearValue);
    $('btnResetAll').addEventListener('click', async () => {
      if (!(await confirmDialog('مسح جميع البيانات', 'سيتم حذف كل السجلات وعمليات تسليم الشركة والأماكن المحفوظة نهائيًا. ننصح بتصدير نسخة احتياطية أولاً.', 'مسح الكل'))) return;
      records = []; settlements = []; locations = [];
      saveRecords(); saveSettlements(); saveLocations();
      renderLocations(); refreshAll(); hideUndo();
      toast('🗑️ تم مسح جميع البيانات');
    });
    $('btnClearRecords').addEventListener('click', async () => {
      if (!records.length) return toast('لا توجد سجلات لمسحها', true);
      if (!(await confirmDialog('مسح كل السجلات', 'سيتم حذف جميع سجلات الدخل والمصاريف (' + fmtIntIntl.format(records.length) + ' سجل).', 'مسح الكل'))) return;
      const backup = records.slice();
      records = []; saveRecords(); refreshAll();
      showUndo('تم مسح كل السجلات', () => { records = backup; saveRecords(); refreshAll(); });
    });
    $('btnExport').addEventListener('click', exportBackup);
    $('btnImport').addEventListener('click', () => $('importFile').click());
    $('importFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) importBackup(f); e.target.value = ''; });

    $('historyList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'del') deleteRecord(b.dataset.id);
      else if (b.dataset.act === 'edit') openEditor('record', b.dataset.id);
      else if (b.dataset.act === 'pdf') printRecord(b.dataset.id);
    });
    $('setList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'del-set') deleteSettlement(b.dataset.id);
      else if (b.dataset.act === 'edit-set') openEditor('settlement', b.dataset.id);
    });
    $('editCancel').addEventListener('click', closeEditor);
    $('editSave').addEventListener('click', saveEditor);
    $('editOverlay').addEventListener('click', (e) => { if (e.target === $('editOverlay')) closeEditor(); });
    $('undoBtn').addEventListener('click', () => { const fn = undoFn; hideUndo(); if (fn) fn(); });
    $('installBanner').addEventListener('click', installApp);
    $('installClose').addEventListener('click', () => $('installOverlay').classList.remove('show'));
    $('installOverlay').addEventListener('click', (e) => { if (e.target === $('installOverlay')) $('installOverlay').classList.remove('show'); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeEditor(); $('confirmCancel').click(); $('installOverlay').classList.remove('show'); }
    });
  }

  /* ================= التشغيل ================= */
  function init() {
    $('year').textContent = new Date().getFullYear();
    sortByDate(records); sortByDate(settlements);
    bind();
    setNow('entry'); setNow('set');
    setMode('income');
    selectGroup('car');
    renderLocations();
    refreshAll();
    updateInstallBanner();
    // تسجيل الـ Service Worker فورًا (شرط أساسي ليظهر التثبيت المباشر)
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }
  init();
})();
