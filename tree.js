(() => {
// Le stockage peut être bloqué (iframe, navigation privée) : on continue alors sans mémoriser.
function readPref(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function savePref(key, value) {
  try { localStorage.setItem(key, value); } catch (e) {}
}

const themeToggle = document.getElementById('themeToggle');
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  if (themeToggle) {
    themeToggle.textContent = theme === 'dark' ? '☀️ Mode Jour' : '🌙 Mode Nuit';
  }
  savePref('theme', theme);
}
applyTheme(readPref('theme') || 'light');
if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  });
}

const viewToggle = document.getElementById('viewToggle');
const folderGrid = document.getElementById('folderGrid');
if (viewToggle && folderGrid) {
  function applyFolderView(view) {
    const isList = view === 'list';
    folderGrid.classList.toggle('list-view', isList);
    viewToggle.textContent = isList ? '⊞ Icônes' : '☰ Liste';
    savePref('folderView', view);
  }
  applyFolderView(readPref('folderView') || 'grid');
  viewToggle.addEventListener('click', () => {
    applyFolderView(folderGrid.classList.contains('list-view') ? 'grid' : 'list');
  });
}

let isIframe = false;
try {
  isIframe = window.self !== window.top;
} catch (e) {
  isIframe = true;
}

if (isIframe) {
  document.documentElement.classList.add('in-iframe');
}

// Fait défiler l'arborescence jusqu'au dossier ouvert.
function showActiveFolder() {
  const treeView = document.getElementById('folderTree');
  const active = treeView?.querySelector('.tree-link.active');
  if (!active || !treeView.clientHeight) return;
  const offset = active.getBoundingClientRect().top - treeView.getBoundingClientRect().top;
  treeView.scrollTop += offset - treeView.clientHeight / 2;
}

const sidebar = document.getElementById('folderSidebar');
if (sidebar) {
  // L'accueil (filtres) et les autres pages (arborescence) sont mémorisés séparément.
  const prefKey = document.getElementById('folderTree') ? 'sidebarCollapsed' : 'filtersCollapsed';
  const isSmallScreen = window.matchMedia('(max-width: 768px)').matches;

  if (isIframe || isSmallScreen || readPref(prefKey) === 'true') {
    sidebar.classList.add('collapsed');
  }

  function toggleSidebar() {
    const collapsed = sidebar.classList.toggle('collapsed');
    if (!isIframe && !isSmallScreen) savePref(prefKey, collapsed);
    if (!collapsed) showActiveFolder();
  }

  document.getElementById('sidebarToggle')?.addEventListener('click', toggleSidebar);
  document.getElementById('sidebarClose')?.addEventListener('click', toggleSidebar);
}

window.addEventListener('scroll', () => {
  document.querySelectorAll('.person-tooltip.visible').forEach(t => t.classList.remove('visible'));
}, true);

window.attachSmartTooltip = function (triggerEl, htmlContent) {
  const tooltip = document.createElement('div');
  tooltip.className = 'person-tooltip';
  tooltip.innerHTML = htmlContent;
  document.body.appendChild(tooltip);

  triggerEl.addEventListener('mouseenter', () => {
    tooltip.classList.add('visible');
    const cardRect = triggerEl.getBoundingClientRect();
    const tipRect = tooltip.getBoundingClientRect();
    const margin = 8;

    let left = cardRect.left + (cardRect.width / 2) - (tipRect.width / 2);
    let top = cardRect.top - tipRect.height - 6;

    if (top < margin) top = cardRect.bottom + 6;
    if (top + tipRect.height > window.innerHeight - margin) {
      top = window.innerHeight - tipRect.height - margin;
    }
    if (left < margin) left = margin;
    if (left + tipRect.width > window.innerWidth - margin) {
      left = window.innerWidth - tipRect.width - margin;
    }

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  });

  triggerEl.addEventListener('mouseleave', () => {
    tooltip.classList.remove('visible');
  });

  return tooltip;
};

// Fenêtre « Pas encore disponible », créée au premier besoin.
let noticeBox = null;
let noticeOpener = null;

function closeNotice() {
  noticeBox.classList.remove('open');
  noticeOpener?.focus({ preventScroll: true });
}

