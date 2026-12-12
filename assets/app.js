(function () {
  // Determine relative prefix ("." on root index.html, ".." inside /tools/*.html)
  const isSubPage = window.location.pathname.includes('/tools/');
  const basePrefix = isSubPage ? '..' : '.';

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

  let cachedAffiliateMap = null;

  async function loadAffiliateMap() {
    if (cachedAffiliateMap) return cachedAffiliateMap;
    const merged = {};
    const results = await Promise.allSettled([
      fetch(`${basePrefix}/data/affiliates-manual.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)),
      fetch(`${basePrefix}/data/affiliates.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null))
    ]);
    results.forEach((res) => {
      if (res.status === 'fulfilled' && res.value && typeof res.value === 'object') {
        Object.keys(res.value).forEach((k) => {
          const v = res.value[k];
          if (typeof v === 'string' && v.trim().startsWith('http')) {
            merged[k] = v.trim();
          }
        });
      }
    });
    cachedAffiliateMap = merged;
    return merged;
  }

  // 0. Opt-in Direct Redirect Mode (?go=direct only)
  // Note: ?go=1 (used in X threads) now lands on the Japanese review page with a Quick-Decision CTA Banner
  // instead of dumping Japanese readers onto an all-English page in 0.8s (which caused >95% bounce & 800ms timeout drops).
  if (!window.__RADAR_GO_HANDLED__ && isSubPage && /[?&]go=direct(?:&|$)/.test(window.location.search)) {
    window.__RADAR_GO_HANDLED__ = true;
    const primaryCta = document.querySelector('a[data-affiliate-slug]');
    if (primaryCta) {
      const slug = primaryCta.getAttribute('data-affiliate-slug') || '';
      const fallback = primaryCta.getAttribute('href') || 'https://j25m87g5vc-cmd.github.io/ai-tool-radar-jp/';
      document.body.innerHTML =
        '<div style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;color:#f1f5f9;">' +
        '<div style="font-size:1.05rem;font-weight:700;margin-bottom:10px;">公式サイトへ移動しています…</div>' +
        '<div style="font-size:0.78rem;color:#94a3b8;margin-bottom:18px;">※当リンクはプロモーションを含みます</div>' +
        '<a id="go-fallback-btn" href="' + escapeAttr(fallback) + '" rel="sponsored noopener noreferrer" style="color:#818cf8;font-size:0.88rem;text-decoration:underline;">自動で切り替わらない場合はこちらをタップ ↗</a>' +
        '</div>';
      let done = false;
      const jump = (u) => {
        if (done) return;
        done = true;
        const btn = document.getElementById('go-fallback-btn');
        if (btn) btn.href = u;
        window.location.replace(u);
      };
      const timer = setTimeout(() => jump(fallback), 2500);
      loadAffiliateMap()
        .then((m) => {
          clearTimeout(timer);
          const custom = m && m[slug] ? m[slug] : fallback;
          jump(custom);
        })
        .catch(() => {
          clearTimeout(timer);
          jump(fallback);
        });
      return;
    }
  }

  // 1. Live Affiliate URL Resolver
  // Merges data/affiliates-manual.json + n8n-synced data/affiliates.json so affiliate links never get wiped.
  async function applyAffiliateLinks() {
    try {
      const affiliateMap = await loadAffiliateMap();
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

  // 2. Inject Footer Legal / Disclosure Navigation on All Pages (Required by Affiliate Reviewers)
  function enhanceFooter() {
    const footerContainer = document.querySelector('.site-footer .container');
    if (!footerContainer || footerContainer.querySelector('.footer-nav')) return;
    const nav = document.createElement('nav');
    nav.className = 'footer-nav';
    nav.setAttribute('aria-label', 'フッターナビゲーション');
    nav.innerHTML =
      `<a href="${basePrefix}/index.html">海外AIツール一覧（トップ）</a>` +
      `<a href="${basePrefix}/privacy.html">運営者情報・プライバシーポリシー・PR表記（About &amp; Disclosure）</a>`;
    footerContainer.prepend(nav);
  }

  // 3. Conversion Enhancers on Individual Tool Review Pages (/tools/*.html)
  function enhanceReviewPage() {
    if (!isSubPage) return;
    const primaryCta = document.querySelector('.article-hero a[data-affiliate-slug], a[data-affiliate-slug]');
    const wrap = document.querySelector('.article-wrap');
    if (!primaryCta || !wrap) return;

    const slug = primaryCta.getAttribute('data-affiliate-slug') || '';
    const defaultHref = primaryCta.getAttribute('href') || '#';
    const crumbNameEl = document.querySelector('.breadcrumb span:last-child');
    const toolName = crumbNameEl ? crumbNameEl.textContent.trim() : 'このツール';
    const dealEl = document.querySelector('.article-hero .deal-badge');
    const dealText = dealEl ? dealEl.textContent.trim() : '最新プラン・無料枠は公式サイトで確認';

    // 3a. If visitor arrived from X (?go=1), show a helpful Japanese pre-flight banner right at the top
    if (/[?&]go=1(?:&|$)/.test(window.location.search) && !document.querySelector('.x-visitor-banner')) {
      const banner = document.createElement('div');
      banner.className = 'x-visitor-banner';
      banner.innerHTML =
        `<div class="x-visitor-banner-text">` +
        `<strong>🇯🇵 ${escapeHtml(toolName)} を試す前の30秒チェック（${escapeHtml(dealText)}）</strong>` +
        `公式サイトは英語画面のため、下の日本語図解・料金プラン・注意点に目を通してから開くと迷わず試せます。` +
        `</div>` +
        `<a class="btn btn-primary" style="flex:0 0 auto;" href="${escapeAttr(defaultHref)}" data-affiliate-slug="${escapeAttr(slug)}" target="_blank" rel="sponsored noopener noreferrer">すぐ公式サイトを開く ↗</a>`;
      const breadcrumb = wrap.querySelector('.breadcrumb');
      if (breadcrumb && breadcrumb.nextSibling) {
        wrap.insertBefore(banner, breadcrumb.nextSibling);
      } else {
        wrap.prepend(banner);
      }
    }

    // 3b. Inject Sticky Bottom CTA Bar so mobile readers can click through at any scroll depth
    if (!document.querySelector('.sticky-cta-bar')) {
      document.body.classList.add('has-sticky-cta');
      const bar = document.createElement('div');
      bar.className = 'sticky-cta-bar';
      bar.innerHTML =
        `<div class="sticky-cta-inner">` +
        `<div class="sticky-cta-meta">` +
        `<div class="sticky-cta-title">${escapeHtml(toolName)}｜${escapeHtml(dealText)}</div>` +
        `<span class="sticky-cta-sub">※プロモーション（PR）を含みます</span>` +
        `</div>` +
        `<a class="btn btn-primary sticky-cta-btn" href="${escapeAttr(defaultHref)}" data-affiliate-slug="${escapeAttr(slug)}" target="_blank" rel="sponsored noopener noreferrer">公式サイトを見る ↗</a>` +
        `</div>`;
      document.body.appendChild(bar);
    }

    // 3c. Inject Related Tools Internal Links for SEO & Multi-Tool Conversion
    fetch(`${basePrefix}/data/tools.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((tools) => {
        if (!Array.isArray(tools) || document.querySelector('.related-tools-section')) return;
        const currentCatEl = document.querySelector('.article-hero .category-tag');
        const currentCat = currentCatEl ? currentCatEl.textContent.trim() : '';
        const others = tools.filter((t) => t && t.slug && t.slug !== slug);
        if (!others.length) return;
        const sameCat = others.filter((t) => t.category === currentCat);
        const diffCat = others.filter((t) => t.category !== currentCat);
        const picks = sameCat.concat(diffCat).slice(0, 3);

        const sec = document.createElement('section');
        sec.className = 'article-section related-tools-section';
        sec.style.marginTop = '24px';
        sec.innerHTML =
          `<h2>🔥 あわせて比較したい注目海外AIツール</h2>` +
          `<div class="related-grid">` +
          picks
            .map(
              (t) =>
                `<article class="related-card">` +
                `<div>` +
                `<span class="category-tag">${escapeHtml(t.category || 'AI SaaS')}</span>` +
                `<h3><a href="./${encodeURIComponent(t.slug)}.html">${escapeHtml(t.name)}</a></h3>` +
                `<p>${escapeHtml(t.tagline || '')}</p>` +
                `</div>` +
                `<div style="display:flex;gap:8px;">` +
                `<a class="btn btn-outline" style="padding:8px 10px;font-size:0.8rem;" href="./${encodeURIComponent(t.slug)}.html">日本語解説</a>` +
                `<a class="btn btn-primary" style="padding:8px 10px;font-size:0.8rem;" href="${escapeAttr(t.officialUrl)}" data-affiliate-slug="${escapeAttr(t.slug)}" target="_blank" rel="sponsored noopener noreferrer">公式 ↗</a>` +
                `</div>` +
                `</article>`
            )
            .join('') +
          `</div>`;
        wrap.appendChild(sec);
        applyAffiliateLinks();
      })
      .catch(() => {});
  }

  // 4. Dynamic Search & Category Filter on Top Page
  function initDirectoryFilter() {
    const grid = document.getElementById('tools-grid');
    const searchInput = document.getElementById('tool-search');
    const chips = document.querySelectorAll('.chip[data-category]');
    const countBadge = document.getElementById('tools-count-badge');
    if (!grid) return;

    let activeCategory = 'all';

    function updateCount() {
      if (!countBadge) return;
      const visible = Array.from(grid.querySelectorAll('.tool-card')).filter(
        (c) => c.style.display !== 'none'
      ).length;
      countBadge.textContent = `${visible}件掲載中`;
    }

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
      updateCount();
    }

    // Load any newly added items from data/tools.json if not yet rendered in static HTML
    fetch(`${basePrefix}/data/tools.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((tools) => {
        if (!Array.isArray(tools)) return;
        const existingSlugs = new Set(
          Array.from(grid.querySelectorAll('.tool-card')).map((el) => el.getAttribute('data-slug'))
        );
        // Iterate in reverse when prepending so newest item in tools.json stays first
        const missing = tools.filter((tool) => tool && tool.slug && !existingSlugs.has(tool.slug));
        missing.reverse().forEach((tool) => {
          const article = document.createElement('article');
          article.className = 'tool-card';
          article.setAttribute('data-slug', tool.slug);
          article.setAttribute('data-category', tool.category || 'AI SaaS');
          const safeSlug = encodeURIComponent(tool.slug);
          article.innerHTML = `
            <div>
              <a class="card-thumb-link" href="./tools/${safeSlug}.html">
                <img class="card-thumb" src="./assets/cards/${safeSlug}.jpg" alt="${escapeAttr(tool.name)} 図解" loading="lazy" onerror="this.closest('.card-thumb-link').style.display='none'">
              </a>
              <div class="card-top">
                <span class="category-tag">${escapeHtml(tool.category || 'AI SaaS')}</span>
                ${tool.trialBadge ? `<span class="deal-badge">${escapeHtml(tool.trialBadge)}</span>` : ''}
              </div>
              <h2><a href="./tools/${safeSlug}.html">${escapeHtml(tool.name)}</a></h2>
              <p class="tool-tagline">${escapeHtml(tool.tagline)}</p>
              <div class="meta-row">
                <span class="meta-pill">料金: ${escapeHtml(tool.startingPrice || '要確認')}</span>
                <span class="meta-pill">対象: ${escapeHtml(tool.bestFor || '個人・法人')}</span>
              </div>
            </div>
            <div class="card-actions">
              <a class="btn btn-outline" href="./tools/${safeSlug}.html">本音レビュー・比較</a>
              <a class="btn btn-primary" href="${escapeAttr(tool.officialUrl)}" data-affiliate-slug="${escapeAttr(tool.slug)}" target="_blank" rel="sponsored noopener noreferrer">公式サイトへ ↗</a>
            </div>
          `;
          grid.prepend(article);
        });
        applyAffiliateLinks();
        filterCards();
      })
      .catch(() => {
        updateCount();
      });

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
    updateCount();
  }

  document.addEventListener('DOMContentLoaded', () => {
    enhanceFooter();
    enhanceReviewPage();
    initDirectoryFilter();
    applyAffiliateLinks();
  });
})();
