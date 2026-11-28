const CACHE_NAME = 'shendu-static-v9';
const PRECACHE_URLS = [
  './', './index.html', './app.html', './manifest.webmanifest',
  './assets/shendu-local-v2.js', './assets/index-DhvLZ3q1.css',
  './assets/rolldown-runtime-B0Z9INg1.js', './assets/radix-Bn0LLJaJ.js',
  './assets/polyfills.js', './icon-192.png', './icon-512.png',
  './icon-maskable-192.png', './icon-maskable-512.png', './backup.html'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// 本地数据库：IndexedDB。无需账号，数据不会上传到服务器。
const DB_NAME = 'shendu-local-data';
const STORE = 'kv';
let writeQueue = Promise.resolve();
const nowISO = () => new Date().toISOString();
const uid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);
const pad = n => String(n).padStart(2, '0');
const fmtDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => fmtDate(new Date());
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(key);
    req.onsuccess = () => { db.close(); resolve(req.result); };
    req.onerror = () => { db.close(); reject(req.error); };
  });
}
async function idbSet(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
function seedData() {
  const createdAt = nowISO();
  const schedule = [
    ['早餐','07:30','08:00','meal'], ['英语学习','08:00','09:30','study'],
    ['深度学习/工作','10:00','12:00','work'], ['午餐','12:00','12:45','meal'],
    ['午休','12:45','13:30','rest'], ['下午学习/工作','13:30','15:30','work'],
    ['健身运动','15:30','16:30','fitness'], ['拉伸放松','16:30','16:50','fitness'],
    ['自由时间','16:50','17:30','rest'], ['备菜做饭','17:30','18:30','meal'],
    ['晚餐 + 散步','18:30','19:30','meal'], ['洗澡洗漱','19:30','20:00','other'],
    ['阅读时间','20:00','22:00','hobby'], ['睡前放松','22:00','22:30','rest'],
    ['睡眠','22:30','07:00','sleep']
  ];
  const scheduleItems = schedule.map((x, i) => ({ id: uid(), templateId: 'default', title: x[0], startTime: x[1], endTime: x[2], category: x[3], sortOrder: i + 1, createdAt }));
  const weeklyPlanItems = [];
  for (let day = 0; day < 7; day++) for (const item of scheduleItems) weeklyPlanItems.push({ ...item, id: uid(), dayOfWeek: day });
  return {
    version: 2,
    scheduleTemplates: [{ id: 'default', name: '标准作息', isDefault: 1, createdAt, updatedAt: createdAt }],
    scheduleItems, weeklyPlanItems, dailyItems: [], plans: [], planTasks: [], planLogs: [], planMilestones: [],
    badHabits: [
      { id: uid(), name: '刷短视频', dailyLimit: 30, unit: '分钟', icon: '', sortOrder: 1, createdAt },
      { id: uid(), name: '看AI短剧', dailyLimit: 30, unit: '分钟', icon: '', sortOrder: 2, createdAt },
      { id: uid(), name: '刷社交媒体', dailyLimit: 45, unit: '分钟', icon: '', sortOrder: 3, createdAt },
      { id: uid(), name: '打游戏', dailyLimit: 60, unit: '分钟', icon: '', sortOrder: 4, createdAt }
    ],
    badHabitLogs: [], reviews: [],
    settings: { restDayOfWeek: 0, rest_days: [0], freeTimeMinutes: 120, free_time_minutes: 120, sleepGoalHours: 8, sleep_hours: 8, bedtime: '22:30', sleep_time: '22:30', wakeTime: '07:00', wake_time: '07:00', defaultTemplateId: 'default', theme: 'blueprint', themeMode: 'blueprint', notificationEnabled: 1, notifications_enabled: 1, streak_reset_date: '' },
    streakData: { currentStreak: 0, longestStreak: 0, lastCheckinDate: '', totalCheckins: 0 }
  };
}
async function loadData() {
  let data = await idbGet('data');
  if (!data) { data = seedData(); await idbSet('data', data); }
  return data;
}
async function readData() { await writeQueue; return loadData(); }
function mutateData(fn) {
  const operation = writeQueue.then(async () => {
    const data = await loadData();
    const result = await fn(data);
    await idbSet('data', data);
    return result;
  });
  writeQueue = operation.catch(() => {});
  return operation;
}
const sortSchedule = items => items.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0) || String(a.startTime || '99:99').localeCompare(String(b.startTime || '99:99')));
const isFree = i => typeof i.isFreeTime === 'boolean' ? i.isFreeTime : ['自由时间','休息','rest'].includes(i.category);
const itemView = i => ({ ...i, isCompleted: !!i.completed, status: i.completed ? 'completed' : 'pending', isFreeTime: isFree(i) });
function planView(data, p) {
  const tasks = data.planTasks.filter(x => x.planId === p.id);
  const logs = data.planLogs.filter(x => x.planId === p.id && x.completed);
  const totalTarget = Math.max(1, tasks.reduce((sum, task) => sum + (task.frequency === 'weekly' ? p.targetWeeks : p.targetWeeks * 7), 0));
  const dates = [...new Set(logs.map(x => x.date))].sort().reverse();
  let streakDays = 0;
  for (let i=0; i<366; i++) {
    const d = new Date(); d.setDate(d.getDate()-i);
    if (dates.includes(fmtDate(d))) streakDays++;
    else if (i > 0) break;
  }
  return { ...p, progress: Math.min(100, Math.round(logs.length / totalTarget * 100)), streakDays, totalCompleted: logs.length };
}
function updateStreak(data) {
  let current = 0;
  const reset = data.settings.streak_reset_date || '';
  for (let i = 0; i < 366; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const date = fmtDate(d);
    if (reset && date <= reset) break;
    const items = data.dailyItems.filter(x => x.date === date && !isFree(x));
    const complete = items.length > 0 && items.every(x => x.completed);
    if (complete) current++;
    else if (i > 0) break;
  }
  const dates = new Set(data.dailyItems.filter(x => x.completed).map(x => x.date));
  data.streakData.currentStreak = current;
  data.streakData.longestStreak = Math.max(data.streakData.longestStreak || 0, current);
  data.streakData.totalCheckins = dates.size;
}
function achievements(data) {
  const s = data.streakData;
  const scoredItems = data.dailyItems.filter(x => !isFree(x));
  const totalItems = scoredItems.length;
  const completionRate = totalItems ? Math.round(scoredItems.filter(x => x.completed).length / totalItems * 100) : 0;
  const plansCompleted = data.plans.filter(x => x.status === 'completed').length;
  const milestonesUnlocked = data.planMilestones.filter(x => x.completed).length;
  const list = [
    ['first_checkin','第一步','footprints',1,s.totalCheckins], ['streak_3','三日坚持','flame',3,s.longestStreak],
    ['streak_7','七日传说','zap',7,s.longestStreak], ['streak_30','月度战士','shield',30,s.longestStreak],
    ['checkin_50','半百达成','target',50,s.totalCheckins], ['checkin_100','百次俱乐部','medal',100,s.totalCheckins],
    ['plan_finisher','目标达成','flag',1,plansCompleted], ['milestone_hunter','里程碑猎手','trophy',5,milestonesUnlocked],
    ['perfect_day','完美一天','sparkles',1,s.totalCheckins > 0 ? 1 : 0], ['early_bird','早起的人','sunrise',7,0]
  ];
  return { achievements: list.map(([id,name,icon,target,current]) => ({ id, name, icon, target, current: Math.min(current,target), unlocked: current >= target })), currentStreak: s.currentStreak, longestStreak: s.longestStreak, totalCheckIns: s.totalCheckins, completionRate, plansCompleted, milestonesUnlocked };
}
function dailyPayload(data, date) {
  const items = sortSchedule(data.dailyItems.filter(x => x.date === date)).map(itemView);
  const scoredItems = items.filter(x => !isFree(x));
  const done = scoredItems.filter(x => x.completed).length;
  return { date, items, completionRate: scoredItems.length ? Math.round(done / scoredItems.length * 100) : 0, totalDays: scoredItems.length, completedDays: done, currentStreak: data.streakData.currentStreak, longestStreak: data.streakData.longestStreak };
}
function habitPayload(data, date) {
  return data.badHabits.sort((a,b) => (a.sortOrder||0)-(b.sortOrder||0)).map(h => {
    const log = data.badHabitLogs.find(x => x.habitId === h.id && x.date === date);
    return { ...h, dailyLimitMinutes: h.dailyLimit, todayDuration: log ? log.amount : 0, todayCount: log ? 1 : 0, todayLog: log || null };
  });
}
function settingsView(s) {
  return { ...s, restDayOfWeek: s.restDayOfWeek ?? s.rest_days?.[0] ?? 0, freeTimeMinutes: s.freeTimeMinutes ?? s.free_time_minutes ?? 120, sleepGoalHours: s.sleepGoalHours ?? s.sleep_hours ?? 8, bedtime: s.bedtime ?? s.sleep_time ?? '22:30', wakeTime: s.wakeTime ?? s.wake_time ?? '07:00', defaultTemplateId: s.defaultTemplateId || 'default', notificationEnabled: s.notificationEnabled ?? s.notifications_enabled ?? 1 };
}
const getBody = async request => { try { return await request.json(); } catch { return {}; } };
const match = (path, regex) => path.match(regex);

