const $ = id => document.getElementById(id);

// Кнопки оценки 1–10
document.querySelectorAll('.scale').forEach(box => {
  for (let n = 1; n <= 10; n++) {
    box.insertAdjacentHTML('beforeend',
      `<label><input type="radio" name="${box.dataset.name}" value="${n}"><span>${n}</span></label>`);
  }
});

// Данные хранятся в этом браузере
let data = {};
try { data = JSON.parse(localStorage.getItem('cortex')) || {}; } catch (e) {}
data.days ||= {};     // дела по датам
data.results ||= {};  // вечерние оценки по датам

function save() {
  try { localStorage.setItem('cortex', JSON.stringify(data)); } catch (e) {}
}

// Дата: offset = 0 сегодня, -1 вчера
function dateKey(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const tasksFor = key => data.days[key] || [];
const checked = name => document.querySelector(`input[name="${name}"]:checked`)?.value;

function show(id) {
  document.querySelectorAll('section').forEach(s => s.hidden = s.id !== id);
  document.querySelectorAll('.error').forEach(e => e.textContent = '');
  window.scrollTo(0, 0);
}

document.querySelectorAll('[data-go]').forEach(button => {
  button.addEventListener('click', () => { render(); show(button.dataset.go); });
});

// Первый вход
$('begin').addEventListener('click', () => {
  const score = checked('base');
  if (!score) {
    document.querySelector('#start .error').textContent = 'Выбери оценку от 1 до 10';
    return;
  }
  data.base = Number(score);
  data.start = dateKey();
  save();
  render();
  show('today');
});

// Экран «Неделя»
const average = list => list.length ? list.reduce((sum, r) => sum + r.score, 0) / list.length : null;
const format = n => n === null ? '—' : n.toLocaleString('ru-RU', { maximumFractionDigits: 1 });

function renderWeek(day) {
  const week = [];
  $('chart').textContent = '';
  for (let i = 0; i < 7; i++) {
    const d = new Date(data.start || dateKey());
    d.setUTCDate(d.getUTCDate() + i);
    const result = data.results[d.toISOString().slice(0, 10)];
    if (result) week.push(result);
    const column = document.createElement('div');
    column.innerHTML = '<span></span><i></i><small></small>';
    column.querySelector('span').textContent = result ? result.score : '';
    column.querySelector('i').style.height = `${result ? result.score * 10 : 100}px`;
    column.querySelector('i').className = !result ? 'none' : result.help === 'none' ? 'without' : '';
    column.querySelector('small').textContent = i + 1;
    $('chart').append(column);
  }

  const used = week.filter(r => r.help !== 'none');
  const withList = average(used);
  const without = average(week.filter(r => r.help === 'none'));
  const count = help => week.filter(r => r.help === help).length;
  $('compare').textContent = `${format(data.base ?? null)} → ${format(withList)}`;
  $('details').textContent = `Без списка в среднем: ${format(without)}. Помог ли список: да ${count('yes')}, частично ${count('partly')}, нет ${count('no')}.`;

  const finished = day > 7 || (day === 7 && data.results[dateKey()]);
  $('verdict').textContent =
    !finished ? 'Вывод появится после оценки 7-го дня.' :
    used.length < 3 ? 'Мало данных для вывода: нужно хотя бы 3 оценённых дня со списком.' :
    withList - data.base >= 0.5 ? 'Похоже, список тебе помогает. Гипотеза подтвердилась.' :
    'За эту неделю гипотеза не подтвердилась: заметного роста нет.';
}

// Экран «Сегодня»
function render() {
  const key = dateKey();
  const tasks = tasksFor(key);
  $('list').textContent = '';
  tasks.forEach((task, i) => {
    const li = document.createElement('li');
    li.innerHTML = '<label><input type="checkbox"><span></span></label><button aria-label="Удалить">×</button>';
    li.querySelector('span').textContent = task.text;
    const box = li.querySelector('input');
    box.checked = task.done;
    box.addEventListener('change', () => { task.done = box.checked; save(); });
    li.querySelector('button').addEventListener('click', () => { tasks.splice(i, 1); save(); render(); });
    $('list').append(li);
  });
  $('empty').hidden = tasks.length > 0;

  // День эксперимента
  const day = data.start ? Math.round((Date.parse(key) - Date.parse(data.start)) / 86400000) + 1 : 1;
  $('day-count').textContent = day > 7 ? '7 дней пройдено, итог готов' : `День ${day} из 7`;
  $('progress').style.width = `${Math.min(day, 7) / 7 * 100}%`;

  $('rate').hidden = day > 7;
  $('results').classList.toggle('ready', day > 7 || (day === 7 && Boolean(data.results[key])));
  renderWeek(day);

  // Невыполненные вчерашние дела
  const left = tasksFor(dateKey(-1)).filter(t => !t.done && !t.moved);
  $('carry').hidden = left.length === 0;
  $('carry-list').textContent = '';
  left.forEach(task => {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><button class="move">На сегодня</button>';
    li.querySelector('span').textContent = task.text;
    li.querySelector('button').addEventListener('click', () => {
      task.moved = true;
      (data.days[key] ||= []).push({ text: task.text, done: false });
      save();
      render();
    });
    $('carry-list').append(li);
  });
  $('rate').textContent = data.results[key] ? 'Изменить оценку' : 'Оценить день';
  const yesterday = dateKey(-1);
  $('rate-yesterday').hidden = !data.start || yesterday < data.start || Boolean(data.results[yesterday]);
}

function addTask() {
  const text = $('new').value.trim();
  if (!text) return;
  (data.days[dateKey()] ||= []).push({ text, done: false });
  $('new').value = '';
  save();
  render();
}

$('add').addEventListener('click', addTask);
$('new').addEventListener('keydown', e => { if (e.key === 'Enter') addTask(); });

// Вечерняя оценка
let rating; // дата, которую оцениваем

function openEvening(key) {
  rating = key;
  const saved = data.results[key];
  const usedList = tasksFor(key).length > 0;
  $('evening-title').textContent = key === dateKey() ? 'Сегодняшний день' : 'Вчерашний день';
  $('help').hidden = !usedList;
  $('nolist').hidden = usedList;
  document.querySelectorAll('#evening input').forEach(input => {
    input.checked = Boolean(saved) && input.value === String(input.name === 'day' ? saved.score : saved.help);
  });
  show('evening');
}

$('rate').addEventListener('click', () => openEvening(dateKey()));
$('rate-yesterday').addEventListener('click', () => openEvening(dateKey(-1)));

$('save-day').addEventListener('click', () => {
  const score = checked('day');
  const help = tasksFor(rating).length ? checked('help') : 'none';
  if (!score || !help) {
    document.querySelector('#evening .error').textContent = !score ? 'Выбери оценку от 1 до 10' : 'Ответь, помог ли список';
    return;
  }
  data.results[rating] = { score: Number(score), help };
  save();
  render();
  show('today');
});

// Если вкладка осталась открытой до следующего дня
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

render();
if (data.base) show('today');
