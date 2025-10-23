document.addEventListener('DOMContentLoaded', () => {
  let entries = [];

  function loadAndRender() {
    chrome.storage.local.get(['entries'], res => {
      entries = res.entries || [];
      renderList(entries);
    });
  }

  function renderList(list) {
    const container = document.getElementById('entryList');
    container.innerHTML = '';
    if (list.length === 0) {
      container.innerHTML = '<div class="no-data">저장된 상품이 없습니다.</div>';
      return;
    }
    list.forEach((e, i) => {
      const card = document.createElement('div');
      card.className = 'product-card';
      card.dataset.idx = i;
      card.innerHTML = `
        <div class="actions">
          <button class="edit-btn" data-idx="${i}">편집</button>
          <button class="delete-btn" data-idx="${i}">삭제</button>
        </div>
        <h2>${e.name || '(상품명 없음)'}</h2>
        <div class="product-info">
          <p><strong>URL:</strong> <a href="${e.url}" target="_blank">${e.url}</a></p>
          <p><strong>가격:</strong> ${e.price || '-'}</p>
          <p><strong>연락처:</strong> ${e.contact || '-'}</p>
          <div class="tags">${(e.tags || []).map(tag => `<span class="tag">${tag}</span>`).join('')
        }</div>
          <p><strong>메모:</strong> ${e.memo || '-'}</p>
        </div>
        ${e.screenshot
          ? `<img src="${e.screenshot}" class="product-image" alt="상품 스크린샷">`
          : ''}
      `;
      container.appendChild(card);
    });
    attachEvents();
  }

  function attachEvents() {
    document.querySelectorAll('.delete-btn').forEach(btn => {
      btn.onclick = () => {
        const idx = +btn.dataset.idx;
        if (!confirm('정말 삭제하시겠습니까?')) return;
        entries.splice(idx, 1);
        chrome.storage.local.set({ entries }, loadAndRender);
      };
    });
    document.querySelectorAll('.edit-btn').forEach(btn => {
      btn.onclick = () => enterEditMode(+btn.dataset.idx);
    });
    document.getElementById('filterBtn').onclick = () => {
      const terms = document.getElementById('filterInput').value
        .split(',').map(t => t.trim()).filter(Boolean);
      renderList(terms.length
        ? entries.filter(e => terms.some(term => e.tags.includes(term)))
        : entries
      );
    };
    document.getElementById('resetBtn').onclick = () => {
      document.getElementById('filterInput').value = '';
      renderList(entries);
    };
    document.getElementById('exportAllBtn').onclick = () => exportEntries(entries);
    document.getElementById('exportSelectedBtn').onclick = () => {
      const sel = Array.from(document.querySelectorAll('.select-entry:checked'))
        .map(chk => entries[+chk.dataset.idx]);
      if (!sel.length) return alert('하나 이상 선택하세요.');
      exportEntries(sel);
    };
  }

  function enterEditMode(idx) {
    const e = entries[idx];
    const card = document.querySelector(`.product-card[data-idx="${idx}"]`);
    card.innerHTML = `
      <input class="edit-input" id="edit-name" value="${e.name}">
      <input class="edit-input" id="edit-url" value="${e.url}">
      <input class="edit-input" id="edit-price" value="${e.price}">
      <input class="edit-input" id="edit-contact" value="${e.contact}">
      <input class="edit-input" id="edit-tags" value="${e.tags.join(',')}">
      <textarea class="edit-input" id="edit-memo">${e.memo || ''}</textarea>
      <div style="margin-top:10px;">
        <button id="save-edit">저장</button>
        <button id="cancel-edit">취소</button>
      </div>
    `;
    card.querySelector('#save-edit').onclick = () => {
      e.name = card.querySelector('#edit-name').value;
      e.url = card.querySelector('#edit-url').value;
      e.price = card.querySelector('#edit-price').value;
      e.contact = card.querySelector('#edit-contact').value;
      e.tags = card.querySelector('#edit-tags').value
        .split(',').map(t => t.trim()).filter(Boolean);
      e.memo = card.querySelector('#edit-memo').value.trim();
      chrome.storage.local.set({ entries }, loadAndRender);
    };
    card.querySelector('#cancel-edit').onclick = loadAndRender;
  }

  async function exportEntries(list) {
    const meta = [];
    await Promise.all(list.map((e, i) => new Promise(res => {
      const img = new Image();
      img.onload = () => {
        const pad = 30;
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height + pad;
        const ctx = c.getContext('2d');
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(0, 0, c.width, pad);
        ctx.fillStyle = '#fff';
        ctx.font = '16px sans-serif';
        ctx.fillText(e.url, 10, pad - 10);
        ctx.drawImage(img, 0, pad);
        c.toBlob(b => {
          const d = e.timestamp.split('T')[0];
          const su = e.url.replace(/(^\w+:|\/\/)/, '')
            .replace(/[^a-zA-Z0-9]/g, '_')
            .substring(0, 50);
          const fn = `screenshot_${su}_${d}.png`;
          const u = URL.createObjectURL(b);
          const a = document.createElement('a');
          a.href = u; a.download = fn; a.click();
          URL.revokeObjectURL(u);
          meta.push({ ...e, screenshotFile: fn });
          res();
        });
      };
      img.src = e.screenshot;
    })));
    const bj = new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' });
    const uj = URL.createObjectURL(bj);
    const aj = document.createElement('a');
    aj.href = uj;
    aj.download = `data_${new Date().toISOString().split('T')[0]}.json`;
    aj.click();
    URL.revokeObjectURL(uj);
  }

  loadAndRender();
});