function showUnavailable(name, opener) {
  if (!noticeBox) {
    noticeBox = document.createElement('div');
    noticeBox.className = 'win98-modal-overlay';
    noticeBox.innerHTML = `
      <div class="win98-modal notice" role="alertdialog" aria-modal="true" aria-label="Pas encore disponible">
        <div class="win98-modal-titlebar">
          <span>Pas encore disponible</span>
          <button type="button" class="sidebar-close" title="Fermer" aria-label="Fermer">✕</button>
        </div>
        <div class="win98-modal-body">
          <p><strong></strong><br>Ce dossier n'est pas encore disponible.</p>
          <button type="button" class="theme-btn">OK</button>
        </div>
      </div>`;
    document.body.appendChild(noticeBox);
    const [closeBtn, okBtn] = noticeBox.querySelectorAll('button');
    closeBtn.addEventListener('click', closeNotice);
    okBtn.addEventListener('click', closeNotice);
    noticeBox.addEventListener('click', e => { if (e.target === noticeBox) closeNotice(); });
    noticeBox.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeNotice();
      if (e.key === 'Tab') {    // garder le clavier dans la fenêtre
        e.preventDefault();
        (document.activeElement === okBtn ? closeBtn : okBtn).focus();
      }
    });
  }
  document.querySelectorAll('.person-tooltip.visible').forEach(t => t.classList.remove('visible'));
  noticeOpener = opener;
  noticeBox.querySelector('strong').textContent = name;
  noticeBox.classList.add('open');
  noticeBox.querySelector('.theme-btn').focus();
}

// Vrai seulement si le site répond que la page n'existe pas. Dans le doute (réseau, délai), faux.
async function isMissing(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
    return res.status === 404;
  } catch (e) {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// La page liée n'est vérifiée qu'au clic. Ctrl+clic, clic du milieu, etc. gardent leur effet normal.
let lastClick = 0;
document.addEventListener('click', async e => {
  const link = e.target.closest?.('a.folder-item, a.tree-link, .breadcrumb a');
  if (!link || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (link.target && link.target !== '_self') return;
  if (!link.protocol.startsWith('http') || link.origin !== window.location.origin) return;

  e.preventDefault();
  const click = ++lastClick;
  const missing = await isMissing(link.href);
  if (click !== lastClick) return;    // un autre dossier a été choisi entre-temps
  if (missing) {
    showUnavailable((link.querySelector('.folder-name') || link).textContent.trim(), link);
  } else {
    window.location.assign(link.href);
  }
});

// Même information dans l'arborescence, quand on déplie un dossier sans page.
function addUnavailableRow(list) {
  const li = document.createElement('li');
  li.className = 'tree-unavailable';
  li.textContent = 'Pas encore disponible';
  list.appendChild(li);
}

function normalizeText(text) {
  return text.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ø/g, 'o').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ł/g, 'l')
    .replace(/’/g, "'")
    .trim();
}

