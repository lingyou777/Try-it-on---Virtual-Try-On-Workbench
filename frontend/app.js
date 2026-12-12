import { iconSvg } from "./icons.js";

const CATEGORY_LABELS = {
  avatar: "人物",
  top: "上装",
  bottom: "下装",
  shoes: "鞋子",
  inner: "内搭",
  accessory: "配饰",
};

const GARMENT_TABS = ["top", "bottom", "shoes", "inner", "accessory"];

function emptySlots() {
  return {
    top: null,
    inner: null,
    bottom: null,
    shoes: null,
    accessories: [],
  };
}

function cloneSlots(slots) {
  return {
    top: slots?.top || null,
    inner: slots?.inner || null,
    bottom: slots?.bottom || null,
    shoes: slots?.shoes || null,
    accessories: Array.isArray(slots?.accessories) ? [...slots.accessories] : [],
  };
}

const state = {
  config: null,
  assets: [],
  generations: [],
  favorites: [],
  activeCategory: "top",
  selectedAvatarId: null,
  refAvatarIds: [],
  slots: emptySlots(),
  activeGenerationId: null,
  activeFavoritePreview: null,
  viewMode: "generated", // generated | original | compare
  isGenerating: false,
  uploadingCategories: new Set(),
  pendingDeletes: new Set(),
  isSavingFavorite: false,
  isSavingSettings: false,
  lastError: null, // { message: string, action: "generate" | "refine" | null, showSettings: boolean }
  draftCustomModels: [],
};

// DOM references
const el = {
  paramsToggleBtn: document.getElementById("paramsToggleBtn"),
  paramsSummaryText: document.getElementById("paramsSummaryText"),
  paramsBackdrop: document.getElementById("paramsBackdrop"),
  paramsPopover: document.getElementById("paramsPopover"),
  closeParamsBtn: document.getElementById("closeParamsBtn"),
  paramsOpenSettingsBtn: document.getElementById("paramsOpenSettingsBtn"),
  modelSelect: document.getElementById("modelSelect"),
  sizeSelect: document.getElementById("sizeSelect"),
  ratioSelect: document.getElementById("ratioSelect"),

  openSettingsBtn: document.getElementById("openSettingsBtn"),
  apiStatusDot: document.getElementById("apiStatusDot"),
  apiStatusText: document.getElementById("apiStatusText"),
  openLookbookBtn: document.getElementById("openLookbookBtn"),
  lookbookCount: document.getElementById("lookbookCount"),

  avatarPanel: document.getElementById("avatarPanel"),
  avatarCount: document.getElementById("avatarCount"),
  uploadAvatarBtn: document.getElementById("uploadAvatarBtn"),
  avatarFileInput: document.getElementById("avatarFileInput"),
  avatarGrid: document.getElementById("avatarGrid"),

  wardrobePanel: document.getElementById("wardrobePanel"),
  wardrobeSelectedBadge: document.getElementById("wardrobeSelectedBadge"),
  wardrobeHint: document.getElementById("wardrobeHint"),
  uploadGarmentBtn: document.getElementById("uploadGarmentBtn"),
  uploadGarmentLabel: document.getElementById("uploadGarmentLabel"),
  garmentFileInput: document.getElementById("garmentFileInput"),
  categoryTabs: document.getElementById("categoryTabs"),
  wardrobeGrid: document.getElementById("wardrobeGrid"),

  activeSlotsList: document.getElementById("activeSlotsList"),
  saveRecipeBtn: document.getElementById("saveRecipeBtn"),
  clearSlotsBtn: document.getElementById("clearSlotsBtn"),

  canvasStage: document.getElementById("canvasStage"),
  canvasToolbar: document.getElementById("canvasToolbar"),
  viewModeGroup: document.getElementById("viewModeGroup"),
  favoriteResultBtn: document.getElementById("favoriteResultBtn"),
  downloadResultBtn: document.getElementById("downloadResultBtn"),
  zoomResultBtn: document.getElementById("zoomResultBtn"),

  stageErrorBanner: document.getElementById("stageErrorBanner"),
  stageErrorMessage: document.getElementById("stageErrorMessage"),
  errorOpenSettingsBtn: document.getElementById("errorOpenSettingsBtn"),
  retryActionBtn: document.getElementById("retryActionBtn"),
  dismissErrorBtn: document.getElementById("dismissErrorBtn"),

  canvasEmpty: document.getElementById("canvasEmpty"),
  emptyUploadAvatarBtn: document.getElementById("emptyUploadAvatarBtn"),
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
  historyCount: document.getElementById("historyCount"),
  historyList: document.getElementById("historyList"),
  userPromptInput: document.getElementById("userPromptInput"),
  viewSystemPromptBtn: document.getElementById("viewSystemPromptBtn"),
  refineBtn: document.getElementById("refineBtn"),
  generateBtn: document.getElementById("generateBtn"),
  generateBtnLabel: document.getElementById("generateBtnLabel"),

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

// --- Utilities ---
function showToast(message, duration = 2600) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, duration);
}

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function apiJson(url, options = {}) {
  let res;
  try {
    res = await fetch(url, options);
  } catch {
    throw new Error("网络连接失败，请确认本地服务已运行");
  }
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
  if (!id) return null;
  return state.assets.find((a) => a.id === id) || null;
}

function getActiveGeneration() {
  if (!state.activeGenerationId) return null;
  return state.generations.find((g) => g.id === state.activeGenerationId) || null;
}

function getActiveDisplayResult() {
  return getActiveGeneration() || state.activeFavoritePreview;
}

