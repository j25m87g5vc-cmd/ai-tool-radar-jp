(function () {
  // Determine relative prefix ("." on root index.html, ".." inside /tools/*.html)
  const isSubPage = window.location.pathname.includes('/tools/');
  const basePrefix = isSubPage ? '..' : '.';

  // 1. Live Affiliate URL Resolver
  // Whenever n8n syncs affiliate URLs from the Data Table into data/affiliates.json,
  // every CTA button with data-affiliate-slug="<slug>" automatically upgrades!
  async function applyAffiliateLinks() {
    try {
      const res = await fetch(`${basePrefix}/data/affiliates.json`, { cache: 'no-cache' });
      if (!res.ok) return;
      const affiliateMap = await res.json();
      document.querySelectorAll('a[data-affiliate-slug]').forEach((anchor) => {
        const slug = anchor.getAttribute('data-affiliate-slug');
        const customUrl = affiliateMap && affiliateMap[slug];
        if (customUrl && typeof customUrl === 'string' && customUrl.startsWith('http')) {
          anchor.href = customUrl;
          anchor.setAttribute('rel', 'sponsored noopener noreferrer');
        }
      });
    } catch (_) {
      // Fallback to default official URL embedded in HTML
    }
  }

  // 2. Dynamic Search & Category Filter on Top Page
  function initDirectoryFilter() {
    const grid = document.getElementById('tools-grid');
    const searchInput = document.getElementById('tool-search');
    const chips = document.querySelectorAll('.chip[data-category]');
    if (!grid) return;

    let activeCategory = 'all';

    function filterCards() {
      const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
      const cards = grid.querySelectorAll('.tool-card');
      cards.forEach((card) => {
        const cat = (card.getAttribute('data-category') || '').toLowerCase();
        const text = (card.textContent || '').toLowerCase();
        const matchCat = activeCategory === 'all' || cat === activeCategory.toLowerCase();
        const matchText = !q || text.includes(q);
        card.style.display = matchCat && matchText ? '' : 'none';
      });
    }

    // Also load any newly added items from data/tools.json if not yet rendered in static HTML
    fetch(`${basePrefix}/data/tools.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((tools) => {
        if (!Array.isArray(tools)) return;
        const existingSlugs = new Set(
          Array.from(grid.querySelectorAll('.tool-card')).map((el) => el.getAttribute('data-slug'))
        );
        tools.forEach((tool) => {
          if (!tool || !tool.slug || existingSlugs.has(tool.slug)) return;
          const article = document.createElement('article');
          article.className = 'tool-card';
          article.setAttribute('data-slug', tool.slug);
          article.setAttribute('data-category', tool.category || 'AI SaaS');
          article.innerHTML = `
            <div>
              <div class="card-top">
                <span class="category-tag">${escapeHtml(tool.category || 'AI SaaS')}</span>
                ${tool.trialBadge ? `<span class="deal-badge">${escapeHtml(tool.trialBadge)}</span>` : ''}
              </div>
              <h2><a href="./tools/${encodeURIComponent(tool.slug)}.html">${escapeHtml(tool.name)}</a></h2>
              <p class="tool-tagline">${escapeHtml(tool.tagline)}</p>
              <div class="meta-row">
                <span class="meta-pill">料金: ${escapeHtml(tool.startingPrice || '要確認')}</span>
                <span class="meta-pill">対象: ${escapeHtml(tool.bestFor || '個人・法人')}</span>
              </div>
            </div>
            <div class="card-actions">
              <a class="btn btn-outline" href="./tools/${encodeURIComponent(tool.slug)}.html">本音レビュー・比較</a>
              <a class="btn btn-primary" href="${escapeAttr(tool.officialUrl)}" data-affiliate-slug="${escapeAttr(tool.slug)}" target="_blank" rel="sponsored noopener noreferrer">公式サイトへ ↗</a>
            </div>
          `;
          grid.prepend(article);
        });
        applyAffiliateLinks();
        filterCards();
      })
      .catch(() => {});

    if (searchInput) {
      searchInput.addEventListener('input', filterCards);
    }
    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        chips.forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        activeCategory = chip.getAttribute('data-category') || 'all';
        filterCards();
      });
    });
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeAttr(s) {
    return escapeHtml(s);
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyAffiliateLinks();
    initDirectoryFilter();
  });
})();