// Mini filtre du volet : nom, genre, ethnie. Le choix suit d'une page à l'autre dans l'onglet.
// people : fiches de index.html, lues par buildFolderTree.
function createTreeFilter(people) {
  const KEY = 'treeFilter';
  const treeView = document.getElementById('folderTree');
  const rows = [];

  const values = field => Array.from(new Set(people.flatMap(p => p[field])))
    .sort((a, b) => a.localeCompare(b, 'fr'));
  const makeSelect = (label, allText, options) => {
    const select = document.createElement('select');
    select.className = 'win-select';
    select.setAttribute('aria-label', label);
    select.add(new Option(allText, ''));
    options.forEach(val => select.add(new Option(val, val)));
    return select;
  };

  const search = document.createElement('input');
  search.type = 'text';
  search.className = 'search-input';
  search.placeholder = 'Rechercher un nom...';
  search.setAttribute('aria-label', 'Rechercher un nom');
  const gender = makeSelect('Genre', 'Tous genres', values('genders'));
  const ethnicity = makeSelect('Ethnie', 'Toutes ethnies', values('ethnicities'));

  const count = document.createElement('span');
  count.setAttribute('role', 'status');
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'tree-filter-clear';
  clear.textContent = '↺ Effacer';

  const selects = document.createElement('div');
  selects.className = 'tree-filter-row';
  selects.append(gender, ethnicity);
  const status = document.createElement('div');
  status.className = 'tree-filter-row';
  status.append(count, clear);
  const box = document.createElement('div');
  box.className = 'tree-filter';
  box.append(search, selects, status);
  treeView.before(box);

  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY)) || {};
    search.value = saved.search || '';
    gender.value = saved.gender || '';
    ethnicity.value = saved.ethnicity || '';
  } catch (e) {}
  // Valeur gardée qui n'existe plus dans la liste
  if (gender.selectedIndex < 0) gender.value = '';
  if (ethnicity.selectedIndex < 0) ethnicity.value = '';

  const matches = person => normalizeText(person.name).includes(normalizeText(search.value))
    && (!gender.value || person.genders.includes(gender.value))
    && (!ethnicity.value || person.ethnicities.includes(ethnicity.value));

  // Le dossier de la page ouverte reste toujours visible.
  const applyRow = ({ person, li, current }) => { li.hidden = !current && !matches(person); };

  function update() {
    rows.forEach(applyRow);
    const total = people.filter(matches).length;
    const active = Boolean(search.value.trim() || gender.value || ethnicity.value);
    count.textContent = total ? `${total} dossier${total > 1 ? 's' : ''}` : 'Aucun dossier';
    clear.hidden = !active;
    try {
      sessionStorage.setItem(KEY, JSON.stringify({
        search: search.value, gender: gender.value, ethnicity: ethnicity.value
      }));
    } catch (e) {}
  }

  [search, gender, ethnicity].forEach(el => el.addEventListener('input', update));
  clear.addEventListener('click', () => {
    search.value = gender.value = ethnicity.value = '';
    update();
    showActiveFolder();
  });
  update();

  return {
    addRow(person, li, current) {
      const row = { person, li, current };
      rows.push(row);
      applyRow(row);
    }
  };
}

