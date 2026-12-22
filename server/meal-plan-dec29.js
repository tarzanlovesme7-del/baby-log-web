'use strict';

// One-time correction for this household's consecutive December 29 meal block.
// Repoint planned portions only. Renaming the old cube would change history and stock.
const oldNames = ['애호박양파연어죽', '애호박양파연어퀴노아죽'];
const newName = '무애호박양파흰살생선퀴노아죽';
const key = 'dec29WhiteFish2026';
const name = row => (row.ko || '').replace(/\s/g, '');

function correctPlan(data) {
  if (data[key] || !data.weanPlan || !data.weanRaw?.length || !data.weanIngs?.length) return;
  const ings = data.weanIngs;
  const oldIds = new Set(ings.filter(x => oldNames.includes(name(x))).map(x => x.id));
  if (!oldIds.size) return;
  const plan = { ...data.weanPlan };
  const changes = [];
  for (const date of ['2026-12-29', '2026-12-30', '2026-12-31']) {
    const meals = plan[date]?.meals;
    if (!Array.isArray(meals)) break;
    const matches = meals.filter(m => ['점심', 'Trưa', 'Bữa trưa'].includes(m.name?.trim()) && m.base?.some(b => oldIds.has(b.ing)));
    if (!matches.length) break;
    if (matches.length !== 1) return;
    const meal = matches[0];
    const source = meal.base.find(b => oldIds.has(b.ing)).ing;
    if (changes.length && source !== changes[0].source) break;
    changes.push({ date, source, meal });
  }
  if (!changes.length) return;
  const original = ings.find(x => x.id === changes[0].source);
  const raw = data.weanRaw.slice();
  const ingredients = [
    ['무', 'củ cải trắng', 'radish'], ['애호박', 'bí ngòi', 'zucchini'],
    ['양파', 'hành tây', 'onion'], ['흰살생선', 'cá thịt trắng', 'fish']
  ];
  if (!(original.raw || []).some(id => raw.some(x => x.id === id && name(x) === '퀴노아'))) {
    ingredients.push(['퀴노아', 'hạt diêm mạch', 'quinoa']);
  }
  const parts = [];
  for (const [ko, vi, id] of ingredients) {
    let item = raw.find(x => name(x) === ko);
    if (!item) {
      const rawId = raw.some(x => x.id === id) || ings.some(x => x.id === id && name(x) !== ko) ? 'r_dec29_' + id : id;
      if (raw.some(x => x.id === rawId) || ings.some(x => x.id === rawId && name(x) !== ko)) return;
      item = { id:rawId, ko, vi, cat:id === 'fish' ? 'protein' : id === 'quinoa' ? 'grain' : 'veg',
        unit:'g', always:null, allergen:id === 'fish' };
      raw.push(item);
    }
    parts.push(item.id);
  }
  // Retain any grain base already specified for this recipe.
  for (const id of original.raw || []) {
    if (raw.some(x => x.id === id && (x.cat === 'grain' || name(x) === '퀴노아')) && !parts.includes(id)) parts.push(id);
  }
  if (parts.length > 8) return;
  const existing = ings.find(x => name(x) === newName && x.isBase &&
    x.raw?.length === parts.length && parts.every(id => x.raw.includes(id)));
  const target = existing || { id:'i_dec29_whitefish', ko:newName,
    vi:'Cháo quinoa cá trắng, củ cải, bí, hành', raw:parts, isBase:true,
    unit:'g', cubeG:original.cubeG || changes[0].meal.base.find(b => b.ing === original.id).g };
  if (!existing && ings.some(x => x.id === target.id)) return;
  for (const { date, source, meal } of changes) {
    const base = meal.base.map(b => b.ing === source ? { ...b, ing:target.id } : b);
    const replacement = { ...meal, base };
    if (oldNames.includes(meal.mixLabel?.replace(/\s/g, ''))) replacement.mixLabel = newName;
    plan[date] = { ...plan[date], meals:plan[date].meals.map(m => m === meal ? replacement : m) };
  }
  return { ...data, weanPlan:plan, weanRaw:raw, weanIngs:existing ? ings : [...ings, target],
    [key]:{ from:original.id, to:target.id, dates:changes.map(x => x.date) } };
}

async function run(db, now = Date.now()) {
  if (now >= Date.parse('2026-12-29T00:00:00+07:00')) return;
  for (let retry = 0; retry < 4; retry++) {
    const { data, version } = await db.getState();
    const next = correctPlan(data);
    if (!next) return;
    if (await db.saveState(next, version)) {
      console.log('[meal-plan] Dec 29 correction applied to %d days', next[key].dates.length);
      return;
    }
  }
  throw new Error('Concurrent meal plan changes');
}

module.exports = { run, correctPlan };
