const CATEGORY_LABELS = {
  avatar: "人物原始图",
  top: "上装",
  bottom: "下装",
  shoes: "鞋子",
  inner: "内搭",
  accessory: "配饰",
};

const GARMENT_TABS = ["top", "bottom", "shoes", "inner", "accessory"];

const state = {
  config: null,
  assets: [],
  generations: [],
  favorites: [],
  activeCategory: "top",
  selectedAvatarId: null,
  refAvatarIds: [],
  slots: {
    top: null,
    inner: null,
    bottom: null,
    shoes: null,
    accessories: [],
  },
  activeGenerationId: null,
  activeFavoritePreview: null,
  viewMode: "generated", // generated | original | compare
  isGenerating: false,
  pendingFavoriteMode: null, // 'recipe' | 'generation'
  draftCustomModels: [],
};

// DOM references
const el = {
  openSettingsBtn: document.getElementById("openSettingsBtn"),
  modelSelect: document.getElementById("modelSelect"),
  sizeSelect: document.getElementById("sizeSelect"),
  ratioSelect: document.getElementById("ratioSelect"),
  openLookbookBtn: document.getElementById("openLookbookBtn"),
  lookbookCount: document.getElementById("lookbookCount"),

  uploadAvatarBtn: document.getElementById("uploadAvatarBtn"),
  avatarFileInput: document.getElementById("avatarFileInput"),
  avatarGrid: document.getElementById("avatarGrid"),

  wardrobePanel: document.getElementById("wardrobePanel"),
  wardrobeHint: document.getElementById("wardrobeHint"),
  uploadGarmentBtn: document.getElementById("uploadGarmentBtn"),
  garmentFileInput: document.getElementById("garmentFileInput"),
  categoryTabs: document.getElementById("categoryTabs"),
  wardrobeGrid: document.getElementById("wardrobeGrid"),

  activeSlotsList: document.getElementById("activeSlotsList"),
  saveRecipeBtn: document.getElementById("saveRecipeBtn"),
  clearSlotsBtn: document.getElementById("clearSlotsBtn"),

  canvasToolbar: document.getElementById("canvasToolbar"),
  viewModeGroup: document.getElementById("viewModeGroup"),
  favoriteResultBtn: document.getElementById("favoriteResultBtn"),
  downloadResultBtn: document.getElementById("downloadResultBtn"),
  canvasEmpty: document.getElementById("canvasEmpty"),
  singleViewWrap: document.getElementById("singleViewWrap"),
  singleViewImg: document.getElementById("singleViewImg"),
  singleViewBadge: document.getElementById("singleViewBadge"),
  compareViewWrap: document.getElementById("compareViewWrap"),
  compareFrame: document.getElementById("compareFrame"),
  compareGeneratedImg: document.getElementById("compareGeneratedImg"),
  compareOriginalImg: document.getElementById("compareOriginalImg"),
  compareDivider: document.getElementById("compareDivider"),
  compareRange: document.getElementById("compareRange"),

  loadingOverlay: document.getElementById("loadingOverlay"),
  loadingTitle: document.getElementById("loadingTitle"),
  loadingTimer: document.getElementById("loadingTimer"),

  historyStrip: document.getElementById("historyStrip"),
  historyList: document.getElementById("historyList"),
  userPromptInput: document.getElementById("userPromptInput"),
  viewSystemPromptBtn: document.getElementById("viewSystemPromptBtn"),
  refineBtn: document.getElementById("refineBtn"),
  generateBtn: document.getElementById("generateBtn"),

  lookbookBackdrop: document.getElementById("lookbookBackdrop"),
  lookbookDrawer: document.getElementById("lookbookDrawer"),
  closeLookbookBtn: document.getElementById("closeLookbookBtn"),
  lookbookList: document.getElementById("lookbookList"),

  lightboxModal: document.getElementById("lightboxModal"),
  lightboxTitle: document.getElementById("lightboxTitle"),
  lightboxImg: document.getElementById("lightboxImg"),
  closeLightboxBtn: document.getElementById("closeLightboxBtn"),

  systemPromptModal: document.getElementById("systemPromptModal"),
  systemPromptContent: document.getElementById("systemPromptContent"),
  closeSystemPromptBtn: document.getElementById("closeSystemPromptBtn"),

  saveFavoriteModal: document.getElementById("saveFavoriteModal"),
  saveFavoriteModalTitle: document.getElementById("saveFavoriteModalTitle"),
  favoriteTitleInput: document.getElementById("favoriteTitleInput"),
  includeResultWrap: document.getElementById("includeResultWrap"),
  includeResultCheckbox: document.getElementById("includeResultCheckbox"),
  favoritesDirLabel: document.getElementById("favoritesDirLabel"),
  closeSaveFavoriteBtn: document.getElementById("closeSaveFavoriteBtn"),
  cancelSaveFavoriteBtn: document.getElementById("cancelSaveFavoriteBtn"),
  confirmSaveFavoriteBtn: document.getElementById("confirmSaveFavoriteBtn"),

  settingsModal: document.getElementById("settingsModal"),
  closeSettingsBtn: document.getElementById("closeSettingsBtn"),
  cancelSettingsBtn: document.getElementById("cancelSettingsBtn"),
  saveSettingsBtn: document.getElementById("saveSettingsBtn"),
  geminiKeyHint: document.getElementById("geminiKeyHint"),
  geminiKeyInput: document.getElementById("geminiKeyInput"),
  geminiBaseUrlInput: document.getElementById("geminiBaseUrlInput"),
  geminiProtocolSelect: document.getElementById("geminiProtocolSelect"),
  openaiKeyHint: document.getElementById("openaiKeyHint"),
  openaiKeyInput: document.getElementById("openaiKeyInput"),
  openaiBaseUrlInput: document.getElementById("openaiBaseUrlInput"),
  customModelsList: document.getElementById("customModelsList"),
  customModelIdInput: document.getElementById("customModelIdInput"),
  customModelProviderSelect: document.getElementById("customModelProviderSelect"),
  addCustomModelBtn: document.getElementById("addCustomModelBtn"),

  toast: document.getElementById("toast"),
};