function countSelectedGarments() {
  let count = 0;
  for (const key of ["top", "inner", "bottom", "shoes"]) {
    if (state.slots[key]) count += 1;
  }
  count += state.slots.accessories.length;
  return count;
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

function guardBusy() {
  if (state.isGenerating) {
    showToast("正在生成中，请等待当前任务完成");
    return true;
  }
  return false;
}

function clearActiveResult() {
  state.activeGenerationId = null;
  state.activeFavoritePreview = null;
  state.viewMode = "generated";
  state.lastError = null;
}

function clearStageError() {
  state.lastError = null;
  renderStageError();
}

function setStageError(message, action = null) {
  const showSettings = /API|Key|密钥|未配置|401|403|鉴权|中转/i.test(message);
  state.lastError = { message, action, showSettings };
  renderStageError();
}

function resultReferencesAsset(result, assetId) {
  if (!result || !assetId) return false;
  if (result.avatar_id === assetId) return true;
  if (Array.isArray(result.ref_avatar_ids) && result.ref_avatar_ids.includes(assetId)) {
    return true;
  }
  const s = result.slots || {};
  for (const key of ["top", "inner", "bottom", "shoes"]) {
    if (s[key] === assetId) return true;
  }
  if (Array.isArray(s.accessories) && s.accessories.includes(assetId)) return true;
  return false;
}

/**
 * Synchronizes workbench avatar, ref avatars, slots, and prompt with a
 * generation or favorite record so the canvas and sidebar are always consistent.
 */
function applyRecipeSelection(record, { preserveAvatarIfNull = false, switchTab = true } = {}) {
  let missingAvatar = false;
  let missingGarmentCount = 0;

  if (record?.avatar_id) {
    const avatarAsset = getAssetById(record.avatar_id);
    if (avatarAsset && avatarAsset.category === "avatar") {
      state.selectedAvatarId = avatarAsset.id;
    } else {
      state.selectedAvatarId = null;
      missingAvatar = true;
    }
  } else if (!preserveAvatarIfNull) {
    state.selectedAvatarId = null;
  }

  const rawRefs = Array.isArray(record?.ref_avatar_ids) ? record.ref_avatar_ids : [];
  const validRefs = [];
  for (const rid of rawRefs) {
    if (!rid || rid === state.selectedAvatarId || validRefs.includes(rid)) continue;
    const refAsset = getAssetById(rid);
    if (refAsset && refAsset.category === "avatar") {
      if (validRefs.length < 2) validRefs.push(rid);
    } else {
      missingGarmentCount += 1;
    }
  }
  state.refAvatarIds = validRefs;

  const rawSlots = record?.slots || {};
  const nextSlots = emptySlots();
  for (const key of ["top", "inner", "bottom", "shoes"]) {
    const gid = rawSlots[key];
    if (!gid) continue;
    const asset = getAssetById(gid);
    if (asset && asset.category === key) {
      nextSlots[key] = gid;
    } else {
      missingGarmentCount += 1;
    }
  }

  const rawAcc = Array.isArray(rawSlots.accessories) ? rawSlots.accessories : [];
  for (const aid of rawAcc) {
    if (!aid || nextSlots.accessories.includes(aid)) continue;
    const asset = getAssetById(aid);
    if (asset && asset.category === "accessory") {
      if (nextSlots.accessories.length < 4) nextSlots.accessories.push(aid);
    } else {
      missingGarmentCount += 1;
    }
  }
  state.slots = nextSlots;

  el.userPromptInput.value = record?.user_prompt || "";

  if (switchTab) {
    const currentHasItem =
      state.activeCategory === "accessory"
        ? state.slots.accessories.length > 0
        : Boolean(state.slots[state.activeCategory]);
    if (!currentHasItem) {
      for (const cat of GARMENT_TABS) {
        const hasItem =
          cat === "accessory" ? state.slots.accessories.length > 0 : Boolean(state.slots[cat]);
        if (hasItem) {
          state.activeCategory = cat;
          break;
        }
      }
    }
  }

  return { missingAvatar, missingGarmentCount };
}

function selectGeneration(genId, { silent = false } = {}) {
  if (guardBusy()) return;
  const gen = state.generations.find((g) => g.id === genId);
  if (!gen) return;

  const { missingAvatar, missingGarmentCount } = applyRecipeSelection(gen, {
    preserveAvatarIfNull: false,
    switchTab: true,
  });

  state.activeGenerationId = gen.id;
  state.activeFavoritePreview = null;
  state.viewMode = "generated";
  state.lastError = null;
  renderAll();

  if (!silent && (missingAvatar || missingGarmentCount > 0)) {
    showToast("已切换历史记录（部分原素材已删除）");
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

    const latestGen = state.generations[0] || null;
    if (latestGen && latestGen.avatar_id && getAssetById(latestGen.avatar_id)) {
      selectGeneration(latestGen.id, { silent: true });
    } else {
      const avatars = state.assets.filter((a) => a.category === "avatar");
      if (avatars.length > 0) {
        state.selectedAvatarId = avatars[0].id;
      }
      renderAll();
    }
  } catch (err) {
    showToast(`初始化失败：${err.message}`, 4000);
    renderAll();
  }
}

// --- Config & Params Popover ---
function getSelectedModelObj() {
  const models = state.config?.models || [];
  return models.find((m) => m.id === el.modelSelect.value) || models[0] || null;
}

function updateParamsSummary() {
  const size = el.sizeSelect.value || "1K";
  const ratio = el.ratioSelect.value || "auto";
  const ratioText = ratio === "auto" ? "原图" : ratio;
  const modelLabel = getSelectedModelObj()?.label || el.modelSelect.value || "";

  el.paramsSummaryText.textContent = `${size} · ${ratioText}`;
  el.paramsToggleBtn.title = modelLabel
    ? `生成参数：${modelLabel} · ${size} · ${ratio === "auto" ? "原图比例" : ratio}`
    : "生成参数：模型、分辨率与画面比例";
}

function updateApiStatusPill() {
  const settings = state.config?.settings;
  if (!settings) return;
  const currentModel = getSelectedModelObj();
  const provider = currentModel?.provider || "gemini";

  if (provider === "gemini") {
    if (settings.gemini_configured) {
      const via = settings.gemini_base_url ? "中转" : "官方";
      el.apiStatusDot.className = "status-dot ok";
      el.apiStatusText.textContent = "API 就绪";
      el.openSettingsBtn.className = "topbar-btn status-btn";
      el.openSettingsBtn.title = `Gemini 已就绪（${via}），点击修改配置`;
    } else {
      el.apiStatusDot.className = "status-dot warn";
      el.apiStatusText.textContent = "配置 API";
      el.openSettingsBtn.className = "topbar-btn status-btn warn";
      el.openSettingsBtn.title = "尚未配置 Gemini API Key，点击配置";
    }
  } else {
    if (settings.openai_configured) {
      const via =
        settings.openai_base_url && !settings.openai_base_url.includes("api.openai.com")
          ? "中转"
          : "OpenAI";
      el.apiStatusDot.className = "status-dot ok";
      el.apiStatusText.textContent = "API 就绪";
      el.openSettingsBtn.className = "topbar-btn status-btn";
      el.openSettingsBtn.title = `${via} 已就绪，点击修改配置`;
    } else {
      el.apiStatusDot.className = "status-dot warn";
      el.apiStatusText.textContent = "配置 API";
      el.openSettingsBtn.className = "topbar-btn status-btn warn";
      el.openSettingsBtn.title = "尚未配置 OpenAI / 中转站 API Key，点击配置";
    }
  }
}

function populateConfigControls(cfg, preserveModel = false) {
  const prevModel = preserveModel ? el.modelSelect.value : null;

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
  } else if (cfg.default_model && availableIds.has(cfg.default_model)) {
    el.modelSelect.value = cfg.default_model;
  }

  if (!preserveModel) {
    el.sizeSelect.innerHTML = (cfg.image_sizes || ["1K", "2K"])
      .map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`)
      .join("");
    el.sizeSelect.value = "1K";

    el.ratioSelect.innerHTML = (cfg.aspect_ratios || ["auto"])
      .map(
        (r) =>
          `<option value="${escapeHtml(r)}">${r === "auto" ? "原图比例" : escapeHtml(r)}</option>`
      )
      .join("");
    el.ratioSelect.value = "auto";
  }

  el.systemPromptContent.textContent = cfg.default_system_prompt || "";
  if (el.favoritesDirLabel && cfg.favorites_dir_label) {
    el.favoritesDirLabel.textContent = cfg.favorites_dir_label;
  }
  updateParamsSummary();
  updateApiStatusPill();
}

function toggleParamsPopover(open) {
  const shouldOpen = typeof open === "boolean" ? open : el.paramsPopover.hidden;
  el.paramsPopover.hidden = !shouldOpen;
  el.paramsBackdrop.hidden = !shouldOpen;
  el.paramsToggleBtn.setAttribute("aria-expanded", String(shouldOpen));
  if (shouldOpen) {
    el.modelSelect.focus();
  }
}

// --- Rendering ---
function renderAll() {
  renderAvatars();
  renderWardrobeTabs();
  renderWardrobeGrid();
  renderActiveSlots();
  renderStageError();
  renderCanvas();
  renderHistory();
  renderLookbook();
  updateActionButtons();
}

function renderAvatars() {
  const avatars = state.assets.filter((a) => a.category === "avatar");
  el.avatarCount.textContent = String(avatars.length);

  if (avatars.length === 0) {
    el.avatarGrid.innerHTML = `
      <div class="thumb-empty" role="button" tabindex="0" data-trigger-upload="avatar">
        ${iconSvg("upload", "icon", 18)}
        <span>点击或拖入人物照片</span>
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
        ? `<span class="card-badge">${iconSvg("check", "icon", 10)}主图</span>`
        : isRef
        ? `<span class="card-badge ref">参考</span>`
        : "";
      const refBtn = isMain
        ? ""
        : `<button class="ref-toggle-btn" data-toggle-ref="${item.id}" type="button" aria-pressed="${isRef}">${isRef ? "取消参考" : "+参考"}</button>`;

      return `
        <div class="asset-card ${cls}" role="button" tabindex="0" aria-pressed="${isMain}" data-select-avatar="${item.id}">
          ${badge}
          <div class="card-actions">
            <button class="card-mini-btn" data-zoom-id="${item.id}" title="放大预览" aria-label="放大预览 ${escapeHtml(item.name)}" type="button">${iconSvg("maximize-2", "icon", 12)}</button>
            <button class="card-mini-btn danger" data-delete-asset="${item.id}" title="删除" aria-label="删除 ${escapeHtml(item.name)}" type="button">${iconSvg("trash-2", "icon", 12)}</button>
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
  const uploadingCurrent = state.uploadingCategories.has(state.activeCategory);
  el.uploadGarmentLabel.textContent = uploadingCurrent
    ? "上传中…"
    : `上传${CATEGORY_LABELS[state.activeCategory]}`;
  el.uploadGarmentBtn.disabled = uploadingCurrent || state.isGenerating;

  const uploadingAvatar = state.uploadingCategories.has("avatar");
  el.uploadAvatarBtn.disabled = uploadingAvatar || state.isGenerating;

  const selectedCount = countSelectedGarments();
  if (selectedCount > 0) {
    el.wardrobeSelectedBadge.textContent = `已选 ${selectedCount}`;
    el.wardrobeSelectedBadge.hidden = false;
  } else {
    el.wardrobeSelectedBadge.hidden = true;
  }

  el.wardrobeHint.textContent =
    state.activeCategory === "accessory"
      ? "最多 4 件配饰"
      : "单件或整套";

  for (const cat of GARMENT_TABS) {
    const count = state.assets.filter((a) => a.category === cat).length;
    const countEl = el.categoryTabs.querySelector(`[data-count-for="${cat}"]`);
    if (countEl) countEl.textContent = String(count);

    const hasActive =
      cat === "accessory"
        ? state.slots.accessories.length > 0
        : Boolean(state.slots[cat]);
    const dotEl = el.categoryTabs.querySelector(`[data-dot-for="${cat}"]`);
    if (dotEl) dotEl.classList.toggle("visible", hasActive);

    const btn = el.categoryTabs.querySelector(`[data-category="${cat}"]`);
    if (btn) {
      const isActive = state.activeCategory === cat;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
      btn.tabIndex = isActive ? 0 : -1;
    }
  }
}

function renderWardrobeGrid() {
  const items = state.assets.filter((a) => a.category === state.activeCategory);
  if (items.length === 0) {
    el.wardrobeGrid.innerHTML = `
      <div class="thumb-empty" role="button" tabindex="0" data-trigger-upload="${state.activeCategory}">
        ${iconSvg("upload", "icon", 18)}
        <span>暂无${CATEGORY_LABELS[state.activeCategory]}，点击或拖入图片</span>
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
        <div class="asset-card ${isSelected ? "selected-main" : ""}" role="button" tabindex="0" aria-pressed="${isSelected}" data-select-garment="${item.id}" data-garment-cat="${item.category}">
          ${isSelected ? `<span class="card-badge">${iconSvg("check", "icon", 10)}已选</span>` : ""}
          <div class="card-actions">
            <button class="card-mini-btn" data-zoom-id="${item.id}" title="放大预览" aria-label="放大预览 ${escapeHtml(item.name)}" type="button">${iconSvg("maximize-2", "icon", 12)}</button>
            <button class="card-mini-btn danger" data-delete-asset="${item.id}" title="删除" aria-label="删除 ${escapeHtml(item.name)}" type="button">${iconSvg("trash-2", "icon", 12)}</button>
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
  const avatar = getAssetById(state.selectedAvatarId);
  const refTag = state.refAvatarIds.length
    ? `<span class="slot-chip-ref-tag">+${state.refAvatarIds.length}参考</span>`
    : "";

  if (avatar) {
    chips.push(`
      <div class="slot-chip avatar-chip filled" title="${escapeHtml(avatar.name)}">
        <img class="slot-chip-thumb" src="${avatar.url}" alt="${escapeHtml(avatar.name)}" />
        <span class="slot-chip-text">人物${refTag}</span>
      </div>
    `);
  } else {
    chips.push(`
      <button class="slot-chip clickable" type="button" data-trigger-upload="avatar" title="点击上传人物照片">
        <span class="slot-chip-placeholder">${iconSvg("user", "icon", 13)}</span>
        <span class="slot-chip-text">未选人物</span>
      </button>
    `);
  }

  let garmentCount = 0;
  for (const key of ["top", "bottom", "shoes", "inner"]) {
    const asset = getAssetById(state.slots[key]);
    if (asset) {
      garmentCount += 1;
      chips.push(`
        <div class="slot-chip filled" title="${CATEGORY_LABELS[key]}：${escapeHtml(asset.name)}">
          <img class="slot-chip-thumb" src="${asset.url}" alt="${escapeHtml(asset.name)}" />
          <span class="slot-chip-text"><span class="slot-chip-cat">${CATEGORY_LABELS[key]}</span>${escapeHtml(asset.name)}</span>
          <button class="slot-chip-remove" data-clear-slot="${key}" title="移除${CATEGORY_LABELS[key]}" aria-label="移除${CATEGORY_LABELS[key]}" type="button">${iconSvg("x", "icon", 12)}</button>
        </div>
      `);
    }
  }

  for (const accId of state.slots.accessories) {
    const asset = getAssetById(accId);
    if (asset) {
      garmentCount += 1;
      chips.push(`
        <div class="slot-chip filled" title="配饰：${escapeHtml(asset.name)}">
          <img class="slot-chip-thumb" src="${asset.url}" alt="${escapeHtml(asset.name)}" />
          <span class="slot-chip-text"><span class="slot-chip-cat">配饰</span>${escapeHtml(asset.name)}</span>
          <button class="slot-chip-remove" data-clear-accessory="${accId}" title="移除配饰" aria-label="移除配饰 ${escapeHtml(asset.name)}" type="button">${iconSvg("x", "icon", 12)}</button>
        </div>
      `);
    }
  }

  if (avatar && garmentCount === 0) {
    chips.push(`<button type="button" class="btn btn-sm btn-outline" data-pick-garment>选择单品</button>`);
  }

  el.activeSlotsList.innerHTML = chips.join("");

  const hasGarments = garmentCount > 0;
  el.saveRecipeBtn.hidden = !hasGarments;
  el.clearSlotsBtn.hidden = !hasGarments;
}

function renderStageError() {
  if (!state.lastError) {
    el.stageErrorBanner.hidden = true;
    return;
  }
  el.stageErrorMessage.textContent = state.lastError.message;
  el.errorOpenSettingsBtn.hidden = !state.lastError.showSettings;
  el.retryActionBtn.hidden = !state.lastError.action;
  el.stageErrorBanner.hidden = false;
}

function renderCanvas() {
  const result = getActiveDisplayResult();
  const avatar = getAssetById(result ? result.avatar_id : state.selectedAvatarId);
  const garmentCount = countSelectedGarments();

  if (!result) {
    el.canvasToolbar.hidden = true;
    el.compareViewWrap.hidden = true;

    if (avatar) {
      el.canvasEmpty.hidden = true;
      el.singleViewWrap.hidden = false;
      el.singleViewImg.src = avatar.url;
      el.singleViewImg.alt = `人物底图：${avatar.name}`;
      el.singleViewImg.classList.add("zoomable");
      el.singleViewBadge.textContent = garmentCount ? `已选 ${garmentCount} 件单品` : "人物原图";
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
  const ext = result.url.match(/\.(png|jpe?g|webp)$/i)?.[1] || "png";
  el.downloadResultBtn.download = `tryon_${result.id.slice(0, 8)}.${ext}`;

  // If original avatar was deleted, fall back to generated view
  if (!avatar && state.viewMode !== "generated") {
    state.viewMode = "generated";
  }

  el.viewModeGroup.querySelectorAll(".seg-btn").forEach((btn) => {
    const mode = btn.dataset.mode;
    const isActive = mode === state.viewMode;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
    btn.disabled = (mode === "original" || mode === "compare") && !avatar;
  });

  if (state.viewMode === "compare" && avatar) {
    el.singleViewWrap.hidden = true;
    el.compareViewWrap.hidden = false;
    el.compareGeneratedImg.src = result.url;
    el.compareOriginalImg.src = avatar.url;
    requestAnimationFrame(() => {
      layoutCompareFrame();
      syncCompareOverlay();
    });
  } else {
    el.compareViewWrap.hidden = true;
    el.singleViewWrap.hidden = false;
    el.singleViewImg.classList.add("zoomable");
    if (state.viewMode === "original" && avatar) {
      el.singleViewImg.src = avatar.url;
      el.singleViewImg.alt = `人物原图：${avatar.name}`;
      el.singleViewBadge.textContent = "人物原图";
      el.singleViewBadge.hidden = false;
    } else {
      el.singleViewImg.src = result.url;
      el.singleViewImg.alt = result.favorite_id ? `收藏成品：${result.title}` : "虚拟试穿效果图";
      el.singleViewBadge.textContent = result.favorite_id
        ? `收藏成品 · ${result.title}`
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

  const availW = Math.max(1, el.compareViewWrap.clientWidth);
  const availH = Math.max(1, el.compareViewWrap.clientHeight);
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
  el.historyCount.textContent = String(state.generations.length);
  if (state.generations.length === 0) {
    el.historyStrip.hidden = true;
    return;
  }
  el.historyStrip.hidden = false;
  el.historyList.innerHTML = state.generations
    .map((gen) => {
      const active = gen.id === state.activeGenerationId;
      return `
        <div class="history-item ${active ? "active" : ""}" role="button" tabindex="0" aria-pressed="${active}" data-select-gen="${gen.id}" title="${formatDate(gen.created_at)} · ${escapeHtml(gen.model)}">
          <img src="${gen.url}" alt="历史试穿 ${formatDate(gen.created_at)}" loading="lazy" />
          <button class="history-del" data-delete-gen="${gen.id}" title="删除记录" aria-label="删除此条历史记录" type="button">${iconSvg("x", "icon", 11)}</button>
        </div>
      `;
    })
    .join("");
}

function renderLookbook() {
  const count = state.favorites.length;
  el.lookbookCount.textContent = String(count);
  el.lookbookCount.classList.toggle("has-items", count > 0);

  if (count === 0) {
    el.lookbookList.innerHTML = `
      <div class="lookbook-empty">
        暂无收藏穿搭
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
        coverHtml = `<img src="${fav.preview_url}" alt="${escapeHtml(fav.title)}" loading="lazy" />`;
      } else if (recipeAssets.length > 0) {
        const imgs = recipeAssets
          .slice(0, 4)
          .map((a) => `<img src="${a.url}" alt="" loading="lazy" />`)
          .join("");
        coverHtml = `<div class="lookbook-collage">${imgs}</div>`;
      } else {
        coverHtml = `<div class="lookbook-collage"></div>`;
      }

      const thumbsHtml = recipeAssets
        .map((a) => `<img src="${a.url}" title="${escapeHtml(a.name)}" alt="" loading="lazy" />`)
        .join("");

      const promptHtml = fav.user_prompt
        ? `<div class="lookbook-prompt">${escapeHtml(fav.user_prompt)}</div>`
        : "";

      return `
        <article class="lookbook-card">
          <div class="lookbook-card-main">
            <div class="lookbook-cover ${fav.preview_url ? "zoomable" : ""}" ${fav.preview_url ? `role="button" tabindex="0" data-zoom-url="${fav.preview_url}" data-zoom-title="${escapeHtml(fav.title)}"` : ""}>
              ${coverHtml}
            </div>
            <div class="lookbook-info">
              <div class="lookbook-title">${escapeHtml(fav.title)}</div>
              <div class="lookbook-meta">
                <span>${formatDate(fav.created_at)}</span>
                <span class="lookbook-tag ${fav.preview_url ? "result" : ""}">${fav.preview_url ? "成品" : "配方"}</span>
              </div>
              ${thumbsHtml ? `<div class="lookbook-recipe-thumbs">${thumbsHtml}</div>` : ""}
              ${promptHtml}
              <div class="lookbook-actions">
                <button class="btn btn-sm btn-solid" data-load-fav="${fav.id}" type="button">载入试衣镜</button>
                <button class="btn btn-sm btn-danger-ghost" data-delete-fav="${fav.id}" type="button">删除</button>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

function updateActionButtons() {
  const hasAvatar = Boolean(getAssetById(state.selectedAvatarId));
  const hasAnyGarment = countSelectedGarments() > 0;
  const activeResult = getActiveDisplayResult();

  el.generateBtn.disabled = state.isGenerating || !hasAvatar || !hasAnyGarment;
  el.generateBtnLabel.textContent = state.isGenerating ? "生成中…" : "生成试穿";

  if (!hasAvatar) {
    el.generateBtn.title = "请先上传或选择一张人物照片";
  } else if (!hasAnyGarment) {
    el.generateBtn.title = "请从衣橱至少选择 1 件服饰";
  } else {
    el.generateBtn.title = "生成试穿效果图 (Ctrl+Enter)";
  }

  // Only reveal Refine button when an active result is displayed
  el.refineBtn.hidden = !activeResult;
  el.refineBtn.disabled = state.isGenerating || !activeResult;

  el.saveRecipeBtn.disabled = state.isGenerating || !hasAnyGarment;
  el.clearSlotsBtn.disabled = state.isGenerating || !hasAnyGarment;
  el.favoriteResultBtn.disabled = state.isGenerating || !activeResult;
  el.emptyUploadAvatarBtn.disabled = state.isGenerating || state.uploadingCategories.has("avatar");

  el.userPromptInput.placeholder = activeResult
    ? "微调细节，如裤腿更宽松"
    : "穿搭细节（选填），如外套敞开、衬衫塞进裤腰";
}

// --- Upload Handling ---
async function uploadFiles(category, fileList) {
  if (guardBusy()) return;
  const files = Array.from(fileList || []);
  if (files.length === 0) return;

  if (state.uploadingCategories.has(category)) {
    showToast("正在上传中，请稍候");
    return;
  }

  state.uploadingCategories.add(category);
  renderWardrobeTabs();
  updateActionButtons();

  let uploadedCount = 0;
  let lastUploaded = null;

  try {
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
        clearActiveResult();
      }
      const failed = files.length - uploadedCount;
      showToast(`已上传 ${uploadedCount} 张${CATEGORY_LABELS[category]}${failed ? `，${failed} 张失败` : ""}`);
    }
  } finally {
    state.uploadingCategories.delete(category);
    renderAll();
  }
}

// --- Generation & Refinement ---
function setLoading(active, title = "正在生成试穿效果…") {
  state.isGenerating = active;
  el.loadingOverlay.hidden = !active;
  el.loadingTitle.textContent = title;
  clearInterval(loadingInterval);

  if (active) {
    const start = Date.now();
    el.loadingTimer.textContent = "已耗时 0s · 请勿重复提交";
    loadingInterval = setInterval(() => {
      const sec = Math.floor((Date.now() - start) / 1000);
      el.loadingTimer.textContent = `已耗时 ${sec}s · 请勿重复提交`;
    }, 1000);
  }
  renderWardrobeTabs();
  updateActionButtons();
}

async function handleGenerate() {
  if (state.isGenerating) return;
  if (!getAssetById(state.selectedAvatarId)) {
    showToast("请先上传并选择人物照片");
    return;
  }
  if (countSelectedGarments() === 0) {
    showToast("请至少选择 1 件衣橱服饰");
    return;
  }

  clearStageError();
  const modelObj = getSelectedModelObj();
  const modelLabel = modelObj?.label || el.modelSelect.value;
  setLoading(true, `正在调用 ${modelLabel} 生成试穿…`);

  try {
    const payload = {
      avatar_id: state.selectedAvatarId,
      ref_avatar_ids: [...state.refAvatarIds],
      slots: cloneSlots(state.slots),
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
    clearStageError();
    showToast("试穿效果已生成");
  } catch (err) {
    setStageError(err.message, "generate");
    showToast(`生成失败：${err.message}`, 4200);
  } finally {
    setLoading(false);
    renderAll();
  }
}

async function handleRefine() {
  if (state.isGenerating) return;
  const activeResult = getActiveDisplayResult();
  if (!activeResult) return;

  const prompt = el.userPromptInput.value.trim();
  if (!prompt) {
    showToast("请先输入微调指令（例如：外套敞开、裤腿更宽松）", 3200);
    el.userPromptInput.focus();
    return;
  }

  clearStageError();
  const modelObj = getSelectedModelObj();
  const modelLabel = modelObj?.label || el.modelSelect.value;
  setLoading(true, `正在使用 ${modelLabel} 微调画面…`);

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
    el.userPromptInput.value = "";
    clearStageError();
    showToast("微调完成");
  } catch (err) {
    setStageError(err.message, "refine");
    showToast(`微调失败：${err.message}`, 4200);
  } finally {
    setLoading(false);
    renderAll();
  }
}

// --- Settings Modal ---
function renderDraftCustomModels() {
  if (state.draftCustomModels.length === 0) {
    el.customModelsList.innerHTML = `<div class="panel-hint">暂无自定义模型，可在下方添加中转站模型名</div>`;
    return;
  }
  const providerLabels = {
    gemini: "Gemini",
    openai_images: "OpenAI Images",
    openai_chat: "OpenAI Chat",
  };
  el.customModelsList.innerHTML = state.draftCustomModels
    .map(
      (m, idx) => `
      <div class="custom-model-item">
        <div class="custom-model-meta">
          <span class="custom-model-id" title="${escapeHtml(m.id)}">${escapeHtml(m.id)}</span>
          <span class="custom-model-tag">${providerLabels[m.provider] || escapeHtml(m.provider)}</span>
        </div>
        <button class="slot-chip-remove" data-remove-custom-model="${idx}" title="移除" aria-label="移除模型 ${escapeHtml(m.id)}" type="button">${iconSvg("x", "icon", 13)}</button>
      </div>
    `
    )
    .join("");
}

function openSettingsModal() {
  toggleParamsPopover(false);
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
  el.geminiKeyInput.focus();
}

async function saveSettings() {
  if (state.isSavingSettings) return;
  state.isSavingSettings = true;
  el.saveSettingsBtn.disabled = true;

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
    clearStageError();
    showToast("API 配置已保存");
  } catch (err) {
    showToast(`保存失败：${err.message}`, 4000);
  } finally {
    state.isSavingSettings = false;
    el.saveSettingsBtn.disabled = false;
  }
}

// --- Lookbook / Favorites ---
function openSaveFavoriteModal(mode) {
  if (guardBusy()) return;
  const activeResult = getActiveDisplayResult();
  el.saveFavoriteModalTitle.textContent =
    mode === "generation" ? "收藏当前试穿" : "保存搭配配方";

  if (activeResult) {
    el.includeResultWrap.hidden = false;
    el.includeResultCheckbox.checked = mode === "generation";
  } else {
    el.includeResultWrap.hidden = true;
    el.includeResultCheckbox.checked = false;
  }

  const now = new Date();
  const defaultTitle = `穿搭 ${now.getMonth() + 1}/${now.getDate()} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  el.favoriteTitleInput.value = defaultTitle;
  el.saveFavoriteModal.hidden = false;
  el.favoriteTitleInput.focus();
  el.favoriteTitleInput.select();
}

async function confirmSaveFavorite() {
  if (state.isSavingFavorite) return;
  state.isSavingFavorite = true;
  el.confirmSaveFavoriteBtn.disabled = true;

  const title = el.favoriteTitleInput.value.trim();
  const activeResult = getActiveDisplayResult();
  const includeImage = Boolean(activeResult && el.includeResultCheckbox.checked);

  const payload = {
    title,
    avatar_id: includeImage ? activeResult.avatar_id : state.selectedAvatarId,
    ref_avatar_ids: includeImage ? activeResult.ref_avatar_ids || [] : [...state.refAvatarIds],
    slots: cloneSlots(includeImage ? activeResult.slots : state.slots),
    user_prompt: includeImage ? activeResult.user_prompt || "" : el.userPromptInput.value.trim(),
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
      res.favorite.preview_url ? `已收藏并保存图片至 ${favDir}` : "搭配配方已存入收藏夹"
    );
    renderLookbook();
  } catch (err) {
    showToast(`收藏失败：${err.message}`, 3600);
  } finally {
    state.isSavingFavorite = false;
    el.confirmSaveFavoriteBtn.disabled = false;
  }
}

function loadFavoriteIntoWorkbench(favId) {
  if (guardBusy()) return;
  const fav = state.favorites.find((f) => f.id === favId);
  if (!fav) return;

  const preserveAvatarIfNull = !fav.avatar_id && !fav.preview_url;
  const { missingAvatar, missingGarmentCount } = applyRecipeSelection(fav, {
    preserveAvatarIfNull,
    switchTab: true,
  });

  if (fav.preview_url) {
    state.activeGenerationId = null;
    state.activeFavoritePreview = {
      id: fav.id,
      favorite_id: fav.id,
      title: fav.title,
      url: fav.preview_url,
      avatar_id: fav.avatar_id,
      ref_avatar_ids: fav.ref_avatar_ids || [],
      slots: cloneSlots(fav.slots),
      user_prompt: fav.user_prompt || "",
    };
    state.viewMode = "generated";
  } else if (fav.generation_id && state.generations.some((g) => g.id === fav.generation_id)) {
    state.activeGenerationId = fav.generation_id;
    state.activeFavoritePreview = null;
    state.viewMode = "generated";
  } else {
    clearActiveResult();
  }

  state.lastError = null;
  toggleLookbook(false);
  renderAll();

  if (missingAvatar || missingGarmentCount > 0) {
    showToast(`已载入「${fav.title}」（部分原素材已删除）`);
  } else {
    showToast(`已载入「${fav.title}」`);
  }
}

function toggleLookbook(open) {
  if (open) toggleParamsPopover(false);
  el.lookbookBackdrop.hidden = !open;
  el.lookbookDrawer.classList.toggle("open", open);
  el.lookbookDrawer.setAttribute("aria-hidden", String(!open));
  if (open) {
    el.closeLookbookBtn.focus();
  }
}

function openLightbox(url, title = "图片预览") {
  if (!url) return;
  el.lightboxTitle.textContent = title;
  el.lightboxImg.src = url;
  el.lightboxModal.hidden = false;
  el.closeLightboxBtn.focus();
}

// --- Deletions (with duplicate-flight guards & state consistency) ---
async function deleteAssetById(assetId) {
  if (guardBusy()) return;
  const lockKey = `asset:${assetId}`;
  if (state.pendingDeletes.has(lockKey)) return;
  if (!window.confirm("删除这张素材？保存的搭配将无法再使用它。")) return;
  state.pendingDeletes.add(lockKey);

  try {
    await apiJson(`/api/assets/${assetId}`, { method: "DELETE" });
    state.assets = state.assets.filter((a) => a.id !== assetId);
    for (const fav of state.favorites) {
      if (fav.resolved_assets) delete fav.resolved_assets[assetId];
    }

    let selectionChanged = false;
    if (state.selectedAvatarId === assetId) {
      state.selectedAvatarId = null;
      state.refAvatarIds = [];
      selectionChanged = true;
    }

    const prevRefLen = state.refAvatarIds.length;
    state.refAvatarIds = state.refAvatarIds.filter((id) => id !== assetId);
    if (state.refAvatarIds.length !== prevRefLen) selectionChanged = true;

    for (const key of ["top", "inner", "bottom", "shoes"]) {
      if (state.slots[key] === assetId) {
        state.slots[key] = null;
        selectionChanged = true;
      }
    }

    const prevAccLen = state.slots.accessories.length;
    state.slots.accessories = state.slots.accessories.filter((id) => id !== assetId);
    if (state.slots.accessories.length !== prevAccLen) selectionChanged = true;

    const activeResult = getActiveDisplayResult();
    if (selectionChanged || resultReferencesAsset(activeResult, assetId)) {
      clearActiveResult();
    }

    renderAll();
    showToast("素材已删除");
  } catch (err) {
    showToast(`删除失败：${err.message}`);
  } finally {
    state.pendingDeletes.delete(lockKey);
  }
}

async function deleteGenerationById(genId) {
  if (guardBusy()) return;
  const lockKey = `gen:${genId}`;
  if (state.pendingDeletes.has(lockKey)) return;
  if (!window.confirm("删除这张历史效果图？已收藏的副本会保留。")) return;
  state.pendingDeletes.add(lockKey);

  try {
    await apiJson(`/api/generations/${genId}`, { method: "DELETE" });
    state.generations = state.generations.filter((g) => g.id !== genId);
    if (state.activeGenerationId === genId) {
      clearActiveResult();
    }
    renderAll();
    showToast("历史记录已删除");
  } catch (err) {
    showToast(`删除失败：${err.message}`);
  } finally {
    state.pendingDeletes.delete(lockKey);
  }
}

async function deleteFavoriteById(favId) {
  if (guardBusy()) return;
  const lockKey = `fav:${favId}`;
  if (state.pendingDeletes.has(lockKey)) return;
  if (!window.confirm("删除这条收藏及其成品副本？")) return;
  state.pendingDeletes.add(lockKey);

  try {
    await apiJson(`/api/favorites/${favId}`, { method: "DELETE" });
    state.favorites = state.favorites.filter((f) => f.id !== favId);
    if (state.activeFavoritePreview?.favorite_id === favId) {
      clearActiveResult();
    }
    renderAll();
    showToast("已从收藏夹移除");
  } catch (err) {
    showToast(`删除失败：${err.message}`);
  } finally {
    state.pendingDeletes.delete(lockKey);
  }
}

// --- Selection Mutators (always clear stale active result!) ---
function handleSelectAvatar(id) {
  if (guardBusy()) return;
  if (state.selectedAvatarId === id) return;
  state.selectedAvatarId = id;
  state.refAvatarIds = state.refAvatarIds.filter((x) => x !== id);
  clearActiveResult();
  clearStageError();
  renderAll();
}

function handleToggleRefAvatar(id) {
  if (guardBusy()) return;
  if (state.refAvatarIds.includes(id)) {
    state.refAvatarIds = state.refAvatarIds.filter((x) => x !== id);
  } else {
    if (state.refAvatarIds.length >= 2) {
      showToast("最多附加 2 张辅助参考图");
      return;
    }
    state.refAvatarIds.push(id);
  }
  clearActiveResult();
  clearStageError();
  renderAll();
}

function handleToggleGarment(id, cat) {
  if (guardBusy()) return;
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
  clearActiveResult();
  clearStageError();
  renderAll();
}

// --- Drag & Drop ---
function setupDropZone(zoneEl, getCategory) {
  if (!zoneEl) return;
  let dragDepth = 0;

  zoneEl.addEventListener("dragenter", (e) => {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
    dragDepth += 1;
    zoneEl.classList.add("drag-over");
  });

  zoneEl.addEventListener("dragover", (e) => {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  });

  zoneEl.addEventListener("dragleave", (e) => {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      zoneEl.classList.remove("drag-over");
    }
  });

  zoneEl.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    zoneEl.classList.remove("drag-over");
    if (e.dataTransfer?.files?.length) {
      uploadFiles(getCategory(), e.dataTransfer.files);
    }
  });
}

// --- Event Listeners ---
function bindEvents() {
  // Params Popover
  el.paramsToggleBtn.addEventListener("click", () => toggleParamsPopover());
  el.closeParamsBtn.addEventListener("click", () => toggleParamsPopover(false));
  el.paramsBackdrop.addEventListener("click", () => toggleParamsPopover(false));
  el.paramsOpenSettingsBtn.addEventListener("click", openSettingsModal);

  el.modelSelect.addEventListener("change", () => {
    updateParamsSummary();
    updateApiStatusPill();
  });
  el.sizeSelect.addEventListener("change", updateParamsSummary);
  el.ratioSelect.addEventListener("change", updateParamsSummary);

  // Uploads (header buttons + empty state direct CTA)
  el.uploadAvatarBtn.addEventListener("click", () => {
    if (!guardBusy()) el.avatarFileInput.click();
  });
  el.emptyUploadAvatarBtn.addEventListener("click", () => {
    if (!guardBusy()) el.avatarFileInput.click();
  });
  el.avatarFileInput.addEventListener("change", (e) => {
    uploadFiles("avatar", e.target.files);
    e.target.value = "";
  });

  el.uploadGarmentBtn.addEventListener("click", () => {
    if (!guardBusy()) el.garmentFileInput.click();
  });
  el.garmentFileInput.addEventListener("change", (e) => {
    uploadFiles(state.activeCategory, e.target.files);
    e.target.value = "";
  });

  // Drag & drop upload zones
  setupDropZone(el.avatarPanel, () => "avatar");
  setupDropZone(el.wardrobePanel, () => state.activeCategory);
  setupDropZone(el.canvasEmpty, () => "avatar");

  // Wardrobe Tabs (click + keyboard arrow navigation)
  el.wardrobeSelectedBadge.addEventListener("click", () => {
    window.scrollTo({ top: 0 });
    el.activeSlotsList.scrollLeft = 0;
    (el.generateBtn.disabled ? el.emptyUploadAvatarBtn : el.generateBtn).focus({ preventScroll: true });
  });

  el.categoryTabs.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-category]");
    if (!btn) return;
    state.activeCategory = btn.dataset.category;
    renderWardrobeTabs();
    renderWardrobeGrid();
  });

  el.categoryTabs.addEventListener("keydown", (e) => {
    const tabs = Array.from(el.categoryTabs.querySelectorAll("[data-category]"));
    const idx = tabs.indexOf(document.activeElement);
    if (idx === -1) return;

    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;

    if (nextIdx !== -1) {
      e.preventDefault();
      state.activeCategory = tabs[nextIdx].dataset.category;
      renderWardrobeTabs();
      renderWardrobeGrid();
      tabs[nextIdx].focus();
    }
  });

  // Avatar Grid click & keyboard
  el.avatarGrid.addEventListener("click", async (e) => {
    if (e.target.closest("[data-trigger-upload]")) {
      if (!guardBusy()) el.avatarFileInput.click();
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
      handleToggleRefAvatar(refBtn.dataset.toggleRef);
      return;
    }

    const card = e.target.closest("[data-select-avatar]");
    if (card) {
      handleSelectAvatar(card.dataset.selectAvatar);
    }
  });

  el.avatarGrid.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const uploadZone = e.target.closest("[data-trigger-upload]");
    if (uploadZone && e.target === uploadZone) {
      e.preventDefault();
      if (!guardBusy()) el.avatarFileInput.click();
      return;
    }
    const card = e.target.closest("[data-select-avatar]");
    if (card && e.target === card) {
      e.preventDefault();
      handleSelectAvatar(card.dataset.selectAvatar);
    }
  });

  // Wardrobe Grid click & keyboard
  el.wardrobeGrid.addEventListener("click", async (e) => {
    if (e.target.closest("[data-trigger-upload]")) {
      if (!guardBusy()) el.garmentFileInput.click();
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
      handleToggleGarment(card.dataset.selectGarment, card.dataset.garmentCat);
    }
  });

  el.wardrobeGrid.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const uploadZone = e.target.closest("[data-trigger-upload]");
    if (uploadZone && e.target === uploadZone) {
      e.preventDefault();
      if (!guardBusy()) el.garmentFileInput.click();
      return;
    }
    const card = e.target.closest("[data-select-garment]");
    if (card && e.target === card) {
      e.preventDefault();
      handleToggleGarment(card.dataset.selectGarment, card.dataset.garmentCat);
    }
  });

  // Active Slots Bar actions
  el.activeSlotsList.addEventListener("click", (e) => {
    if (e.target.closest("[data-pick-garment]")) {
      const tab = el.categoryTabs.querySelector('[aria-selected="true"]');
      tab?.focus({ preventScroll: true });
      if (window.matchMedia("(max-width: 768px)").matches) {
        window.scrollBy({ top: el.wardrobePanel.getBoundingClientRect().top - 70 });
      } else if (!el.wardrobeGrid.querySelector("[data-select-garment]")) {
        el.uploadGarmentBtn.click();
      }
      return;
    }
    if (e.target.closest("[data-trigger-upload='avatar']")) {
      if (!guardBusy()) el.avatarFileInput.click();
      return;
    }

    const clearSlot = e.target.closest("[data-clear-slot]");
    if (clearSlot) {
      if (guardBusy()) return;
      state.slots[clearSlot.dataset.clearSlot] = null;
      clearActiveResult();
      clearStageError();
      renderAll();
      return;
    }

    const clearAcc = e.target.closest("[data-clear-accessory]");
    if (clearAcc) {
      if (guardBusy()) return;
      const id = clearAcc.dataset.clearAccessory;
      state.slots.accessories = state.slots.accessories.filter((x) => x !== id);
      clearActiveResult();
      clearStageError();
      renderAll();
    }
  });

  el.clearSlotsBtn.addEventListener("click", () => {
    if (guardBusy()) return;
    state.slots = emptySlots();
    clearActiveResult();
    clearStageError();
    renderAll();
  });

  el.saveRecipeBtn.addEventListener("click", () => openSaveFavoriteModal("recipe"));
  el.favoriteResultBtn.addEventListener("click", () => openSaveFavoriteModal("generation"));

  el.zoomResultBtn.addEventListener("click", () => {
    if (state.viewMode === "original") {
      openLightbox(el.singleViewImg.src, "人物原图");
      return;
    }
    const result = getActiveDisplayResult();
    if (result) {
      openLightbox(result.url, result.title || "试穿效果图");
    }
  });

  el.singleViewImg.addEventListener("click", () => {
    if (el.singleViewImg.src) {
      openLightbox(el.singleViewImg.src, el.singleViewImg.alt || "大图预览");
    }
  });

  // Stage error recovery actions
  el.dismissErrorBtn.addEventListener("click", clearStageError);
  el.errorOpenSettingsBtn.addEventListener("click", openSettingsModal);
  el.retryActionBtn.addEventListener("click", () => {
    const action = state.lastError?.action;
    clearStageError();
    if (action === "refine") {
      handleRefine();
    } else if (action === "generate") {
      handleGenerate();
    }
  });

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

  // History Strip (click + keyboard)
  el.historyList.addEventListener("click", async (e) => {
    const delBtn = e.target.closest("[data-delete-gen]");
    if (delBtn) {
      e.stopPropagation();
      await deleteGenerationById(delBtn.dataset.deleteGen);
      return;
    }

    const item = e.target.closest("[data-select-gen]");
    if (item) {
      selectGeneration(item.dataset.selectGen);
    }
  });

  el.historyList.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const item = e.target.closest("[data-select-gen]");
    if (item && e.target === item) {
      e.preventDefault();
      selectGeneration(item.dataset.selectGen);
    }
  });

  // Generate & Refine
  el.generateBtn.addEventListener("click", handleGenerate);
  el.refineBtn.addEventListener("click", handleRefine);
  el.userPromptInput.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !el.generateBtn.disabled) {
      e.preventDefault();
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
      await deleteFavoriteById(delBtn.dataset.deleteFav);
    }
  });

  el.lookbookList.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const zoomEl = e.target.closest("[data-zoom-url]");
    if (zoomEl && e.target === zoomEl) {
      e.preventDefault();
      openLightbox(zoomEl.dataset.zoomUrl, zoomEl.dataset.zoomTitle || "穿搭预览");
    }
  });

  // Settings Modal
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
      el.customModelIdInput.focus();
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

  el.customModelIdInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      el.addCustomModelBtn.click();
    }
  });

  el.customModelsList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-custom-model]");
    if (!btn) return;
    const idx = Number(btn.dataset.removeCustomModel);
    state.draftCustomModels.splice(idx, 1);
    renderDraftCustomModels();
  });

  // Lightbox Modal
  el.closeLightboxBtn.addEventListener("click", () => (el.lightboxModal.hidden = true));
  el.lightboxModal.addEventListener("click", (e) => {
    if (e.target === el.lightboxModal) el.lightboxModal.hidden = true;
  });

  // System Prompt Modal
  el.viewSystemPromptBtn.addEventListener("click", () => {
    toggleParamsPopover(false);
    el.systemPromptModal.hidden = false;
    el.closeSystemPromptBtn.focus();
  });
  el.closeSystemPromptBtn.addEventListener("click", () => (el.systemPromptModal.hidden = true));
  el.systemPromptModal.addEventListener("click", (e) => {
    if (e.target === el.systemPromptModal) el.systemPromptModal.hidden = true;
  });

  // Save Favorite Modal
  el.closeSaveFavoriteBtn.addEventListener("click", () => (el.saveFavoriteModal.hidden = true));
  el.cancelSaveFavoriteBtn.addEventListener("click", () => (el.saveFavoriteModal.hidden = true));
  el.saveFavoriteModal.addEventListener("click", (e) => {
    if (e.target === el.saveFavoriteModal) el.saveFavoriteModal.hidden = true;
  });
  el.confirmSaveFavoriteBtn.addEventListener("click", confirmSaveFavorite);
  el.favoriteTitleInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      confirmSaveFavorite();
    }
  });

  // Global Escape closes topmost overlay
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (!el.lightboxModal.hidden) {
      el.lightboxModal.hidden = true;
    } else if (!el.saveFavoriteModal.hidden) {
      el.saveFavoriteModal.hidden = true;
    } else if (!el.settingsModal.hidden) {
      el.settingsModal.hidden = true;
    } else if (!el.systemPromptModal.hidden) {
      el.systemPromptModal.hidden = true;
    } else if (!el.paramsPopover.hidden) {
      toggleParamsPopover(false);
      el.paramsToggleBtn.focus();
    } else if (el.lookbookDrawer.classList.contains("open")) {
      toggleLookbook(false);
      el.openLookbookBtn.focus();
    }
  });
}

init();
