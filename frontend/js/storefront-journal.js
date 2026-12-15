// AURALIÈ Storefront - Journal & Blog Module
document.addEventListener('DOMContentLoaded', () => {
  // DYNAMIC JOURNAL & EDITORIAL BLOGS (TRUY VẤN TRỰC TIẾP TỪ DATABASE)
  // ====================================================================
  const escapeBlogHtml = (value) => (window.Commerce && typeof window.Commerce.escape === 'function')
    ? window.Commerce.escape(value ?? '')
    : String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  const buildBlogHref = (b) => `blog-detail.html?id=${encodeURIComponent(b.id)}`;

  const formatBlogDate = (rawDate) => {
    if (!rawDate) return '—';
    const d = new Date(rawDate);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN');
  };

  window.loadHomeJournal = async function() {
    const container = document.getElementById('home-journal-grid');
    if (!container) return;

    if (!container.dataset.journalInteractive) {
      const openJournalCard = (event) => {
        const card = event.target.closest('.journal-card');
        if (!card || !container.contains(card) || event.target.closest('a')) return;
        if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
        if (event.type === 'keydown') event.preventDefault();
        const href = card.dataset.href;
        if (href) window.location.href = href;
      };

      container.addEventListener('click', openJournalCard);
      container.addEventListener('keydown', openJournalCard);
      container.dataset.journalInteractive = 'true';
    }

    try {
      const res = await fetch('/api/v1/blogs?page=1&limit=3');
      const result = await res.json();
      if (result.status === 'success' && result.data) {
        const blogs = result.data.slice(0, 3);
        container.innerHTML = blogs.map(b => `
          <article class="fashion-card journal-card" data-href="${buildBlogHref(b)}" tabindex="0" role="link">
            <div class="card-img-wrap" style="height: 260px;">
              <img src="${escapeBlogHtml(b.cover_image || 'assets/card_1.jpg')}" alt="${escapeBlogHtml(b.title)}">
              <span class="card-tag">${escapeBlogHtml(b.category || 'JOURNAL')}</span>
            </div>
            <div class="card-body">
              <div>
                <span class="card-category"><i class="fa-regular fa-calendar"></i> ${escapeBlogHtml(b.author_name || 'AURALIÈ')}</span>
                <h3 class="card-title" style="font-size: 1.15rem; margin-top: 0.3rem;">
                  <a href="${buildBlogHref(b)}" style="color: inherit; text-decoration: none;">${escapeBlogHtml(b.title)}</a>
                </h3>
                <p style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.5rem; line-height: 1.6;">${escapeBlogHtml(b.summary || '')}</p>
              </div>
              <a href="${buildBlogHref(b)}" style="font-size: 0.8rem; font-weight: 700; color: var(--accent-gold); text-decoration: none; margin-top: 1rem; display: inline-block;">Đọc Tiếp <i class="fa-solid fa-chevron-right" style="font-size: 0.7rem;"></i></a>
            </div>
          </article>
        `).join('');
      }
    } catch (err) {
      console.error('Lỗi tải bài viết trang chủ:', err);
    }
  };

  let blogPage = 1;
  let blogCat = 'all';
  let blogSearch = '';

  window.loadBlogTrendingSidebar = async function() {
    const list = document.getElementById('blog-trending-list');
    if (!list) return;
    try {
      const res = await fetch('/api/v1/blogs?page=1&limit=4');
      const result = await res.json();
      if (result.status === 'success' && Array.isArray(result.data) && result.data.length) {
        list.innerHTML = result.data.slice(0, 4).map(b => `
          <a href="${buildBlogHref(b)}" class="sidebar-trending-item">
            <img src="${escapeBlogHtml(b.cover_image || 'assets/card_1.jpg')}" alt="${escapeBlogHtml(b.title)}" class="sidebar-trending-img">
            <div>
              <h4 class="sidebar-trending-title">${escapeBlogHtml(b.title)}</h4>
              <span style="font-size: 0.75rem; color: var(--text-muted);"><i class="fa-regular fa-calendar"></i> ${formatBlogDate(b.published_at)} • ${escapeBlogHtml(b.category || 'JOURNAL')}</span>
            </div>
          </a>
        `).join('');
      }
    } catch (err) {
      console.error('Lỗi tải bài viết nổi bật:', err);
    }
  };

  window.loadBlogPage = async function(selectedCat = blogCat, page = 1, search = blogSearch) {
    const grid = document.getElementById('blog-articles-grid');
    const heroCard = document.getElementById('blog-featured-card');
    const paginationEl = document.getElementById('blog-pagination');
    if (!grid) return;

    blogCat = selectedCat || 'all';
    blogPage = Math.max(1, Number(page) || 1);
    blogSearch = typeof search === 'string' ? search : '';

    try {
      const params = new URLSearchParams({ page: String(blogPage), limit: '10' });
      if (blogCat !== 'all') params.set('category', blogCat);
      if (blogSearch.trim()) params.set('search', blogSearch.trim());

      const res = await fetch(`/api/v1/blogs?${params.toString()}`);
      const result = await res.json();
      if (result.status === 'success' && result.data) {
        const blogs = result.data;
        const pg = result.pagination || { page: blogPage, limit: 10, total: blogs.length, totalPages: 1 };

        if (blogs.length > 0 && heroCard && blogCat === 'all' && blogPage === 1 && !blogSearch.trim()) {
          const hero = blogs[0];
          const heroUrl = buildBlogHref(hero);
          const heroImg = heroCard.querySelector('img');
          const heroCat = heroCard.querySelector('.card-category');
          const heroTitle = heroCard.querySelector('h2 a');
          const heroP = heroCard.querySelector('p');
          const heroCta = heroCard.querySelector('a.btn-primary-luxury');

          if (heroImg) heroImg.src = hero.cover_image || 'assets/card_1.jpg';
          if (heroCat) heroCat.innerHTML = `<i class="fa-regular fa-calendar"></i> ${formatBlogDate(hero.published_at)} • ${escapeBlogHtml(hero.author_name || 'AURALIÈ')}`;
          if (heroTitle) {
            heroTitle.textContent = hero.title;
            heroTitle.href = heroUrl;
          }
          if (heroP) heroP.textContent = hero.summary || '';
          if (heroCta) heroCta.href = heroUrl;
        }

        const gridBlogs = (blogCat === 'all' && blogPage === 1 && !blogSearch.trim() && blogs.length > 1) ? blogs.slice(1) : blogs;
        if (!gridBlogs.length) {
          grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:3rem 1rem;color:var(--text-muted);">Không tìm thấy bài viết nào phù hợp.</div>';
        } else {
          grid.innerHTML = gridBlogs.map(b => `
            <article class="fashion-card blog-post-item" data-category="${escapeBlogHtml(b.category)}">
              <div class="card-img-wrap" style="height: 240px;">
                <img src="${escapeBlogHtml(b.cover_image || 'assets/card_2.jpg')}" alt="${escapeBlogHtml(b.title)}">
                <span class="card-tag">${escapeBlogHtml(b.category || 'JOURNAL')}</span>
              </div>
              <div class="card-body">
                <div>
                  <span class="card-category"><i class="fa-regular fa-calendar"></i> ${formatBlogDate(b.published_at)} • ${escapeBlogHtml(b.author_name || 'AURALIÈ')}</span>
                  <h3 class="card-title" style="font-size: 1.1rem; margin-top: 0.3rem;"><a href="${buildBlogHref(b)}" style="color: inherit; text-decoration: none;">${escapeBlogHtml(b.title)}</a></h3>
                  <p style="font-size: 0.85rem; color: var(--text-muted); margin-top: 0.5rem; line-height: 1.6;">${escapeBlogHtml(b.summary || '')}</p>
                </div>
                <a href="${buildBlogHref(b)}" style="font-size: 0.8rem; font-weight: 700; color: var(--accent-gold); text-decoration: none; margin-top: 1rem; display: inline-block;">Đọc Tiếp <i class="fa-solid fa-chevron-right" style="font-size: 0.7rem;"></i></a>
              </div>
            </article>
          `).join('');
        }

        window.Commerce?.renderPagination?.(paginationEl, pg, nextPage => {
          void window.loadBlogPage(blogCat, nextPage, blogSearch);
          grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 'bài viết');
      }
    } catch (err) {
      console.error('Lỗi tải trang blog:', err);
    }
  };

  window.loadBlogDetailPage = async function() {
    const titleEl = document.getElementById('blog-detail-title');
    if (!titleEl) return;

    const params = new URLSearchParams(window.location.search);
    const idOrSlug = params.get('id') || params.get('slug');
    try {
      let blog = null;
      if (idOrSlug) {
        const res = await fetch(`/api/v1/blogs/${encodeURIComponent(idOrSlug)}`);
        const json = await res.json();
        if (json.status === 'success' && json.data) blog = json.data;
      } else {
        const res = await fetch('/api/v1/blogs?page=1&limit=1');
        const json = await res.json();
        if (json.status === 'success' && Array.isArray(json.data) && json.data.length) blog = json.data[0];
      }

      if (!blog) {
        titleEl.textContent = 'Không tìm thấy bài viết';
        const leadEl = document.getElementById('blog-detail-lead');
        if (leadEl) leadEl.textContent = 'Bài viết này không tồn tại hoặc đã được gỡ khỏi tạp chí.';
        return;
      }

      document.title = `${blog.title} - AURALIÈ Haute Couture`;
      const breadcrumbEl = document.getElementById('blog-detail-breadcrumb');
      const tagEl = document.getElementById('blog-detail-tag');
      const authorEl = document.getElementById('blog-detail-author');
      const dateEl = document.getElementById('blog-detail-date');
      const readEl = document.getElementById('blog-detail-readtime');
      const coverEl = document.getElementById('blog-detail-cover');
      const leadEl = document.getElementById('blog-detail-lead');
      const contentEl = document.getElementById('blog-detail-article-content');
      const avatarEl = document.getElementById('blog-detail-author-avatar');
      const bioNameEl = document.getElementById('blog-detail-author-bio-name');

      const authorName = blog.author_name || 'AURALIÈ Editorial';
      const initials = authorName.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'AU';
      const rawContent = String(blog.content || '').trim();
      const wordCount = (String(blog.summary || '') + ' ' + rawContent).trim().split(/\s+/).filter(Boolean).length;
      const readMinutes = Math.max(2, Math.ceil(wordCount / 180));

      if (breadcrumbEl) breadcrumbEl.textContent = blog.category || 'Tạp Chí';
      if (tagEl) tagEl.textContent = blog.category || 'JOURNAL';
      titleEl.textContent = blog.title;
      if (authorEl) authorEl.textContent = authorName;
      if (dateEl) dateEl.textContent = formatBlogDate(blog.published_at);
      if (readEl) readEl.textContent = `${readMinutes} phút đọc`;
      if (coverEl) {
        coverEl.src = blog.cover_image || 'assets/card_1.jpg';
        coverEl.alt = blog.title;
      }
      if (leadEl) leadEl.textContent = blog.summary || '';
      if (contentEl) {
        const paragraphs = rawContent ? rawContent.split(/\n{2,}/).filter(Boolean) : [];
        contentEl.innerHTML = paragraphs.length
          ? paragraphs.map(p => `<p>${escapeBlogHtml(p)}</p>`).join('')
          : '';
      }
      if (avatarEl) avatarEl.textContent = initials;
      if (bioNameEl) bioNameEl.textContent = authorName;

      const shopGrid = document.getElementById('blog-detail-shop-grid');
      if (shopGrid) {
        const prodRes = await fetch('/api/v1/products?page=1&limit=3');
        const prodJson = await prodRes.json();
        const products = (prodJson.status === 'success' && Array.isArray(prodJson.data)) ? prodJson.data.slice(0, 3) : [];
        shopGrid.innerHTML = products.length
          ? products.map(p => `
              <div class="fashion-card product-clickable" data-id="${Number(p.id)}" data-cat="${escapeBlogHtml(p.catSlug || '')}" data-title="${escapeBlogHtml(p.name)}" data-category="${escapeBlogHtml(p.category || 'Haute Couture')}" data-price-raw="${Number(p.price || 0)}" data-img="${escapeBlogHtml(p.img || 'assets/card_1.jpg')}">
                <div class="card-img-wrap" style="height: 200px;">
                  <img src="${escapeBlogHtml(p.img || 'assets/card_1.jpg')}" alt="${escapeBlogHtml(p.name)}">
                  ${p.tag ? `<span class="card-tag">${escapeBlogHtml(p.tag)}</span>` : ''}
                </div>
                <div class="card-body" style="padding: 1rem;">
                  <h4 class="card-title" style="font-size: 0.95rem;"><a href="index.html?search=${encodeURIComponent(p.name)}#catalog" style="color:inherit;text-decoration:none;">${escapeBlogHtml(p.name)}</a></h4>
                  <div class="card-price-row shop-look-price-row">
                    <span class="card-price shop-look-price">${Number(p.price || 0).toLocaleString('en-US')} ₫</span>
                    <button type="button" class="btn-add-cart shop-look-add-btn" aria-label="Thêm ${escapeBlogHtml(p.name)} vào giỏ hàng"><i class="fa-solid fa-bag-shopping"></i><span>Mua</span></button>
                  </div>
                </div>
              </div>
            `).join('')
          : '<p style="grid-column:1/-1;text-align:center;color:var(--text-muted);font-size:0.85rem;">Hiện chưa có sản phẩm gợi ý.</p>';
      }

      const relatedGrid = document.getElementById('blog-related-grid');
      if (relatedGrid) {
        const relRes = await fetch('/api/v1/blogs?page=1&limit=4');
        const relJson = await relRes.json();
        const related = (relJson.status === 'success' && Array.isArray(relJson.data))
          ? relJson.data.filter(item => Number(item.id) !== Number(blog.id)).slice(0, 3)
          : [];
        relatedGrid.innerHTML = related.length
          ? related.map(item => `
              <article class="fashion-card">
                <div class="card-img-wrap" style="height: 220px;">
                  <img src="${escapeBlogHtml(item.cover_image || 'assets/card_2.jpg')}" alt="${escapeBlogHtml(item.title)}">
                  <span class="card-tag">${escapeBlogHtml(item.category || 'JOURNAL')}</span>
                </div>
                <div class="card-body">
                  <div>
                    <span class="card-category"><i class="fa-regular fa-calendar"></i> ${formatBlogDate(item.published_at)}</span>
                    <h3 class="card-title" style="font-size: 1.05rem; margin-top: 0.3rem;"><a href="${buildBlogHref(item)}" style="color: inherit; text-decoration: none;">${escapeBlogHtml(item.title)}</a></h3>
                  </div>
                  <a href="${buildBlogHref(item)}" style="font-size: 0.8rem; font-weight: 700; color: var(--accent-gold); text-decoration: none; margin-top: 0.8rem; display: inline-block;">Đọc Tiếp <i class="fa-solid fa-chevron-right" style="font-size: 0.7rem;"></i></a>
                </div>
              </article>
            `).join('')
          : '';
      }
    } catch (err) {
      console.error('Lỗi tải chi tiết bài viết:', err);
      titleEl.textContent = 'Không thể tải bài viết';
    }
  };

  window.loadHomeJournal();
  window.loadBlogTrendingSidebar();
  window.loadBlogPage('all', 1, '');
  window.loadBlogDetailPage();

  // ==============================================================
  // Binds category tabs and search on blog page
  const blogTabBtns = document.querySelectorAll('.blog-tab-btn');
  blogTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      blogTabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const cat = btn.getAttribute('data-blog-cat') || 'all';
      window.loadBlogPage(cat, 1, blogSearch);
    });
  });

  const blogSearchInput = document.querySelector('.widget-search-form input');
  const blogSearchBtn = document.querySelector('.widget-search-form button');
  if (blogSearchInput) {
    const runBlogSearch = () => window.loadBlogPage(blogCat, 1, blogSearchInput.value.trim());
    blogSearchInput.addEventListener('keypress', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runBlogSearch();
      }
    });
    blogSearchBtn?.addEventListener('click', runBlogSearch);
  }

});