let toastTimer = null;
let loadingInterval = null;

function showToast(message, duration = 2600) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, duration);
}

async function apiJson(url, options = {}) {
  const res = await fetch(url, options);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const detail = data?.detail || `请求失败 (${res.status})`;
    throw new Error(detail);
  }
  return data;
}

function getAssetById(id) {
  return state.assets.find((a) => a.id === id) || null;
}

function getActiveGeneration() {
  return state.generations.find((g) => g.id === state.activeGenerationId) || null;
}

function getActiveDisplayResult() {
  return getActiveGeneration() || state.activeFavoritePreview;
}

function formatDate(iso) {
  try {
    const d = new Date(iso);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

// --- Initialization ---
async function init() {
  bindEvents();
  try {
    const [cfg, assetRes, genRes, favRes] = await Promise.all([
      apiJson("/api/config"),
      apiJson("/api/assets"),
      apiJson("/api/generations?limit=30"),
      apiJson("/api/favorites"),
    ]);

    state.config = cfg;
    state.assets = assetRes.items || [];
    state.generations = genRes.items || [];
    state.favorites = favRes.items || [];

    populateConfigControls(cfg);

    // Auto-select most recent avatar if available
    const avatars = state.assets.filter((a) => a.category === "avatar");
    if (avatars.length > 0) {
      state.selectedAvatarId = avatars[0].id;
    }

    if (state.generations.length > 0) {
      state.activeGenerationId = state.generations[0].id;
    }

    renderAll();
  } catch (err) {
    showToast(`初始化失败：${err.message}`, 4000);
  }
}

function getSelectedModelObj() {
  const models = state.config?.models || [];
  return models.find((m) => m.id === el.modelSelect.value) || models[0] || null;
}

function updateApiStatusPill() {
  const settings = state.config?.settings;
  if (!settings) return;
  const currentModel = getSelectedModelObj();
  const provider = currentModel?.provider || "gemini";

  if (provider === "gemini") {
    if (settings.gemini_configured) {
      const via = settings.gemini_base_url ? "中转" : "官方";
      el.openSettingsBtn.textContent = `Gemini 已就绪 (${via}) · 设置`;
      el.openSettingsBtn.className = "status-pill status-btn ok";
    } else {
      el.openSettingsBtn.textContent = "配置 Gemini / 中转站 API";
      el.openSettingsBtn.className = "status-pill status-btn warn";
    }
  } else {
    if (settings.openai_configured) {
      const via =
        settings.openai_base_url && !settings.openai_base_url.includes("api.openai.com")
          ? "中转"
          : "OpenAI";
      el.openSettingsBtn.textContent = `${via} 已就绪 · 设置`;
      el.openSettingsBtn.className = "status-pill status-btn ok";
    } else {
      el.openSettingsBtn.textContent = "配置 OpenAI / 中转站 API";
      el.openSettingsBtn.className = "status-pill status-btn warn";
    }
  }
}

function populateConfigControls(cfg, preserveModel = false) {
  const prevModel = preserveModel ? el.modelSelect.value : null;

  // Group models by provider group for clean dropdown navigation
  const groups = new Map();
  for (const m of cfg.models || []) {
    const grp = m.group || "其他模型";
    if (!groups.has(grp)) groups.set(grp, []);
    groups.get(grp).push(m);
  }

  el.modelSelect.innerHTML = Array.from(groups.entries())
    .map(
      ([grpName, items]) =>
        `<optgroup label="${escapeHtml(grpName)}">${items
          .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.label)}</option>`)
          .join("")}</optgroup>`
    )
    .join("");

  const availableIds = new Set((cfg.models || []).map((m) => m.id));
  if (prevModel && availableIds.has(prevModel)) {
    el.modelSelect.value = prevModel;
  } else {
    el.modelSelect.value = cfg.default_model;
  }

  if (!preserveModel) {
    el.sizeSelect.innerHTML = cfg.image_sizes
      .map((s) => `<option value="${s}">${s}</option>`)
      .join("");
    el.sizeSelect.value = "1K";

    el.ratioSelect.innerHTML = cfg.aspect_ratios
      .map((r) => `<option value="${r}">${r === "auto" ? "原图比例" : r}</option>`)
      .join("");
    el.ratioSelect.value = "auto";
  }

  el.systemPromptContent.textContent = cfg.default_system_prompt;
  if (el.favoritesDirLabel && cfg.favorites_dir_label) {
    el.favoritesDirLabel.textContent = cfg.favorites_dir_label;
  }
  updateApiStatusPill();
}

// --- Rendering ---
function renderAll() {
  renderAvatars();
  renderWardrobeTabs();
  renderWardrobeGrid();
  renderActiveSlots();
  renderCanvas();
  renderHistory();
  renderLookbook();
  updateActionButtons();
}

function renderAvatars() {
  const avatars = state.assets.filter((a) => a.category === "avatar");
  if (avatars.length === 0) {
    el.avatarGrid.innerHTML = `
      <div class="thumb-empty" data-trigger-upload="avatar">
        点击或拖拽上传你的全身照 / 正脸照
      </div>
    `;
    return;
  }

  el.avatarGrid.innerHTML = avatars
    .map((item) => {
      const isMain = state.selectedAvatarId === item.id;
      const isRef = state.refAvatarIds.includes(item.id);
      const cls = isMain ? "selected-main" : isRef ? "selected-ref" : "";
      const badge = isMain
        ? `<span class="card-badge">主图</span>`
        : isRef
        ? `<span class="card-badge ref">参考</span>`
        : "";
      const refBtn = isMain
        ? ""
        : `<button class="ref-toggle-btn" data-toggle-ref="${item.id}" type="button">${isRef ? "取消参考" : "+参考"}</button>`;

      return `
        <div class="asset-card ${cls}" data-select-avatar="${item.id}">
          ${badge}
          <div class="card-actions">
            <button class="card-mini-btn" data-zoom-id="${item.id}" title="放大预览" type="button">⤢</button>
            <button class="card-mini-btn" data-delete-asset="${item.id}" title="删除" type="button">×</button>
          </div>
          <div class="asset-thumb-box">
            <img src="${item.url}" alt="${escapeHtml(item.name)}" loading="lazy" />
          </div>
          ${refBtn}
          <div class="asset-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
        </div>
      `;
    })
    .join("");
}

function renderWardrobeTabs() {
  el.uploadGarmentBtn.textContent = `+ 上传${CATEGORY_LABELS[state.activeCategory]}`;
  el.wardrobeHint.textContent =
    state.activeCategory === "accessory"
      ? "配饰支持多选（最多 4 件）· 再次点击取消"
      : "点击选中上身 · 再次点击取消（可留空）";

  for (const cat of GARMENT_TABS) {
    const count = state.assets.filter((a) => a.category === cat).length;
    const countEl = el.categoryTabs.querySelector(`[data-count-for="${cat}"]`);
    if (countEl) countEl.textContent = count;

    const hasActive =
      cat === "accessory"
        ? state.slots.accessories.length > 0
        : Boolean(state.slots[cat]);
    const dotEl = el.categoryTabs.querySelector(`[data-dot-for="${cat}"]`);
    if (dotEl) dotEl.classList.toggle("visible", hasActive);

    const btn = el.categoryTabs.querySelector(`[data-category="${cat}"]`);
    if (btn) btn.classList.toggle("active", state.activeCategory === cat);
  }
}

function renderWardrobeGrid() {
  const items = state.assets.filter((a) => a.category === state.activeCategory);
  if (items.length === 0) {
    el.wardrobeGrid.innerHTML = `
      <div class="thumb-empty" data-trigger-upload="${state.activeCategory}">
        暂无${CATEGORY_LABELS[state.activeCategory]}，点击或拖拽图片到此上传
      </div>
    `;
    return;
  }

  el.wardrobeGrid.innerHTML = items
    .map((item) => {
      const isSelected =
        item.category === "accessory"
          ? state.slots.accessories.includes(item.id)
          : state.slots[item.category] === item.id;
      return `
        <div class="asset-card ${isSelected ? "selected-main" : ""}" data-select-garment="${item.id}" data-garment-cat="${item.category}">
          ${isSelected ? `<span class="card-badge">已选</span>` : ""}
          <div class="card-actions">
            <button class="card-mini-btn" data-zoom-id="${item.id}" title="放大预览" type="button">⤢</button>
            <button class="card-mini-btn" data-delete-asset="${item.id}" title="删除" type="button">×</button>
          </div>
          <div class="asset-thumb-box">
            <img src="${item.url}" alt="${escapeHtml(item.name)}" loading="lazy" />
          </div>
          <div class="asset-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
        </div>
      `;
    })
    .join("");
}

function renderActiveSlots() {
  const chips = [];

  // Avatar chip
  const avatar = getAssetById(state.selectedAvatarId);
  const refSuffix = state.refAvatarIds.length ? ` +${state.refAvatarIds.length}参考` : "";
  if (avatar) {
    chips.push(`
      <div class="slot-chip filled">
        <img class="slot-chip-thumb" src="${avatar.url}" alt="主图" />
        <span>主图${refSuffix}</span>
      </div>
    `);
  } else {
    chips.push(`
      <div class="slot-chip">
        <span class="slot-chip-placeholder">人</span>
        <span>未选人物</span>
      </div>
    `);
  }

  // Primary garment slots
  for (const key of ["top", "bottom", "shoes", "inner"]) {
    const asset = getAssetById(state.slots[key]);
    if (asset) {
      chips.push(`
        <div class="slot-chip filled">
          <img class="slot-chip-thumb" src="${asset.url}" alt="${CATEGORY_LABELS[key]}" />
          <span>${CATEGORY_LABELS[key]}</span>
          <button class="slot-chip-remove" data-clear-slot="${key}" title="移除" type="button">×</button>
        </div>
      `);
    } else if (key !== "inner") {
      chips.push(`
        <div class="slot-chip">
          <span class="slot-chip-placeholder">${CATEGORY_LABELS[key][0]}</span>
          <span>${CATEGORY_LABELS[key]}</span>
        </div>
      `);
    }
  }

  // Accessories chips
  for (const accId of state.slots.accessories) {
    const asset = getAssetById(accId);
    if (asset) {
      chips.push(`
        <div class="slot-chip filled">
          <img class="slot-chip-thumb" src="${asset.url}" alt="配饰" />
          <span>配饰</span>
          <button class="slot-chip-remove" data-clear-accessory="${accId}" title="移除" type="button">×</button>
        </div>
      `);
    }
  }

  el.activeSlotsList.innerHTML = chips.join("");
}

function renderCanvas() {
  const result = getActiveDisplayResult();
  const avatar = getAssetById(result ? result.avatar_id : state.selectedAvatarId);

  if (!result) {
    el.canvasToolbar.hidden = true;
    el.compareViewWrap.hidden = true;

    if (avatar) {
      el.canvasEmpty.hidden = true;
      el.singleViewWrap.hidden = false;
      el.singleViewImg.src = avatar.url;
      el.singleViewBadge.textContent = "人物主底图预览 · 选择服饰后点击「生成穿搭」";
      el.singleViewBadge.hidden = false;
    } else {
      el.canvasEmpty.hidden = false;
      el.singleViewWrap.hidden = true;
      el.singleViewBadge.hidden = true;
    }
    return;
  }

  el.canvasEmpty.hidden = true;
  el.canvasToolbar.hidden = false;
  el.downloadResultBtn.href = result.url;
  el.downloadResultBtn.download = `outfit_${result.id.slice(0, 8)}.png`;

  // Update segmented view mode buttons
  el.viewModeGroup.querySelectorAll(".seg-btn").forEach((btn) => {
    const mode = btn.dataset.mode;
    btn.classList.toggle("active", mode === state.viewMode);
    if ((mode === "original" || mode === "compare") && !avatar) {
      btn.disabled = true;
    } else {
      btn.disabled = false;
    }
  });

  if (state.viewMode === "compare" && avatar) {
    el.singleViewWrap.hidden = true;
    el.compareViewWrap.hidden = false;
    el.compareGeneratedImg.src = result.url;
    el.compareOriginalImg.src = avatar.url;
    layoutCompareFrame();
    syncCompareOverlay();
  } else {
    el.compareViewWrap.hidden = true;
    el.singleViewWrap.hidden = false;
    if (state.viewMode === "original" && avatar) {
      el.singleViewImg.src = avatar.url;
      el.singleViewBadge.textContent = "原始底图";
      el.singleViewBadge.hidden = false;
    } else {
      el.singleViewImg.src = result.url;
      el.singleViewBadge.textContent = result.favorite_id
        ? `已加载收藏穿搭 · ${result.title}`
        : `${result.model} · ${result.image_size} · ${result.aspect_ratio}`;
      el.singleViewBadge.hidden = false;
    }
  }
}

function layoutCompareFrame() {
  if (el.compareViewWrap.hidden) return;
  const natW = el.compareGeneratedImg.naturalWidth || el.compareOriginalImg.naturalWidth;
  const natH = el.compareGeneratedImg.naturalHeight || el.compareOriginalImg.naturalHeight;
  if (!natW || !natH) return;

  const cs = window.getComputedStyle(el.compareViewWrap);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const availW = Math.max(1, el.compareViewWrap.clientWidth - padX);
  const availH = Math.max(1, el.compareViewWrap.clientHeight - padY);

  const scale = Math.min(availW / natW, availH / natH);
  const boxW = Math.max(1, Math.floor(natW * scale));
  const boxH = Math.max(1, Math.floor(natH * scale));

  el.compareFrame.style.width = `${boxW}px`;
  el.compareFrame.style.height = `${boxH}px`;
}

function syncCompareOverlay() {
  const val = Number(el.compareRange.value);
  el.compareOriginalImg.style.clipPath = `inset(0 ${100 - val}% 0 0)`;
  el.compareDivider.style.left = `${val}%`;
}

function renderHistory() {
  if (state.generations.length === 0) {
    el.historyStrip.hidden = true;
    return;
  }
  el.historyStrip.hidden = false;
  el.historyList.innerHTML = state.generations
    .map((gen) => {
      const active = gen.id === state.activeGenerationId ? "active" : "";
      return `
        <div class="history-item ${active}" data-select-gen="${gen.id}" title="${formatDate(gen.created_at)} · ${gen.model}">
          <img src="${gen.url}" alt="历史效果图" loading="lazy" />
          <button class="history-del" data-delete-gen="${gen.id}" title="删除记录" type="button">×</button>
        </div>
      `;
    })
    .join("");
}

function renderLookbook() {
  el.lookbookCount.textContent = state.favorites.length;
  if (state.favorites.length === 0) {
    el.lookbookList.innerHTML = `
      <div class="lookbook-empty">
        暂无收藏穿搭。<br/>可点击「保存搭配」存下配方，或生成后点击「收藏穿搭」。
      </div>
    `;
    return;
  }

  el.lookbookList.innerHTML = state.favorites
    .map((fav) => {
      const assetsMap = fav.resolved_assets || {};
      const recipeAssets = [];
      const slots = fav.slots || {};
      for (const k of ["top", "inner", "bottom", "shoes"]) {
        if (slots[k] && assetsMap[slots[k]]) recipeAssets.push(assetsMap[slots[k]]);
      }
      for (const aid of slots.accessories || []) {
        if (assetsMap[aid]) recipeAssets.push(assetsMap[aid]);
      }

      let coverHtml = "";
      if (fav.preview_url) {
        coverHtml = `<img src="${fav.preview_url}" alt="${escapeHtml(fav.title)}" />`;
      } else if (recipeAssets.length > 0) {
        const imgs = recipeAssets
          .slice(0, 4)
          .map((a) => `<img src="${a.url}" alt="" />`)
          .join("");
        coverHtml = `<div class="lookbook-collage">${imgs}</div>`;
      } else {
        coverHtml = `<div class="lookbook-collage"></div>`;
      }

      const thumbsHtml = recipeAssets
        .map((a) => `<img src="${a.url}" title="${escapeHtml(a.name)}" alt="" />`)
        .join("");

      const promptHtml = fav.user_prompt
        ? `<div class="lookbook-prompt">${escapeHtml(fav.user_prompt)}</div>`
        : "";

      return `
        <div class="lookbook-card">
          <div class="lookbook-card-main">
            <div class="lookbook-cover" ${fav.preview_url ? `data-zoom-url="${fav.preview_url}" data-zoom-title="${escapeHtml(fav.title)}"` : ""}>
              ${coverHtml}
            </div>
            <div class="lookbook-info">
              <div class="lookbook-title">${escapeHtml(fav.title)}</div>
              <div class="lookbook-date">${formatDate(fav.created_at)} · ${fav.preview_url ? "已生成成品" : "固定搭配配方"}</div>
              <div class="lookbook-recipe-thumbs">${thumbsHtml}</div>
              ${promptHtml}
              <div class="lookbook-actions">
                <button class="btn btn-sm btn-solid" data-load-fav="${fav.id}" type="button">加载这套搭配</button>
                <button class="btn btn-sm btn-ghost" data-delete-fav="${fav.id}" type="button">删除</button>
              </div>
            </div>
          </div>
        </div>
      `;
    })
    .join("");
}

function updateActionButtons() {
  const hasAvatar = Boolean(state.selectedAvatarId);
  const hasAnyGarment =
    Boolean(state.slots.top) ||
    Boolean(state.slots.inner) ||
    Boolean(state.slots.bottom) ||
    Boolean(state.slots.shoes) ||
    state.slots.accessories.length > 0;

  el.generateBtn.disabled = state.isGenerating || !hasAvatar || !hasAnyGarment;
  el.refineBtn.disabled = state.isGenerating || !getActiveDisplayResult();
  el.saveRecipeBtn.disabled = !hasAnyGarment;
}

// --- Upload Handling ---
async function uploadFiles(category, fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;

  let uploadedCount = 0;
  let lastUploaded = null;

  for (const file of files) {
    const formData = new FormData();
    formData.append("category", category);
    formData.append("file", file);
    try {
      const res = await apiJson("/api/assets", { method: "POST", body: formData });
      state.assets.unshift(res.item);
      lastUploaded = res.item;
      uploadedCount += 1;
    } catch (err) {
      showToast(`上传 ${file.name} 失败：${err.message}`, 3600);
    }
  }

  if (uploadedCount > 0 && lastUploaded) {
    if (category === "avatar" && !state.selectedAvatarId) {
      state.selectedAvatarId = lastUploaded.id;
    }
    showToast(`已上传 ${uploadedCount} 张${CATEGORY_LABELS[category]}`);
    renderAll();
  }
}

// --- Generation & Refinement ---
function setLoading(active, title = "正在调用 Nano Banana 生成试穿图…") {
  state.isGenerating = active;
  el.loadingOverlay.hidden = !active;
  el.loadingTitle.textContent = title;
  clearInterval(loadingInterval);

  if (active) {
    const start = Date.now();
    el.loadingTimer.textContent = "已耗时 0s · 请勿重复点击";
    loadingInterval = setInterval(() => {
      const sec = Math.floor((Date.now() - start) / 1000);
      el.loadingTimer.textContent = `已耗时 ${sec}s · 请勿重复点击`;
    }, 1000);
  }
  updateActionButtons();
}

async function handleGenerate() {
  if (state.isGenerating) return;
  const modelObj = getSelectedModelObj();
  const modelLabel = modelObj?.label || el.modelSelect.value;
  setLoading(true, `正在调用 ${modelLabel} 合成穿搭…`);
  try {
    const payload = {
      avatar_id: state.selectedAvatarId,
      ref_avatar_ids: state.refAvatarIds,
      slots: state.slots,
      user_prompt: el.userPromptInput.value.trim(),
      model: el.modelSelect.value,
      provider: modelObj?.provider || null,
      image_size: el.sizeSelect.value,
      aspect_ratio: el.ratioSelect.value,
    };
    const res = await apiJson("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    state.generations.unshift(res.generation);
    state.activeGenerationId = res.generation.id;
    state.activeFavoritePreview = null;
    state.viewMode = "generated";
    showToast("试穿图生成完成");
    renderAll();
  } catch (err) {
    showToast(err.message, 5000);
  } finally {
    setLoading(false);
  }
}

async function handleRefine() {
  const activeResult = getActiveDisplayResult();
  const prompt = el.userPromptInput.value.trim();
  if (!activeResult) return;
  if (!prompt) {
    showToast("请先在输入框填写微调指令（例如：外套敞开、裤腿更宽松）", 3200);
    el.userPromptInput.focus();
    return;
  }

  const modelObj = getSelectedModelObj();
  const modelLabel = modelObj?.label || el.modelSelect.value;
  setLoading(true, `正在使用 ${modelLabel} 进行多轮微调…`);
  try {
    const res = await apiJson("/api/refine", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parent_generation_id: activeResult.favorite_id ? null : activeResult.id,
        favorite_id: activeResult.favorite_id || null,
        refine_prompt: prompt,
        model: el.modelSelect.value,
        provider: modelObj?.provider || null,
        image_size: el.sizeSelect.value,
        aspect_ratio: el.ratioSelect.value,
      }),
    });
    state.generations.unshift(res.generation);
    state.activeGenerationId = res.generation.id;
    state.activeFavoritePreview = null;
    state.viewMode = "generated";
    showToast("微调完成");
    renderAll();
  } catch (err) {
    showToast(err.message, 5000);
  } finally {
    setLoading(false);
  }
}

// --- Settings Modal ---
function renderDraftCustomModels() {
  if (state.draftCustomModels.length === 0) {
    el.customModelsList.innerHTML = `<div class="panel-hint">暂无自定义模型，可直接在下方添加中转站支持的任意模型名。</div>`;
    return;
  }
  const providerLabels = {
    gemini: "Gemini 协议",
    openai_images: "OpenAI Images",
    openai_chat: "OpenAI Chat",
  };
  el.customModelsList.innerHTML = state.draftCustomModels
    .map(
      (m, idx) => `
      <div class="custom-model-item">
        <div class="custom-model-meta">
          <span class="custom-model-id">${escapeHtml(m.id)}</span>
          <span class="custom-model-tag">${providerLabels[m.provider] || m.provider}</span>
        </div>
        <button class="slot-chip-remove" data-remove-custom-model="${idx}" title="移除" type="button">×</button>
      </div>
    `
    )
    .join("");
}

function openSettingsModal() {
  const s = state.config?.settings || {};
  el.geminiKeyHint.textContent = s.gemini_configured
    ? `已配置 (${s.gemini_api_key_masked})`
    : "未配置";
  el.geminiKeyInput.value = "";
  el.geminiBaseUrlInput.value = s.gemini_base_url || "";
  el.geminiProtocolSelect.value = s.gemini_protocol || "interactions";

  el.openaiKeyHint.textContent = s.openai_configured
    ? `已配置 (${s.openai_api_key_masked})`
    : "未配置";
  el.openaiKeyInput.value = "";
  el.openaiBaseUrlInput.value = s.openai_base_url || "https://api.openai.com/v1";

  state.draftCustomModels = (s.custom_models || []).map((m) => ({
    id: m.id,
    label: m.label || m.id,
    provider: m.provider,
  }));
  el.customModelIdInput.value = "";
  renderDraftCustomModels();
  el.settingsModal.hidden = false;
}

async function saveSettings() {
  const payload = {
    gemini_base_url: el.geminiBaseUrlInput.value.trim(),
    gemini_protocol: el.geminiProtocolSelect.value,
    openai_base_url: el.openaiBaseUrlInput.value.trim(),
    custom_models: state.draftCustomModels,
  };
  if (el.geminiKeyInput.value.trim()) {
    payload.gemini_api_key = el.geminiKeyInput.value.trim();
  }
  if (el.openaiKeyInput.value.trim()) {
    payload.openai_api_key = el.openaiKeyInput.value.trim();
  }

  try {
    const updated = await apiJson("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    state.config = updated;
    populateConfigControls(updated, true);
    el.settingsModal.hidden = true;
    showToast("API 与中转站配置已保存");
  } catch (err) {
    showToast(`保存失败：${err.message}`, 4000);
  }
}

// --- Lookbook / Favorites ---
function openSaveFavoriteModal(mode) {
  state.pendingFavoriteMode = mode;
  const activeResult = getActiveDisplayResult();
  el.saveFavoriteModalTitle.textContent =
    mode === "generation" ? "收藏当前试穿效果图" : "保存当前穿搭方案";
  if (activeResult) {
    el.includeResultWrap.hidden = false;
    el.includeResultCheckbox.checked = true;
  } else {
    el.includeResultWrap.hidden = true;
    el.includeResultCheckbox.checked = false;
  }
  const now = new Date();
  const defaultTitle = `穿搭 ${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  el.favoriteTitleInput.value = defaultTitle;
  el.saveFavoriteModal.hidden = false;
  el.favoriteTitleInput.select();
}

async function confirmSaveFavorite() {
  const title = el.favoriteTitleInput.value.trim();
  const activeResult = getActiveDisplayResult();
  const includeImage = Boolean(activeResult && el.includeResultCheckbox.checked);

  const useResultRecipe = Boolean(includeImage && state.pendingFavoriteMode === "generation");
  const payload = {
    title,
    avatar_id: useResultRecipe ? activeResult.avatar_id : state.selectedAvatarId,
    ref_avatar_ids: useResultRecipe ? activeResult.ref_avatar_ids : state.refAvatarIds,
    slots: useResultRecipe ? activeResult.slots : state.slots,
    user_prompt: useResultRecipe
      ? activeResult.user_prompt || el.userPromptInput.value.trim()
      : el.userPromptInput.value.trim(),
    generation_id: includeImage && !activeResult.favorite_id ? activeResult.id : null,
    source_favorite_id: includeImage && activeResult.favorite_id ? activeResult.favorite_id : null,
  };

  try {
    const res = await apiJson("/api/favorites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    state.favorites.unshift(res.favorite);
    el.saveFavoriteModal.hidden = true;
    const favDir = state.config?.favorites_dir_label || "data/favorites";
    showToast(
      res.favorite.preview_url
        ? `已收藏并保存图片至 ${favDir}`
        : "已存入穿搭收藏夹"
    );
    renderLookbook();
  } catch (err) {
    showToast(`收藏失败：${err.message}`, 3500);
  }
}

function loadFavoriteIntoWorkbench(favId) {
  const fav = state.favorites.find((f) => f.id === favId);
  if (!fav) return;

  if (fav.avatar_id && getAssetById(fav.avatar_id)) {
    state.selectedAvatarId = fav.avatar_id;
  }
  state.refAvatarIds = (fav.ref_avatar_ids || []).filter((id) => getAssetById(id));

  const slots = fav.slots || {};
  state.slots = {
    top: slots.top && getAssetById(slots.top) ? slots.top : null,
    inner: slots.inner && getAssetById(slots.inner) ? slots.inner : null,
    bottom: slots.bottom && getAssetById(slots.bottom) ? slots.bottom : null,
    shoes: slots.shoes && getAssetById(slots.shoes) ? slots.shoes : null,
    accessories: (slots.accessories || []).filter((id) => getAssetById(id)),
  };

  el.userPromptInput.value = fav.user_prompt || "";

  // Switch wardrobe tab to the first equipped category in this favorite so selected items are visible immediately
  for (const cat of GARMENT_TABS) {
    const hasEquipped =
      cat === "accessory" ? state.slots.accessories.length > 0 : Boolean(state.slots[cat]);
    if (hasEquipped) {
      state.activeCategory = cat;
      break;
    }
  }

  if (fav.generation_id && state.generations.some((g) => g.id === fav.generation_id)) {
    state.activeGenerationId = fav.generation_id;
    state.activeFavoritePreview = null;
    state.viewMode = "generated";
  } else if (fav.preview_url) {
    state.activeGenerationId = null;
    state.activeFavoritePreview = {
      id: fav.id,
      favorite_id: fav.id,
      title: fav.title,
      url: fav.preview_url,
      avatar_id: fav.avatar_id,
      ref_avatar_ids: fav.ref_avatar_ids || [],
      slots: state.slots,
      user_prompt: fav.user_prompt || "",
    };
    state.viewMode = "generated";
  } else {
    state.activeGenerationId = null;
    state.activeFavoritePreview = null;
  }

  toggleLookbook(false);
  renderAll();
  showToast(`已加载「${fav.title}」到工作台`);
}

function toggleLookbook(open) {
  el.lookbookBackdrop.hidden = !open;
  el.lookbookDrawer.classList.toggle("open", open);
  el.lookbookDrawer.setAttribute("aria-hidden", String(!open));
}

function openLightbox(url, title = "图片预览") {
  el.lightboxTitle.textContent = title;
  el.lightboxImg.src = url;
  el.lightboxModal.hidden = false;
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// --- Event Listeners ---
function bindEvents() {
  // Uploads
  el.uploadAvatarBtn.addEventListener("click", () => el.avatarFileInput.click());
  el.avatarFileInput.addEventListener("change", (e) => {
    uploadFiles("avatar", e.target.files);
    e.target.value = "";
  });

  el.uploadGarmentBtn.addEventListener("click", () => el.garmentFileInput.click());
  el.garmentFileInput.addEventListener("change", (e) => {
    uploadFiles(state.activeCategory, e.target.files);
    e.target.value = "";
  });

  // Drag & drop upload for avatar & wardrobe panels
  const avatarPanel = document.querySelector(".panel-avatar");
  setupDropZone(avatarPanel, () => "avatar");
  setupDropZone(el.wardrobePanel, () => state.activeCategory);

  // Wardrobe Tabs
  el.categoryTabs.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-category]");
    if (!btn) return;
    state.activeCategory = btn.dataset.category;
    renderWardrobeTabs();
    renderWardrobeGrid();
  });

  // Delegated clicks inside Avatar Grid
  el.avatarGrid.addEventListener("click", async (e) => {
    if (e.target.closest("[data-trigger-upload]")) {
      el.avatarFileInput.click();
      return;
    }

    const zoomBtn = e.target.closest("[data-zoom-id]");
    if (zoomBtn) {
      e.stopPropagation();
      const asset = getAssetById(zoomBtn.dataset.zoomId);
      if (asset) openLightbox(asset.url, asset.name);
      return;
    }

    const delBtn = e.target.closest("[data-delete-asset]");
    if (delBtn) {
      e.stopPropagation();
      await deleteAssetById(delBtn.dataset.deleteAsset);
      return;
    }

    const refBtn = e.target.closest("[data-toggle-ref]");
    if (refBtn) {
      e.stopPropagation();
      const id = refBtn.dataset.toggleRef;
      if (state.refAvatarIds.includes(id)) {
        state.refAvatarIds = state.refAvatarIds.filter((x) => x !== id);
      } else {
        if (state.refAvatarIds.length >= 2) {
          showToast("最多同时选择 2 张辅助人脸参考图");
          return;
        }
        state.refAvatarIds.push(id);
      }
      renderAll();
      return;
    }

    const card = e.target.closest("[data-select-avatar]");
    if (card) {
      const id = card.dataset.selectAvatar;
      state.selectedAvatarId = id;
      state.refAvatarIds = state.refAvatarIds.filter((x) => x !== id);
      renderAll();
    }
  });

  // Delegated clicks inside Wardrobe Grid
  el.wardrobeGrid.addEventListener("click", async (e) => {
    if (e.target.closest("[data-trigger-upload]")) {
      el.garmentFileInput.click();
      return;
    }

    const zoomBtn = e.target.closest("[data-zoom-id]");
    if (zoomBtn) {
      e.stopPropagation();
      const asset = getAssetById(zoomBtn.dataset.zoomId);
      if (asset) openLightbox(asset.url, asset.name);
      return;
    }

    const delBtn = e.target.closest("[data-delete-asset]");
    if (delBtn) {
      e.stopPropagation();
      await deleteAssetById(delBtn.dataset.deleteAsset);
      return;
    }

    const card = e.target.closest("[data-select-garment]");
    if (card) {
      const id = card.dataset.selectGarment;
      const cat = card.dataset.garmentCat;
      if (cat === "accessory") {
        if (state.slots.accessories.includes(id)) {
          state.slots.accessories = state.slots.accessories.filter((x) => x !== id);
        } else {
          if (state.slots.accessories.length >= 4) {
            showToast("单次最多选择 4 件配饰");
            return;
          }
          state.slots.accessories.push(id);
        }
      } else {
        state.slots[cat] = state.slots[cat] === id ? null : id;
      }
      renderAll();
    }
  });

  // Active Slots Bar actions
  el.activeSlotsList.addEventListener("click", (e) => {
    const clearSlot = e.target.closest("[data-clear-slot]");
    if (clearSlot) {
      state.slots[clearSlot.dataset.clearSlot] = null;
      renderAll();
      return;
    }
    const clearAcc = e.target.closest("[data-clear-accessory]");
    if (clearAcc) {
      const id = clearAcc.dataset.clearAccessory;
      state.slots.accessories = state.slots.accessories.filter((x) => x !== id);
      renderAll();
    }
  });

  el.clearSlotsBtn.addEventListener("click", () => {
    state.slots = { top: null, inner: null, bottom: null, shoes: null, accessories: [] };
    renderAll();
  });

  el.saveRecipeBtn.addEventListener("click", () => openSaveFavoriteModal("recipe"));
  el.favoriteResultBtn.addEventListener("click", () => openSaveFavoriteModal("generation"));

  // View Mode Switcher & Compare Slider
  el.viewModeGroup.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-mode]");
    if (!btn || btn.disabled) return;
    state.viewMode = btn.dataset.mode;
    renderCanvas();
  });

  el.compareRange.addEventListener("input", syncCompareOverlay);
  el.compareGeneratedImg.addEventListener("load", () => {
    layoutCompareFrame();
    syncCompareOverlay();
  });
  el.compareOriginalImg.addEventListener("load", () => {
    layoutCompareFrame();
    syncCompareOverlay();
  });
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      if (state.viewMode === "compare") {
        layoutCompareFrame();
        syncCompareOverlay();
      }
    });
    ro.observe(el.compareViewWrap);
  }
  window.addEventListener("resize", () => {
    if (state.viewMode === "compare") {
      layoutCompareFrame();
      syncCompareOverlay();
    }
  });

  // History Strip
  el.historyList.addEventListener("click", async (e) => {
    const delBtn = e.target.closest("[data-delete-gen]");
    if (delBtn) {
      e.stopPropagation();
      const id = delBtn.dataset.deleteGen;
      try {
        await apiJson(`/api/generations/${id}`, { method: "DELETE" });
        state.generations = state.generations.filter((g) => g.id !== id);
        if (state.activeGenerationId === id) {
          state.activeGenerationId = state.generations[0]?.id || null;
        }
        renderAll();
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    const item = e.target.closest("[data-select-gen]");
    if (item) {
      state.activeGenerationId = item.dataset.selectGen;
      state.activeFavoritePreview = null;
      state.viewMode = "generated";
      renderCanvas();
      renderHistory();
      updateActionButtons();
    }
  });

  // Generate & Refine
  el.generateBtn.addEventListener("click", handleGenerate);
  el.refineBtn.addEventListener("click", handleRefine);
  el.userPromptInput.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !el.generateBtn.disabled) {
      handleGenerate();
    }
  });

  // Lookbook Drawer
  el.openLookbookBtn.addEventListener("click", () => toggleLookbook(true));
  el.closeLookbookBtn.addEventListener("click", () => toggleLookbook(false));
  el.lookbookBackdrop.addEventListener("click", () => toggleLookbook(false));

  el.lookbookList.addEventListener("click", async (e) => {
    const zoomEl = e.target.closest("[data-zoom-url]");
    if (zoomEl) {
      openLightbox(zoomEl.dataset.zoomUrl, zoomEl.dataset.zoomTitle || "穿搭预览");
      return;
    }

    const loadBtn = e.target.closest("[data-load-fav]");
    if (loadBtn) {
      loadFavoriteIntoWorkbench(loadBtn.dataset.loadFav);
      return;
    }

    const delBtn = e.target.closest("[data-delete-fav]");
    if (delBtn) {
      const id = delBtn.dataset.deleteFav;
      try {
        await apiJson(`/api/favorites/${id}`, { method: "DELETE" });
        state.favorites = state.favorites.filter((f) => f.id !== id);
        if (state.activeFavoritePreview?.favorite_id === id) {
          state.activeFavoritePreview = null;
        }
        renderAll();
        showToast("已从收藏夹移除");
      } catch (err) {
        showToast(err.message);
      }
    }
  });

  // Model & Settings Modal
  el.modelSelect.addEventListener("change", updateApiStatusPill);
  el.openSettingsBtn.addEventListener("click", openSettingsModal);
  el.closeSettingsBtn.addEventListener("click", () => (el.settingsModal.hidden = true));
  el.cancelSettingsBtn.addEventListener("click", () => (el.settingsModal.hidden = true));
  el.saveSettingsBtn.addEventListener("click", saveSettings);
  el.settingsModal.addEventListener("click", (e) => {
    if (e.target === el.settingsModal) el.settingsModal.hidden = true;
  });

  el.addCustomModelBtn.addEventListener("click", () => {
    const id = el.customModelIdInput.value.trim();
    const provider = el.customModelProviderSelect.value;
    if (!id) {
      showToast("请输入自定义模型 ID");
      return;
    }
    if (state.draftCustomModels.some((m) => m.id === id)) {
      showToast("该模型 ID 已存在");
      return;
    }
    state.draftCustomModels.push({ id, label: id, provider });
    el.customModelIdInput.value = "";
    renderDraftCustomModels();
  });

  el.customModelsList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-custom-model]");
    if (!btn) return;
    const idx = Number(btn.dataset.removeCustomModel);
    state.draftCustomModels.splice(idx, 1);
    renderDraftCustomModels();
  });

  // Modals
  el.closeLightboxBtn.addEventListener("click", () => (el.lightboxModal.hidden = true));
  el.lightboxModal.addEventListener("click", (e) => {
    if (e.target === el.lightboxModal) el.lightboxModal.hidden = true;
  });

  el.viewSystemPromptBtn.addEventListener("click", () => {
    el.systemPromptModal.hidden = false;
  });
  el.closeSystemPromptBtn.addEventListener("click", () => (el.systemPromptModal.hidden = true));
  el.systemPromptModal.addEventListener("click", (e) => {
    if (e.target === el.systemPromptModal) el.systemPromptModal.hidden = true;
  });

  el.closeSaveFavoriteBtn.addEventListener("click", () => (el.saveFavoriteModal.hidden = true));
  el.cancelSaveFavoriteBtn.addEventListener("click", () => (el.saveFavoriteModal.hidden = true));
  el.confirmSaveFavoriteBtn.addEventListener("click", confirmSaveFavorite);
  el.favoriteTitleInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") confirmSaveFavorite();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      el.lightboxModal.hidden = true;
      el.systemPromptModal.hidden = true;
      el.saveFavoriteModal.hidden = true;
      el.settingsModal.hidden = true;
      toggleLookbook(false);
    }
  });
}