async function buildFolderTree() {
  const treeList = document.getElementById('treeRootList');
  if (!treeList) return;

  const indexUrl = new URL('../index.html', window.location.href).href;
  const currentPath = window.location.pathname;

  const breadcrumbPaths = Array.from(document.querySelectorAll('.breadcrumb a'))
    .map(a => new URL(a.href).pathname);

  try {
    const res = await fetch(indexUrl);
    if (!res.ok) throw new Error();
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  const personItems = Array.from(doc.querySelectorAll('.folder-item')).sort((a, b) => {
  const nameA = a.querySelector('.folder-name')?.textContent.trim() || '';
  const nameB = b.querySelector('.folder-name')?.textContent.trim() || '';
  return nameA.localeCompare(nameB, 'fr', { numeric: true, sensitivity: 'base' });
});
    treeList.innerHTML = '';

    const splitValues = text => (text || '').split(',').map(v => v.trim()).filter(Boolean);
    const people = personItems.map(item => ({
      name: item.querySelector('.folder-name')?.textContent.trim() || '',
      genders: splitValues(item.dataset.gender),
      ethnicities: splitValues(item.dataset.ethnicity)
    }));
    const treeFilter = createTreeFilter(people);

    for (const [index, pItem] of personItems.entries()) {
      const name = pItem.querySelector('.folder-name')?.textContent.trim() || 'Dossier';
      const personFullUrl = new URL(pItem.getAttribute('href'), indexUrl).href;
      const personPath = new URL(personFullUrl).pathname;

      const li = document.createElement('li');
      li.className = 'tree-item';

      const row = document.createElement('div');
      row.className = 'tree-row';

      const toggleBtn = document.createElement('button');
      toggleBtn.className = 'tree-toggle';
      toggleBtn.textContent = '+';

      const link = document.createElement('a');
      link.className = 'tree-link' + (personPath === currentPath ? ' active' : '');
      link.href = personFullUrl;
      link.innerHTML = `<span class="mini-folder"></span><span>${name}</span>`;

      const subList = document.createElement('ul');
      subList.className = 'tree-sublist';
      let loaded = false;

      async function loadPersonBranches() {
        if (loaded) return;
        loaded = true;
        try {
          const pRes = await fetch(personFullUrl);
          if (pRes.status === 404) addUnavailableRow(subList);
          if (!pRes.ok) return;
          const pDoc = new DOMParser().parseFromString(await pRes.text(), 'text/html');
          const branchItems = Array.from(pDoc.querySelectorAll('.folder-item'));

          for (const bItem of branchItems) {
            const bName = bItem.querySelector('.folder-name')?.textContent.trim() || 'Dossier';
            const bFullUrl = new URL(bItem.getAttribute('href'), personFullUrl).href;
            const bPath = new URL(bFullUrl).pathname;
            const bType = (bItem.dataset.branch || bName).toLowerCase();

            const bLi = document.createElement('li');
            bLi.className = 'tree-item';
            const bRow = document.createElement('div');
            bRow.className = 'tree-row';

            const bLink = document.createElement('a');
            bLink.className = 'tree-link' + (bPath === currentPath ? ' active' : '');
            bLink.href = bFullUrl;
            bLink.innerHTML = `<span class="mini-folder"></span><span>${bName}</span>`;

            const hasSubFolders = bType.includes('gif') && !bType.includes('crackship') && !bFullUrl.includes('/galeries/');

            if (hasSubFolders) {
              const bToggle = document.createElement('button');
              bToggle.className = 'tree-toggle';
              bToggle.textContent = '+';

              const gList = document.createElement('ul');
              gList.className = 'tree-sublist';
              let gLoaded = false;

              async function loadGalleries() {
                if (gLoaded) return;
                gLoaded = true;
                try {
                  const bRes = await fetch(bFullUrl);
                  if (bRes.status === 404) addUnavailableRow(gList);
                  if (bRes.ok) {
                    const bDoc = new DOMParser().parseFromString(await bRes.text(), 'text/html');
                    const sortedGalleries = Array.from(bDoc.querySelectorAll('.folder-item')).sort((a, b) =>
                      a.querySelector('.folder-name').textContent.trim().localeCompare(
                        b.querySelector('.folder-name').textContent.trim(),
                        'fr',
                        { numeric: true, sensitivity: 'base' }
                      )
                    );

                    sortedGalleries.forEach(gItem => {
                      const gName = gItem.querySelector('.folder-name')?.textContent.trim();
                      const gUrl = new URL(gItem.getAttribute('href'), bFullUrl).href;
                      const gPath = new URL(gUrl).pathname;

                      const gLi = document.createElement('li');
                      const gRow = document.createElement('div');
                      gRow.className = 'tree-row';

                      const gLink = document.createElement('a');
                      gLink.className = 'tree-link' + (gPath === currentPath ? ' active' : '');
                      gLink.href = gUrl;
                      gLink.innerHTML = `<span class="mini-folder"></span><span>${gName}</span>`;

                      gRow.appendChild(gLink);
                      gLi.appendChild(gRow);
                      gList.appendChild(gLi);
                    });
                  }
                } catch (e) {}
              }

              bToggle.addEventListener('click', async () => {
                await loadGalleries();
                bToggle.textContent = bLi.classList.toggle('open') ? '-' : '+';
              });

              bRow.append(bToggle, bLink);
              bLi.append(bRow, gList);

              if (bPath === currentPath || breadcrumbPaths.includes(bPath)) {
                await loadGalleries();
                bLi.classList.add('open');
                bToggle.textContent = '-';
              }
            } else {
              bRow.appendChild(bLink);
              bLi.appendChild(bRow);
            }

            subList.appendChild(bLi);
          }
        } catch (e) {}
      }

      toggleBtn.addEventListener('click', async () => {
        await loadPersonBranches();
        toggleBtn.textContent = li.classList.toggle('open') ? '-' : '+';
      });

      row.append(toggleBtn, link);
      li.append(row, subList);
      const isCurrent = personPath === currentPath || breadcrumbPaths.includes(personPath);
      treeFilter.addRow(people[index], li, isCurrent);
      treeList.appendChild(li);

      if (isCurrent) {
        await loadPersonBranches();
        li.classList.add('open');
        toggleBtn.textContent = '-';
      }
    }
  } catch (e) {
    treeList.innerHTML = '<li style="color: var(--text-muted); font-size: 0.78rem;">Disponible en ligne</li>';
  }
}

buildFolderTree().then(showActiveFolder);
})();