async function handleApi(request) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  const method = request.method.toUpperCase();
  const rawBody = ['POST','PATCH','PUT'].includes(method) ? await getBody(request) : {};
  const body = { ...rawBody };
  const fieldMap = { template_id: 'templateId', start_time: 'startTime', end_time: 'endTime', sort_order: 'sortOrder', day_of_week: 'dayOfWeek', target_weeks: 'targetWeeks', plan_id: 'planId', task_id: 'taskId', habit_id: 'habitId', target_count: 'targetCount', target_week: 'targetWeek', daily_limit: 'dailyLimit', is_default: 'isDefault', start_date: 'startDate' };
  for (const [from, to] of Object.entries(fieldMap)) if (body[from] !== undefined && body[to] === undefined) body[to] = body[from];
  let m;

  if (path === '/api/health') return json({ ok: true, storage: 'browser', time: nowISO() });
  if (path === '/api/export' && method === 'GET') return json(await readData());
  if (path === '/api/import' && method === 'POST') return mutateData(async data => { if (!body || !Array.isArray(body.dailyItems)) throw new Error('备份文件格式不正确'); Object.keys(data).forEach(k => delete data[k]); Object.assign(data, body); return { ok: true }; });
  if (path === '/api/casl-ability') return json({ rules: [], abilities: [] });

  if (path === '/api/settings' && method === 'GET') return json(settingsView((await readData()).settings));
  if (path === '/api/settings' && method === 'PATCH') return mutateData(data => {
    Object.assign(data.settings, body);
    if (body.restDayOfWeek !== undefined) data.settings.rest_days = [body.restDayOfWeek];
    if (body.freeTimeMinutes !== undefined) data.settings.free_time_minutes = body.freeTimeMinutes;
    if (body.sleepGoalHours !== undefined) data.settings.sleep_hours = body.sleepGoalHours;
    if (body.bedtime !== undefined) data.settings.sleep_time = body.bedtime;
    if (body.wakeTime !== undefined) data.settings.wake_time = body.wakeTime;
    if (body.notificationEnabled !== undefined) data.settings.notifications_enabled = body.notificationEnabled ? 1 : 0;
    if (body.defaultTemplateId) data.scheduleTemplates.forEach(x => x.isDefault = x.id === body.defaultTemplateId ? 1 : 0);
    return { ok: true };
  });

  if (path === '/api/schedule/templates' && method === 'GET') return json((await readData()).scheduleTemplates);
  if (path === '/api/schedule/templates' && method === 'POST') return mutateData(data => { const id = uid(); if (body.isDefault || body.is_default) data.scheduleTemplates.forEach(x => x.isDefault = 0); const row = { id, name: body.name || '新模板', isDefault: (body.isDefault || body.is_default) ? 1 : 0, createdAt: nowISO(), updatedAt: nowISO() }; data.scheduleTemplates.push(row); return row; });
  if ((m = match(path, /^\/api\/schedule\/templates\/([^/]+)\/default$/)) && method === 'POST') return mutateData(data => { data.scheduleTemplates.forEach(x => x.isDefault = x.id === m[1] ? 1 : 0); return { ok: true }; });
  if ((m = match(path, /^\/api\/schedule\/templates\/([^/]+)$/))) {
    if (method === 'GET') { const data = await readData(); const tpl = data.scheduleTemplates.find(x => x.id === m[1]); return tpl ? json({ ...tpl, items: sortSchedule(data.scheduleItems.filter(x => x.templateId === tpl.id)).map(itemView) }) : json({ error: 'not found' }, 404); }
    if (method === 'PATCH') return mutateData(data => { const tpl = data.scheduleTemplates.find(x => x.id === m[1]); if (!tpl) return { error: 'not found' }; if (body.name !== undefined) tpl.name = body.name; if (body.isDefault !== undefined || body.is_default !== undefined) { data.scheduleTemplates.forEach(x => x.isDefault = 0); tpl.isDefault = 1; } tpl.updatedAt = nowISO(); return { ok: true }; });
    if (method === 'DELETE') return mutateData(data => { data.scheduleTemplates = data.scheduleTemplates.filter(x => x.id !== m[1]); data.scheduleItems = data.scheduleItems.filter(x => x.templateId !== m[1]); return { ok: true }; });
  }

  if (path === '/api/schedule/items' && method === 'GET') { const data = await readData(); const tid = url.searchParams.get('template_id') || url.searchParams.get('templateId'); return json(sortSchedule(data.scheduleItems.filter(x => !tid || x.templateId === tid)).map(itemView)); }
  if (path === '/api/schedule/items' && method === 'POST') return mutateData(data => { const row = { id: uid(), templateId: body.templateId || body.template_id || 'default', title: body.title, startTime: body.startTime || body.start_time, endTime: body.endTime || body.end_time, category: body.category || 'other', sortOrder: body.sortOrder ?? body.sort_order ?? 0, createdAt: nowISO() }; data.scheduleItems.push(row); return row; });
  if ((m = match(path, /^\/api\/schedule\/items\/([^/]+)$/))) return mutateData(data => { const index = data.scheduleItems.findIndex(x => x.id === m[1]); if (index < 0) return { error: 'not found' }; if (method === 'DELETE') data.scheduleItems.splice(index, 1); else Object.assign(data.scheduleItems[index], body); return { ok: true }; });

  if (path === '/api/daily' && method === 'GET') { const data = await readData(); return json(dailyPayload(data, url.searchParams.get('date') || today())); }
  if (path === '/api/daily/generate' && method === 'POST') return mutateData(data => { const date = body.date || today(); const dow = new Date(date + 'T12:00:00').getDay(); let source = data.weeklyPlanItems.filter(x => x.dayOfWeek === dow); if (!source.length) { const tpl = data.scheduleTemplates.find(x => x.isDefault) || data.scheduleTemplates[0]; source = tpl ? data.scheduleItems.filter(x => x.templateId === tpl.id) : []; } for (const item of source) if (!data.dailyItems.some(x => x.date === date && x.title === item.title && x.startTime === item.startTime)) data.dailyItems.push({ id: uid(), date, title: item.title, startTime: item.startTime, endTime: item.endTime, category: item.category, completed: 0, completedAt: null, sortOrder: item.sortOrder, source: 'weekly', createdAt: nowISO() }); return dailyPayload(data, date); });
  if (path === '/api/daily/items' && method === 'POST') return mutateData(data => { const row = { id: uid(), date: body.date || today(), title: body.title, startTime: body.startTime || body.start_time || '', endTime: body.endTime || body.end_time || '', category: body.category || 'other', completed: 0, completedAt: null, sortOrder: body.sortOrder ?? body.sort_order ?? 0, source: 'manual', createdAt: nowISO() }; data.dailyItems.push(row); return row; });
  if ((m = match(path, /^\/api\/daily\/items\/([^/]+)\/toggle$/)) && method === 'POST') return mutateData(data => { const item = data.dailyItems.find(x => x.id === m[1]); if (!item) return { error: 'not found' }; item.completed = item.completed ? 0 : 1; item.completedAt = item.completed ? nowISO() : null; updateStreak(data); return { ok: true, completed: item.completed }; });
  if ((m = match(path, /^\/api\/daily\/items\/([^/]+)$/))) return mutateData(data => { const index = data.dailyItems.findIndex(x => x.id === m[1]); if (index < 0) return { error: 'not found' }; if (method === 'DELETE') data.dailyItems.splice(index, 1); else { Object.assign(data.dailyItems[index], body); if (body.start_time) data.dailyItems[index].startTime = body.start_time; if (body.end_time) data.dailyItems[index].endTime = body.end_time; updateStreak(data); } return { ok: true }; });
  if (path === '/api/daily/stats/weekly' && method === 'GET') { const data = await readData(); const now = new Date(); const monday = new Date(now); const dow = now.getDay(); monday.setDate(now.getDate() - (dow === 0 ? 6 : dow - 1)); const days = []; for (let i=0;i<7;i++) { const d = new Date(monday); d.setDate(monday.getDate()+i); const date = fmtDate(d); const items = data.dailyItems.filter(x => x.date === date && !isFree(x)); const done = items.filter(x => x.completed).length; days.push({ date, total: items.length, done, rate: items.length ? Math.round(done/items.length*100) : 0, completionRate: items.length ? Math.round(done/items.length*100) : 0 }); } return json({ days, dailyStats: days }); }
  if (path === '/api/daily/achievements' && method === 'GET') { const data = await readData(); updateStreak(data); return json(achievements(data)); }
  if (path === '/api/daily/calendar/month' && method === 'GET') {
    const data = await readData();
    const year = +(url.searchParams.get('year') || new Date().getFullYear());
    const month = +(url.searchParams.get('month') || new Date().getMonth()+1);
    const rest = data.settings.restDayOfWeek !== undefined ? [data.settings.restDayOfWeek] : (data.settings.rest_days || [0]);
    const count = new Date(year, month, 0).getDate();
    const days = [];
    for (let day = 1; day <= count; day++) {
      const date = `${year}-${pad(month)}-${pad(day)}`;
      const daily = data.dailyItems.filter(x => x.date === date && !isFree(x));
      const weekly = data.weeklyPlanItems.filter(x => x.dayOfWeek === new Date(date+'T12:00:00').getDay() && !isFree(x));
      const items = daily.length ? daily : weekly;
      const completedItems = daily.filter(x => x.completed).length;
      const totalItems = items.length;
      days.push({ date, hasSchedule: totalItems > 0, totalItems, completedItems, total: totalItems, done: completedItems, completionRate: totalItems ? Math.round(completedItems/totalItems*100) : 0, allDone: totalItems > 0 && completedItems === totalItems, isRestDay: rest.includes(new Date(date+'T12:00:00').getDay()), hasReview: data.reviews.some(x => x.date === date) });
    }
    const currentDate = today();
    const elapsedDays = days.filter(x => x.date <= currentDate && x.hasSchedule && !x.isRestDay);
    let monthStreak = 0, running = 0;
    for (const day of days) { if (day.allDone) { running++; monthStreak = Math.max(monthStreak, running); } else running = 0; }
    return json({ year, month, days, totalDays: elapsedDays.length, completedDays: elapsedDays.filter(x => x.allDone).length, monthStreak });
  }
  if (path === '/api/daily/debt-summary' && method === 'GET') { const data = await readData(); const date = url.searchParams.get('date') || today(); const d = new Date(date+'T12:00:00'); d.setDate(d.getDate()-1); const yesterday = fmtDate(d); return json({ date: yesterday, incomplete: data.dailyItems.filter(x => x.date === yesterday && !x.completed).length }); }
  if (path === '/api/daily/streak/reset' && method === 'POST') return mutateData(data => { const previousStreak = data.streakData.currentStreak || 0; data.streakData.currentStreak = 0; data.streakData.lastCheckinDate = today(); data.settings.streak_reset_date = today(); return { ok: true, previousStreak }; });

  if (path === '/api/weekly-plan' && method === 'GET') { const data = await readData(); return json({ id: 'default', items: data.weeklyPlanItems.map(itemView) }); }
  if (path === '/api/weekly-plan/copy-day-to-day' && method === 'POST') return mutateData(data => {
    const from = body.fromDay ?? body.from_day, to = body.toDay ?? body.to_day;
    const source = data.weeklyPlanItems.filter(x => x.dayOfWeek === from);
    data.weeklyPlanItems = data.weeklyPlanItems.filter(x => x.dayOfWeek !== to);
    for (const item of source) data.weeklyPlanItems.push({ ...item, id: uid(), dayOfWeek: to, createdAt: nowISO() });
    return { ok: true };
  });
  if (path === '/api/weekly-plan/copy-day-to-weekdays' && method === 'POST') return mutateData(data => {
    const from = body.fromDay ?? body.from_day;
    const source = data.weeklyPlanItems.filter(x => x.dayOfWeek === from);
    const targets = [1,2,3,4,5].filter(x => x !== from);
    data.weeklyPlanItems = data.weeklyPlanItems.filter(x => !targets.includes(x.dayOfWeek));
    for (const day of targets) for (const item of source) data.weeklyPlanItems.push({ ...item, id: uid(), dayOfWeek: day, createdAt: nowISO() });
    return { ok: true };
  });
  if (path === '/api/weekly-plan/apply-template-to-day' && method === 'POST') return mutateData(data => {
    const day = body.dayOfWeek ?? body.day_of_week;
    const source = data.scheduleItems.filter(x => x.templateId === body.templateId);
    if (!source.length) throw new Error('模板为空或不存在');
    data.weeklyPlanItems = data.weeklyPlanItems.filter(x => x.dayOfWeek !== day);
    for (const item of source) data.weeklyPlanItems.push({ ...item, id: uid(), dayOfWeek: day, createdAt: nowISO() });
    return { ok: true };
  });
  if (path === '/api/weekly-plan/apply-to-today' && method === 'POST') return mutateData(data => {
    const date = url.searchParams.get('date') || body.date || today();
    const day = new Date(date+'T12:00:00').getDay();
    const source = data.weeklyPlanItems.filter(x => x.dayOfWeek === day);
    data.dailyItems = data.dailyItems.filter(x => x.date !== date);
    for (const item of source) data.dailyItems.push({ id: uid(), date, title: item.title, startTime: item.startTime || '', endTime: item.endTime || '', category: item.category || 'other', isFreeTime: isFree(item), completed: 0, completedAt: null, sortOrder: item.sortOrder || 0, source: 'weekly', createdAt: nowISO() });
    return { ok: true };
  });
  if (path === '/api/weekly-plan/save-daily-to-weekly' && method === 'POST') return mutateData(data => {
    const date = body.date || today(), day = body.dayOfWeek ?? body.day_of_week;
    const source = data.dailyItems.filter(x => x.date === date);
    data.weeklyPlanItems = data.weeklyPlanItems.filter(x => x.dayOfWeek !== day);
    for (const item of source) data.weeklyPlanItems.push({ id: uid(), dayOfWeek: day, title: item.title, startTime: item.startTime || '', endTime: item.endTime || '', category: item.category || 'other', isFreeTime: isFree(item), sortOrder: item.sortOrder || 0, createdAt: nowISO() });
    return { ok: true };
  });
  if (path === '/api/weekly-plan/ensure-default' && method === 'POST') return mutateData(data => {
    if (!data.weeklyPlanItems.length) for (let day=0; day<7; day++) for (const item of data.scheduleItems) data.weeklyPlanItems.push({ ...item, id: uid(), dayOfWeek: day });
    return { id: 'default', items: data.weeklyPlanItems.map(itemView) };
  });
  if (path === '/api/weekly-plan/items' && method === 'POST') return mutateData(data => { const row = { id: uid(), dayOfWeek: body.dayOfWeek ?? body.day_of_week ?? 1, title: body.title, startTime: body.startTime || body.start_time || '', endTime: body.endTime || body.end_time || '', category: body.category || 'other', sortOrder: body.sortOrder ?? body.sort_order ?? 0, createdAt: nowISO() }; data.weeklyPlanItems.push(row); return row; });
  if ((m = match(path, /^\/api\/weekly-plan\/items\/([^/]+)$/))) { if (method === 'GET') { const data = await readData(); return json(itemView(data.weeklyPlanItems.find(x => x.id === m[1]) || {})); } return mutateData(data => { const index = data.weeklyPlanItems.findIndex(x => x.id === m[1]); if (index < 0) return { error: 'not found' }; if (method === 'DELETE') data.weeklyPlanItems.splice(index,1); else Object.assign(data.weeklyPlanItems[index], body); return { ok: true }; }); }

  if (path === '/api/plans' && method === 'GET') { const data = await readData(); return json({ items: data.plans.map(p => planView(data, p)) }); }
  if (path === '/api/plans' && method === 'POST') return mutateData(data => {
    const row = { id: uid(), name: body.name, description: body.description || '', targetWeeks: body.targetWeeks ?? body.target_weeks ?? 12, status: 'active', startDate: body.startDate || body.start_date || today(), createdAt: nowISO(), updatedAt: nowISO() };
    data.plans.push(row);
    for (const [index, task] of (body.tasks || []).entries()) data.planTasks.push({ id: uid(), planId: row.id, title: task.title, durationMinutes: task.durationMinutes || 0, targetCount: task.targetCount ?? task.target_count ?? 1, unit: task.unit || '次', frequency: task.frequency || 'daily', weekdayMask: task.weekdayMask || 0, sortOrder: index, createdAt: nowISO() });
    for (const [index, milestone] of (body.milestones || []).entries()) data.planMilestones.push({ id: uid(), planId: row.id, title: milestone.title || milestone.name, name: milestone.name || milestone.title, targetDay: milestone.targetDay || 0, targetWeek: milestone.targetWeek || 0, completed: 0, completedAt: null, sortOrder: index });
    return row;
  });
  if (path === '/api/plans/today' && method === 'GET') { const data = await readData(); const date = url.searchParams.get('date') || today(); return json(data.plans.filter(x => x.status === 'active').map(p => ({ ...p, tasks: data.planTasks.filter(x => x.planId === p.id), todayLogs: data.planLogs.filter(x => x.planId === p.id && x.date === date) }))); }
  if (path === '/api/plans/add-to-daily' && method === 'POST') return mutateData(data => { const date = body.date || today(); const plan = data.plans.find(x => x.id === (body.planId || body.plan_id)); if (!plan) return { error: 'not found' }; for (const task of data.planTasks.filter(x => x.planId === plan.id)) data.dailyItems.push({ id: uid(), date, title: `[${plan.name}] ${task.title}`, startTime: '', endTime: '', category: '计划', completed: 0, completedAt: null, sortOrder: 99, source: 'plan', createdAt: nowISO() }); return { ok: true }; });
  if (path === '/api/plans/tasks' && method === 'POST') return mutateData(data => { const row = { id: uid(), planId: body.planId || body.plan_id, title: body.title, targetCount: body.targetCount ?? body.target_count ?? 1, durationMinutes: body.durationMinutes || 0, weekdayMask: body.weekdayMask || 0, unit: body.unit || '次', frequency: body.frequency || 'daily', sortOrder: body.sortOrder ?? body.sort_order ?? 0, createdAt: nowISO() }; data.planTasks.push(row); return row; });
  if ((m = match(path, /^\/api\/plans\/tasks\/([^/]+)$/))) return mutateData(data => { const index = data.planTasks.findIndex(x => x.id === m[1]); if (index < 0) return { error: 'not found' }; if (method === 'DELETE') data.planTasks.splice(index,1); else Object.assign(data.planTasks[index], body); return { ok: true }; });
  if (path === '/api/plans/logs/toggle' && method === 'POST') return mutateData(data => { const taskId = body.taskId || body.task_id; const date = body.date || today(); const task = data.planTasks.find(x => x.id === taskId); if (!task) return { error: 'not found' }; let log = data.planLogs.find(x => x.taskId === taskId && x.date === date); if (log) { log.completed = log.completed ? 0 : 1; log.completedAt = log.completed ? nowISO() : null; } else { log = { id: uid(), planId: task.planId, taskId, date, completed: 1, completedAt: nowISO(), note: '', createdAt: nowISO() }; data.planLogs.push(log); } return { ok: true, completed: log.completed }; });
  if (path === '/api/plans/logs' && method === 'POST') return mutateData(data => { const row = { id: uid(), planId: body.planId || body.plan_id, taskId: body.taskId || body.task_id, date: body.date || today(), completed: 1, completedAt: nowISO(), note: body.note || '', createdAt: nowISO() }; data.planLogs.push(row); return row; });
  if ((m = match(path, /^\/api\/plans\/logs\/([^/]+)$/)) && method === 'DELETE') return mutateData(data => { data.planLogs = data.planLogs.filter(x => x.id !== m[1]); return { ok: true }; });
  if (path === '/api/plans/milestones' && method === 'POST') return mutateData(data => { const row = { id: uid(), planId: body.planId || body.plan_id, title: body.title || body.name, name: body.name || body.title, targetDay: body.targetDay || 0, targetWeek: body.targetWeek ?? body.target_week, completed: 0, completedAt: null, sortOrder: body.sortOrder ?? body.sort_order ?? 0 }; data.planMilestones.push(row); return row; });
  if ((m = match(path, /^\/api\/plans\/milestones\/([^/]+)$/))) return mutateData(data => { const index = data.planMilestones.findIndex(x => x.id === m[1]); if (index < 0) return { error: 'not found' }; if (method === 'DELETE') data.planMilestones.splice(index,1); else { Object.assign(data.planMilestones[index], body); if (body.completed) data.planMilestones[index].completedAt = nowISO(); } return { ok: true }; });
  if ((m = match(path, /^\/api\/plans\/([^/]+)$/))) { if (method === 'GET') { const data = await readData(); const plan = data.plans.find(x => x.id === m[1]); return plan ? json({ ...planView(data, plan), tasks: data.planTasks.filter(x => x.planId === plan.id), milestones: data.planMilestones.filter(x => x.planId === plan.id), logs: data.planLogs.filter(x => x.planId === plan.id) }) : json({ error: 'not found' },404); } return mutateData(data => { const index = data.plans.findIndex(x => x.id === m[1]); if (index < 0) return { error: 'not found' }; if (method === 'DELETE') data.plans.splice(index,1); else { Object.assign(data.plans[index], body, { updatedAt: nowISO() }); } return { ok: true }; }); }

  if (path === '/api/bad-habits' && method === 'GET') { const data = await readData(); return json(habitPayload(data, url.searchParams.get('date') || today())); }
  if (path === '/api/bad-habits' && method === 'POST') return mutateData(data => { const limit = body.dailyLimitMinutes ?? body.dailyLimit ?? body.daily_limit ?? 30; const row = { id: uid(), name: body.name, dailyLimit: limit, unit: body.unit || '分钟', icon: body.icon || '', sortOrder: body.sortOrder ?? body.sort_order ?? 0, createdAt: nowISO() }; data.badHabits.push(row); return row; });
  if (path === '/api/bad-habits/logs' && method === 'GET') { const data = await readData(); const date = url.searchParams.get('date') || today(); return json(data.badHabitLogs.filter(x => x.date === date)); }
  if (path === '/api/bad-habits/logs' && method === 'POST') return mutateData(data => { const habitId = body.habitId || body.habit_id; const date = body.date || today(); let log = data.badHabitLogs.find(x => x.habitId === habitId && x.date === date); if (log) Object.assign(log, body, { habitId, date }); else { log = { id: uid(), habitId, date, amount: body.amount || 0, note: body.note || '', createdAt: nowISO() }; data.badHabitLogs.push(log); } return log; });
  if ((m = match(path, /^\/api\/bad-habits\/logs\/([^/]+)$/)) && method === 'DELETE') return mutateData(data => { data.badHabitLogs = data.badHabitLogs.filter(x => x.id !== m[1]); return { ok: true }; });
  if ((m = match(path, /^\/api\/bad-habits\/([^/]+)$/))) return mutateData(data => { const index = data.badHabits.findIndex(x => x.id === m[1]); if (index < 0) return { error: 'not found' }; if (method === 'DELETE') data.badHabits.splice(index,1); else { const patch = { ...body }; if (body.dailyLimitMinutes !== undefined) patch.dailyLimit = body.dailyLimitMinutes; Object.assign(data.badHabits[index], patch); } return { ok: true }; });

  if (path === '/api/review' && method === 'GET') { const data = await readData(); const date = url.searchParams.get('date') || today(); return json(data.reviews.find(x => x.date === date) || { date, content: '', mood: 'normal' }); }
  if (path === '/api/review' && method === 'POST') return mutateData(data => { const date = body.date || today(); let review = data.reviews.find(x => x.date === date); if (review) Object.assign(review, body); else { review = { id: uid(), date, content: body.content || '', mood: body.mood || 'normal', createdAt: nowISO() }; data.reviews.push(review); } return review; });

  return json({ error: 'API not found', path }, 404);
}

