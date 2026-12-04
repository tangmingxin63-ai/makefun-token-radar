'use strict';
const data = window.FATHOM;
const $ = id => document.getElementById(id);
const defaultSort = $('sort').options[0];
const scopeButtons = [...document.querySelectorAll('#scopes button')];
const PAGE = 9;
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 });
let scope = 'All';
let page = 0;

function tag(name, text, cls) {
  const item = document.createElement(name);
  item.textContent = text;
  if (cls) item.className = cls;
  return item;
}

function usd(value) {
  return value === null ? '—' : money.format(value);
}

function precision(value) {
  return value.toFixed(2) + '×';
}

$('snapshot').textContent = 'SNAPSHOT   /   ' + data.date + ' UTC';
$('ranked-count').textContent = data.rows.length;
$('scope-summary').textContent = data.watch + ' watchlist · ' + (data.rows.length - data.watch) + ' early';
$('peer-multiple').textContent = precision(data.typical);
$('peer-summary').textContent = 'Median across ' + data.peerCount + ' eligible peers';

for (const [id, all] of [
  ['sector', [...data.rows, ...data.live].map(p => p.segment)],
  ['network', [...data.rows, ...data.live].flatMap(p => p.chains)],
]) {
  for (const value of [...new Set(all)].sort()) $('' + id).add(new Option(value, value));
}

function paint() {
  const query = $('query').value.trim().toLowerCase();
  const segment = $('sector').value;
  const network = $('network').value;
  const sort = $('sort').value;
  const live = scope === 'Live';
  const source = live ? data.live : data.rows;
  const filtered = source.filter(row =>
    (live || scope === 'All' || row.scope === scope) &&
    (!segment || segment === row.segment) &&
    (!network || row.chains.includes(network)) &&
    (!query || [row.name, row.slug, row.symbol, ...row.chains].join(' ').toLowerCase().includes(query))
  );
  const valueFor = p => ({ tvl: p.tvl, momentum: p.week ?? -Infinity, age: p.age ?? -Infinity, value: live ? p.cap ?? -Infinity : p.implied_value_usd })[sort];
  if (sort === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name));
  else filtered.sort((a, b) => valueFor(b) - valueFor(a));
  const max = Math.max(0, Math.ceil(filtered.length / PAGE) - 1);
  page = Math.max(0, Math.min(max, page));
  const from = page * PAGE;
  const shown = filtered.slice(from, from + PAGE);
  $('value-head').textContent = live ? 'Recorded cap' : 'Implied value';
  $('trend-head').textContent = live ? 'Token' : '7D TVL';
  $('rank-head').textContent = live ? 'Registry' : 'Rank';
  $('result-label').textContent = live ? filtered.length + ' records with token data' : filtered.length + ' candidates · scenarios conditional on launch';
  $('page-range').textContent = shown.length ? (from+1) + '–' + (from+shown.length) + ' of ' + filtered.length : '0 results';
  $('previous').disabled = !page;
  $('next').disabled = page === max;
  const rows = shown.map(p => {
    const tr = document.createElement('tr');
    const name = document.createElement('td');
    const button = tag('button', p.name, 'protocol');
    button.type = 'button';
    button.className = 'protocol';
    if (!live) button.append(tag('span', '↗'));
    button.setAttribute('aria-label', 'Details for ' + p.name);
    button.addEventListener('click', () => detail(p, live));
    name.append(button);
    const category = tag('td', p.segment);
    category.append(tag('span', network || p.chains[0] || '—', 'chain'));
    const pct = p.week === null || p.week === undefined ? '—' : (p.week > 0 ? '+' : '') + p.week.toFixed(1) + '%';
    tr.append(
      tag('td', live ? 'Live' : String(p.rank).padStart(2,'0'), 'rank'),
      name, category, tag('td', usd(p.tvl), 'numeric'),
      tag('td', live ? p.symbol || 'recorded' : pct, 'numeric ' + (!live && p.week ? (p.week > 0 ? 'up' : 'down') : '')),
      tag('td', usd(live ? p.cap : p.implied_value_usd), 'numeric value')
    );
    if (!live && p.scope === 'Early') category.append(tag('span','Early','badge'));
    if (!live && p.assetNote) category.append(tag('span','Product asset live','badge'));
    return tr;
  });
  if (!rows.length) {
    const cell = tag('td','No protocols match these filters.');
    cell.colSpan = 6;
    const tr = document.createElement('tr');
    tr.append(cell);
    rows.push(tr);
  }
  $('protocols').replaceChildren(...rows);
}

function detail(p, live) {
  $('detail-title').textContent = p.name;
  $('detail-tag').textContent = live ? 'TOKEN RECORDED' : '#' + p.rank + ' / ' + p.scope.toUpperCase();
  $('detail-chain').textContent = [p.segment, ...p.chains.slice(0,5)].join(' · ') + (p.chains.length > 5 ? ' +' + (p.chains.length - 5) : '');
  const panel = $('detail-body');
  if (live) {
    panel.replaceChildren(tag('p','Snapshot token: ' + (p.symbol || 'recorded') + ' · Market cap ' + usd(p.cap) + ' · TVL ' + usd(p.tvl)));
  } else {
    const bands = tag('div','','bands');
    for (const [label, value, cls] of [['Lower scenario',p.low,''],['Base case',p.implied_value_usd,'base'],['Upper scenario',p.high,'']]) {
      const box = tag('div', label, cls);
      box.append(tag('strong',usd(value)));
      bands.append(box);
    }
    const factors = tag('div','','factors');
    for (const fact of [
      'TVL ' + usd(p.tvl), precision(p.multiple) + ' peer multiple', p.peers + ' segment peers',
      precision(p.trend) + ' momentum', precision(p.maturity) + ' maturity', p.age === null ? 'Listing date missing' : p.age + ' days listed',
    ]) factors.append(tag('span',fact));
    const list = tag('ol','','plan');
    for (const step of p.plan) {
      const li = document.createElement('li');
      const caption = document.createElement('div');
      caption.append(tag('strong',step.title),tag('small',step.effort + ' · ' + step.allowance));
      li.append(caption,tag('p',step.action));
      list.append(li);
    }
    const context = p.assetNote ? [tag('p',p.assetNote,'detail-note')] : [];
    panel.replaceChildren(bands,factors,...context,tag('h3','Farm route'),list,
      tag('p','Fee allowances are planning ceilings. Eligibility, deposits, withdrawal delays and rewards depend on the current product terms.','detail-note'));
  }
  $('detail').showModal();
}

for (const button of scopeButtons) {
  button.addEventListener('click', () => {
    scope = button.dataset.scope;
    for (const control of scopeButtons) control.setAttribute('aria-pressed', String(control === button));
    const live = scope === 'Live';
    defaultSort.textContent = live ? 'Recorded cap' : 'Implied value';
    $('sort').querySelector('[value=age]').disabled = live;
    $('sort').querySelector('[value=momentum]').disabled = live;
    if (live && ['age','momentum'].includes($('sort').value)) $('sort').value = 'value';
    page = 0;
    paint();
  });
}
for (const key of ['query','sector','network','sort']) {
  $(key).addEventListener(key === 'query' ? 'input' : 'change', () => { page=0; paint(); });
}
$('previous').addEventListener('click', () => { page--; paint(); });
$('next').addEventListener('click', () => { page++; paint(); });
$('show-method').addEventListener('click', () => $('method').showModal());
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientY < rect.top || event.clientX > rect.right || event.clientY > rect.bottom) dialog.close();
  });
}
paint();
