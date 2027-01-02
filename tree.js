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

    for (const pItem of personItems) {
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
      treeList.appendChild(li);

      if (personPath === currentPath || breadcrumbPaths.includes(personPath)) {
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