function setupDropZone(zoneEl, getCategory) {
  zoneEl.addEventListener("dragover", (e) => {
    e.preventDefault();
    zoneEl.classList.add("drag-over");
  });
  zoneEl.addEventListener("dragleave", () => {
    zoneEl.classList.remove("drag-over");
  });
  zoneEl.addEventListener("drop", (e) => {
    e.preventDefault();
    zoneEl.classList.remove("drag-over");
    if (e.dataTransfer?.files?.length) {
      uploadFiles(getCategory(), e.dataTransfer.files);
    }
  });
}

async function deleteAssetById(assetId) {
  try {
    await apiJson(`/api/assets/${assetId}`, { method: "DELETE" });
    state.assets = state.assets.filter((a) => a.id !== assetId);

    if (state.selectedAvatarId === assetId) {
      const nextAvatar = state.assets.find((a) => a.category === "avatar");
      state.selectedAvatarId = nextAvatar ? nextAvatar.id : null;
    }
    state.refAvatarIds = state.refAvatarIds.filter((id) => id !== assetId);

    for (const key of ["top", "inner", "bottom", "shoes"]) {
      if (state.slots[key] === assetId) state.slots[key] = null;
    }
    state.slots.accessories = state.slots.accessories.filter((id) => id !== assetId);

    renderAll();
    showToast("素材已删除");
  } catch (err) {
    showToast(`删除失败：${err.message}`);
  }
}

init();
