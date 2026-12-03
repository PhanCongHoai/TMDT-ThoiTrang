// AURALIÈ Storefront - Lookbook Showcase Module
document.addEventListener('DOMContentLoaded', () => {
  // Lookbook Collection Tabs Filtering (collections.html)
  const collectionTabBtns = document.querySelectorAll('.collection-tabs .tab-btn');
  if (collectionTabBtns.length > 0) {
    collectionTabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        collectionTabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        const filterTab = btn.getAttribute('data-tab') || btn.textContent.trim().toLowerCase();
        const lookbookCards = document.querySelectorAll('main .fashion-card');

        lookbookCards.forEach(card => {
          if (filterTab === 'all' || filterTab.includes('tất cả')) {
            card.style.display = 'flex';
          } else {
            const cardTags = (card.getAttribute('data-tags') || '').toLowerCase();
            const cardCatText = card.textContent.toLowerCase();
            if (cardTags.includes(filterTab) || cardCatText.includes(filterTab)) {
              card.style.display = 'flex';
            } else {
              card.style.display = 'none';
            }
          }
        });
      });
    });
  }

  // ===================================================================
  // LOOKBOOK EDITORIAL SHOWCASE MODAL LOGIC (COLLECTIONS.HTML - HYDRATED FROM DB)
  // ===================================================================
  const lookbookData = [
    {
      id: 1,
      catSlug: 'vest-blazer',
      tag: 'BỘ SƯU TẬP #01',
      category: 'BỘ SƯU TẬP THU ĐÔNG',
      title: 'Tuyệt Tác May Đo Cashmere Thu Đông 2026',
      img: 'assets/products/vest_1_double_breasted.jpg',
      thumbs: ['assets/products/vest_1_double_breasted.jpg'],
      concept: 'Bản giao thoa tinh tế giữa phong cách may đo chuẩn quý tộc Châu Âu và chất liệu thượng hạng. Từng đường cắt cúp tạo phom dáng chuẩn mực, cân đối tỉ lệ cơ thể.',
      tailoring: 'Cắt cúp chuẩn 3D, đệm vai bán thủ công',
      fabric: 'Đang đồng bộ chất liệu từ Atelier...',
      palette: 'Than Đá Sẫm & Đen Tuyền',
      origin: 'Atelier AURALIÈ',
      stylist: 'Phối cùng áo sơ mi lụa Poplin trắng tinh khôi, cà vạt lụa dệt kim đen và giày Oxford da bê.',
      shopLink: 'index.html?category=vest-blazer#catalog'
    },
    {
      id: 2,
      catSlug: 'vay-dam',
      tag: 'BỘ SƯU TẬP #02',
      category: 'SÀN DIỄN THỜI TRANG CAO CẤP',
      title: 'Đầm Lụa Dạ Hội Auralia Thượng Hạng',
      img: 'assets/products/dress_1_silk_minimalist.jpg',
      thumbs: ['assets/products/dress_1_silk_minimalist.jpg'],
      concept: 'Tuyệt phẩm đầm dạ hội dệt từ lụa tơ tằm nguyên bản cao cấp, áp dụng kỹ thuật tạo nếp trực tiếp trên phom ma-nơ-canh.',
      tailoring: 'Tạo phom 3D Thời Trang Cao Cấp Paris',
      fabric: 'Đang đồng bộ chất liệu từ Atelier...',
      palette: 'Đen Huyền Bí & Ánh Kim Vàng 18K',
      origin: 'Atelier AURALIÈ',
      stylist: 'Hoàn hảo khi kết hợp cùng trang sức tối giản và ví cầm tay cho các đêm tiệc.',
      shopLink: 'index.html?category=vay-dam#catalog'
    },
    {
      id: 3,
      catSlug: 'ao-khoac',
      tag: 'BỘ SƯU TẬP #03',
      category: 'BỘ SƯU TẬP TỐI GIẢN',
      title: 'Áo Khoác & Len Dệt Kim Thanh Lịch',
      img: 'assets/products/coat_1_cashmere_sweater.jpg',
      thumbs: ['assets/products/coat_1_cashmere_sweater.jpg'],
      concept: 'Biểu tượng của phong cách sang trọng thầm lặng với phom dáng thả lỏng tinh tế và chất liệu giữ ấm cao cấp.',
      tailoring: 'May thủ công hai mặt liền mạch',
      fabric: 'Đang đồng bộ chất liệu từ Atelier...',
      palette: 'Yến Mạch Ấm, Cát Tự Nhiên & Trắng Ngọc Trai',
      origin: 'Atelier AURALIÈ',
      stylist: 'Phối cùng quần âu ống rộng lụa tơ tằm hoặc bốt da lộn cổ thấp.',
      shopLink: 'index.html?category=ao-khoac#catalog'
    },
    {
      id: 4,
      catSlug: 'tui-xach',
      tag: 'BỘ SƯU TẬP #04',
      category: 'PHỤ KIỆN DA XA XỈ',
      title: 'Đồ Da Di Sản Chế Tác Thủ Công',
      img: 'assets/products/bag_1_heritage_tan_handbag.jpg',
      thumbs: ['assets/products/bag_1_heritage_tan_handbag.jpg'],
      concept: 'Bộ sưu tập đồ da thủ công trường tồn với thời gian, kết hợp chi tiết kim loại đúc đặc mạ vàng.',
      tailoring: 'Khâu tay thủ công mũi yên ngựa truyền thống',
      fabric: 'Đang đồng bộ chất liệu từ Atelier...',
      palette: 'Nâu Caramel Cognac & Khóa Mạ Vàng 18K',
      origin: 'Atelier AURALIÈ',
      stylist: 'Điểm nhấn hoàn hảo cho cả trang phục công sở lẫn dạo phố cuối tuần.',
      shopLink: 'index.html?category=tui-xach#catalog'
    },
    {
      id: 5,
      catSlug: 'vest-blazer',
      keyword: 'blazer',
      tag: 'BỘ SƯU TẬP #05',
      category: 'THỜI TRANG NỮ MAY ĐO QUYỀN LỰC',
      title: 'Blazer & Vest Nữ Quyền Lực Hiện Đại',
      img: 'assets/products/vest_2_black_blazer.jpg',
      thumbs: ['assets/products/vest_2_black_blazer.jpg'],
      concept: 'Thiết kế bộ vest tôn vinh khí chất và đường vai sắc gọn kết hợp đường eo chiết lượn sóng.',
      tailoring: 'Cắt May Đo Riêng Chuẩn Phom Savile Row',
      fabric: 'Đang đồng bộ chất liệu từ Atelier...',
      palette: 'Than Đá Cổ Điển & Trắng Ngà Tinh Khôi',
      origin: 'Atelier AURALIÈ',
      stylist: 'Kết hợp cùng áo lụa cổ chữ V và giày cao gót mũi nhọn.',
      shopLink: 'index.html?search=Blazer#catalog'
    },
    {
      id: 6,
      catSlug: 'giay-phu-kien',
      tag: 'BỘ SƯU TẬP #06',
      category: 'GIÀY DI SẢN',
      title: 'Giày Da Tinh Chế',
      img: 'assets/card_4.jpg',
      thumbs: ['assets/card_4.jpg'],
      concept: 'Hoàn thiện phong thái thượng lưu với những đôi giày da và phụ kiện chế tác tinh xảo.',
      tailoring: 'Đóng đế Goodyear & hoàn thiện thủ công',
      fabric: 'Đang đồng bộ chất liệu từ Atelier...',
      palette: 'Đen Tuyền, Đỏ Bordeaux & Ánh Kim',
      origin: 'Atelier AURALIÈ',
      stylist: 'Kết hợp đồng bộ cùng túi xách da thủ công và trang phục dạ tiệc.',
      shopLink: 'index.html?category=giay-phu-kien#catalog'
    }
  ];

  async function hydrateLookbookFromDb() {
    if (!document.querySelector('.lookbook-card')) return;
    try {
      const res = await fetch('/api/v1/products?page=1&limit=50');
      const json = await res.json();
      if (json.status !== 'success' || !Array.isArray(json.data) || !json.data.length) return;

      const products = json.data;
      lookbookData.forEach(item => {
        const matched = products.filter(p => {
          const sameCat = !item.catSlug || p.catSlug === item.catSlug;
          const hasKw = !item.keyword || String(p.name || '').toLowerCase().includes(item.keyword);
          return sameCat && hasKw;
        });
        const pool = matched.length ? matched : products.filter(p => p.catSlug === item.catSlug);
        if (!pool.length) return;

        const imgs = [...new Set(pool.map(p => p.img).filter(Boolean))].slice(0, 4);
        if (imgs.length) {
          item.img = imgs[0];
          item.thumbs = imgs;
        }
        const materials = [...new Set(pool.map(p => p.material).filter(Boolean))];
        const origins = [...new Set(pool.map(p => p.origin).filter(Boolean))];
        const fits = [...new Set(pool.map(p => p.fit).filter(Boolean))];
        if (materials.length) item.fabric = materials.slice(0, 2).join(' · ');
        if (origins.length) item.origin = origins.slice(0, 2).join(' · ');
        if (fits.length) item.tailoring = fits.slice(0, 2).join(' · ');
        item.concept = `Tuyển chọn ${pool.length} thiết kế đang có sẵn tại AURALIÈ (${pool.slice(0, 3).map(p => p.name).join(', ')}).`;

        const card = document.querySelector(`.lookbook-card[data-lookbook-id="${item.id}"]`);
        if (card) {
          const imgEl = card.querySelector('.card-img-wrap img');
          const titleEl = card.querySelector('.card-title');
          const catEl = card.querySelector('.card-category');
          const descEl = card.querySelector('.card-body p');
          if (imgEl && item.img) {
            imgEl.src = item.img;
            imgEl.alt = pool[0].name || item.title;
          }
          if (catEl && pool[0].category) catEl.textContent = `${pool[0].category} (${pool.length} MẪU)`;
          if (titleEl && pool[0].name) titleEl.textContent = item.title;
          if (descEl) descEl.textContent = `Nổi bật: ${pool.slice(0, 2).map(p => `${p.name} (${Number(p.price || 0).toLocaleString('vi-VN')} ₫)`).join(' • ')}`;
        }
      });
    } catch (err) {
      console.error('Lỗi đồng bộ Lookbook từ CSDL:', err);
    }
  }
  void hydrateLookbookFromDb();

  let currentLookbookIndex = 0;
  const lookbookModal = document.getElementById('lookbook-modal');
  const closeLookbookBtn = document.getElementById('close-lookbook-modal');

  window.openLookbookModal = function(id) {
    if (!lookbookModal) return;
    const index = lookbookData.findIndex(item => item.id == id);
    if (index === -1) return;
    currentLookbookIndex = index;
    renderLookbookDetail(lookbookData[index]);
    lookbookModal.classList.add('active');
    document.body.style.overflow = 'hidden';
  };

  window.closeLookbookModal = function() {
    if (!lookbookModal) return;
    lookbookModal.classList.remove('active');
    document.body.style.overflow = '';
  };

  function renderLookbookDetail(data) {
    const imgElem = document.getElementById('lookbook-modal-img');
    const tagElem = document.getElementById('lookbook-modal-tag');
    const catElem = document.getElementById('lookbook-modal-category');
    const titleElem = document.getElementById('lookbook-modal-title');
    const conceptElem = document.getElementById('lookbook-modal-concept');
    const tailoringElem = document.getElementById('lookbook-modal-tailoring');
    const fabricElem = document.getElementById('lookbook-modal-fabric');
    const paletteElem = document.getElementById('lookbook-modal-palette');
    const originElem = document.getElementById('lookbook-modal-origin');
    const stylistElem = document.getElementById('lookbook-modal-stylist');
    const thumbsContainer = document.getElementById('lookbook-modal-thumbs');
    const shopBtn = document.getElementById('lookbook-shop-collection-btn');
    const counterElem = document.getElementById('lookbook-counter-indicator');

    if (imgElem) imgElem.src = data.img;
    if (tagElem) tagElem.textContent = data.tag;
    if (catElem) catElem.textContent = data.category;
    if (titleElem) titleElem.textContent = data.title;
    if (conceptElem) conceptElem.textContent = data.concept;
    if (tailoringElem) tailoringElem.textContent = data.tailoring;
    if (fabricElem) fabricElem.textContent = data.fabric;
    if (paletteElem) paletteElem.textContent = data.palette;
    if (originElem) originElem.textContent = data.origin;
    if (stylistElem) stylistElem.textContent = data.stylist;
    if (counterElem) counterElem.textContent = `0${data.id} / 0${lookbookData.length}`;
    if (shopBtn) shopBtn.href = data.shopLink || 'index.html#catalog';

    if (thumbsContainer) {
      thumbsContainer.innerHTML = '';
      data.thumbs.forEach((thumbSrc, idx) => {
        const thumbImg = document.createElement('img');
        thumbImg.src = thumbSrc;
        thumbImg.className = 'lookbook-thumb-img' + (idx === 0 ? ' active' : '');
        thumbImg.alt = `${data.title} góc ${idx + 1}`;
        thumbImg.addEventListener('click', () => {
          if (imgElem) imgElem.src = thumbSrc;
          thumbsContainer.querySelectorAll('.lookbook-thumb-img').forEach(t => t.classList.remove('active'));
          thumbImg.classList.add('active');
        });
        thumbsContainer.appendChild(thumbImg);
      });
    }
  }

  // Bind Lookbook event listeners on collections.html
  if (lookbookModal) {
    if (closeLookbookBtn) {
      closeLookbookBtn.addEventListener('click', window.closeLookbookModal);
    }

    lookbookModal.addEventListener('click', (e) => {
      if (e.target === lookbookModal) {
        window.closeLookbookModal();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (!lookbookModal.classList.contains('active')) return;
      if (e.key === 'Escape') {
        window.closeLookbookModal();
      } else if (e.key === 'ArrowLeft') {
        currentLookbookIndex = (currentLookbookIndex - 1 + lookbookData.length) % lookbookData.length;
        renderLookbookDetail(lookbookData[currentLookbookIndex]);
      } else if (e.key === 'ArrowRight') {
        currentLookbookIndex = (currentLookbookIndex + 1) % lookbookData.length;
        renderLookbookDetail(lookbookData[currentLookbookIndex]);
      }
    });

    const prevBtn = document.getElementById('lookbook-prev-btn');
    const nextBtn = document.getElementById('lookbook-next-btn');

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        currentLookbookIndex = (currentLookbookIndex - 1 + lookbookData.length) % lookbookData.length;
        renderLookbookDetail(lookbookData[currentLookbookIndex]);
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        currentLookbookIndex = (currentLookbookIndex + 1) % lookbookData.length;
        renderLookbookDetail(lookbookData[currentLookbookIndex]);
      });
    }

    // Attach click listeners to .btn-explore-lookbook and lookbook cards
    document.querySelectorAll('.btn-explore-lookbook').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = btn.getAttribute('data-lookbook-id') || 1;
        window.openLookbookModal(id);
      });
    });

    document.querySelectorAll('.lookbook-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) return;
        const id = card.getAttribute('data-lookbook-id') || 1;
        window.openLookbookModal(id);
      });
    });
  }

});