function platformStub(path) {
  if (!path.includes('__runtime__') && !path.includes('/spark/') && !path.includes('/observability/') && !path.includes('/api/sdk_innerapi/')) return null;
  if (path.includes('get_published')) return json({ code: 0, status_code: 0, data: { app_info: { show_badge: false, app_name: '慎独', app_avatar: '', app_description: '自律监督 · 人生时间管理系统' } } });
  if (path.includes('current_server_timestamp')) return json({ code: 0, data: Date.now(), timestamp: Date.now() });
  if (path.includes('user_info') || path.includes('login/user')) return json({ code: 0, data: { userID: 'local', name: '诺兰', userName: '诺兰', avatar: '' } });
  if (path.includes('list_users') || path.includes('roles') || path.includes('user-points')) return json({ code: 0, data: [] });
  return json({ code: 0, data: {} });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) { event.respondWith(handleApi(request).then(result => result instanceof Response ? result : json(result)).catch(error => json({ error: error.message || '本地数据处理失败' }, 500))); return; }
  const stub = platformStub(url.pathname);
  if (stub) { event.respondWith(stub); return; }
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => { if (response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(c => c.put('./index.html', copy)); } return response; }).catch(() => caches.match('./index.html')));
    return;
  }
  if (url.pathname.endsWith('.js')) {
    event.respondWith(fetch(request).then(response => { if (response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(c => c.put(request, copy)); } return response; }).catch(() => caches.match(request)));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => { if (response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(c => c.put(request, copy)); } return response; })));
});
