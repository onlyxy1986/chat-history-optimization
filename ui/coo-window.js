// ============================================================================
// chat-optimization-v2 floating window UI.
// Layout borrowed from yuzuki-Memory: top bar + left sidebar (feature tabs)
// + workspace pane. DOM is built entirely with createElement (no HTML, no jQuery).
// Entry point: wand extension menu item (see createExtensionMenuEntry).
// ============================================================================
(function () {
    'use strict';

    const NS = window.ChatOptimizationV2 = window.ChatOptimizationV2 || {};
    const Settings = NS.Settings;
    const Engine = NS.Engine;
    const Constants = NS.Constants;

    const ROOT_ID = 'coo-root';
    const EXTENSION_ENTRY_ID = 'coo-extension-entry';
    const EXTENSION_ROW_ID = 'coo-extension-row';
    const EXTENSION_ICON_ID = 'coo-extension-icon';
    const TAB_STORAGE_KEY = 'coo_active_tab';
    const SIDEBAR_STORAGE_KEY = 'coo_sidebar_collapsed';
    const DISPLAY_NAME = '剧情角色档案';
    const BRAND_ICON = 'fa-solid fa-hourglass-half';
    // 强制擦除全部的前置确认口令
    const ERASE_ALL_CONFIRM_TEXT = '确认全部擦除';

    const TABS = [
        { id: 'settings', label: '基础设置', icon: 'fa-solid fa-sliders' },
        { id: 'subsummary', label: '分层摘要', icon: 'fa-solid fa-compress' },
        { id: 'roletrack', label: '角色状态', icon: 'fa-solid fa-user-clock' },
        { id: 'roles', label: '角色查看', icon: 'fa-solid fa-id-card' },
        { id: 'story', label: '故事历程', icon: 'fa-solid fa-route' },
        { id: 'preview', label: '发送预览', icon: 'fa-solid fa-paper-plane' },
    ];

    let extensionRetryTimer = null;
    let activeTabId = 'settings';
    let selectedRoleName = '';
    // 故事历程 tab 当前查询的楼层范围（供统计刷新时重绘）
    let storyQuery = { start: '1', end: '' };

    // ------------------------------------------------------------------
    // Storage helpers
    // ------------------------------------------------------------------

    function readStorage(key, fallback) {
        try {
            const value = window.localStorage.getItem(key);
            return value === null ? fallback : value;
        } catch (e) {
            return fallback;
        }
    }

    function writeStorage(key, value) {
        try {
            window.localStorage.setItem(key, value);
        } catch (e) {
            // ignore storage errors
        }
    }

    // ------------------------------------------------------------------
    // DOM factories
    // ------------------------------------------------------------------

    function createIcon(className) {
        const icon = document.createElement('i');
        icon.className = className;
        icon.setAttribute('aria-hidden', 'true');
        return icon;
    }

    function createText(tagName, className, text = '') {
        const element = document.createElement(tagName);
        if (className) element.className = className;
        if (text) element.textContent = text;
        return element;
    }

    function createButton(label, className = 'coo-button', iconClass = '') {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        if (iconClass) button.appendChild(createIcon(iconClass));
        if (label) button.appendChild(createText('span', 'coo-button-label', label));
        return button;
    }

    function createIconButton(title, iconClass, className = 'coo-icon-button') {
        const button = createButton('', className, iconClass);
        button.title = title;
        button.setAttribute('aria-label', title);
        return button;
    }

    function createSwitchRow(label, field) {
        const row = document.createElement('label');
        row.className = 'coo-row coo-switch-row';

        const box = document.createElement('span');
        box.className = 'coo-switch';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.dataset.cooField = field;
        box.appendChild(input);
        const track = document.createElement('span');
        track.className = 'coo-switch-track';
        const thumb = document.createElement('span');
        thumb.className = 'coo-switch-thumb';
        track.appendChild(thumb);
        box.appendChild(track);

        const text = createText('span', 'coo-row-label', label);
        row.append(text, box);
        return row;
    }

    function createNumberRow(label, hint, field, options = {}) {
        const row = document.createElement('div');
        row.className = 'coo-row coo-input-row';

        const labelBox = document.createElement('div');
        labelBox.className = 'coo-label-box';
        labelBox.appendChild(createText('span', 'coo-row-label', label));
        if (hint) labelBox.appendChild(createText('small', 'coo-row-hint', hint));
        row.appendChild(labelBox);

        const input = document.createElement('input');
        input.type = 'number';
        input.className = 'coo-input';
        input.dataset.cooField = field;
        if (options.min !== undefined) input.min = options.min;
        if (options.max !== undefined) input.max = options.max;
        if (options.step !== undefined) input.step = options.step;
        row.appendChild(input);
        return row;
    }

    function createTextRow(label, hint, field, options = {}) {
        const row = document.createElement('div');
        row.className = 'coo-row coo-input-row';

        const labelBox = document.createElement('div');
        labelBox.className = 'coo-label-box';
        labelBox.appendChild(createText('span', 'coo-row-label', label));
        if (hint) labelBox.appendChild(createText('small', 'coo-row-hint', hint));
        row.appendChild(labelBox);

        const input = document.createElement('input');
        input.type = options.type || 'text';
        input.className = 'coo-input';
        input.dataset.cooField = field;
        if (options.placeholder) input.placeholder = options.placeholder;
        input.spellcheck = false;
        row.appendChild(input);
        return row;
    }

    function createSelectRow(label, hint, field, options = []) {
        const row = document.createElement('div');
        row.className = 'coo-row coo-input-row';

        const labelBox = document.createElement('div');
        labelBox.className = 'coo-label-box';
        labelBox.appendChild(createText('span', 'coo-row-label', label));
        if (hint) labelBox.appendChild(createText('small', 'coo-row-hint', hint));
        row.appendChild(labelBox);

        const select = document.createElement('select');
        select.className = 'coo-select';
        select.dataset.cooField = field;
        for (const option of options) {
            const opt = document.createElement('option');
            opt.value = option.value;
            opt.textContent = option.label;
            if (option.disabled) opt.disabled = true;
            select.appendChild(opt);
        }
        row.appendChild(select);
        return row;
    }

    function createSliderRow(label, hint, field, options = {}) {
        const row = document.createElement('div');
        row.className = 'coo-row coo-slider-row';

        const labelBox = document.createElement('div');
        labelBox.className = 'coo-label-box';
        labelBox.appendChild(createText('span', 'coo-row-label', label));
        if (hint) labelBox.appendChild(createText('small', 'coo-row-hint', hint));
        row.appendChild(labelBox);

        const control = document.createElement('div');
        control.className = 'coo-slider-control';
        const input = document.createElement('input');
        input.type = 'range';
        input.className = 'coo-slider';
        input.dataset.cooField = field;
        if (options.min !== undefined) input.min = String(options.min);
        if (options.max !== undefined) input.max = String(options.max);
        if (options.step !== undefined) input.step = String(options.step);
        const value = createText('span', 'coo-slider-value', '');
        value.dataset.cooSliderValue = field;
        control.append(input, value);
        row.appendChild(control);
        return row;
    }

    function formatSliderValue(input) {
        const value = parseFloat(input.value);
        if (isNaN(value)) return '—';
        const max = parseFloat(input.max);
        return (isFinite(max) && max <= 1) ? `${Math.round(value * 100)}%` : String(value);
    }

    function refreshSliderValues(scope) {
        scope.querySelectorAll('[data-coo-slider-value]').forEach((valueEl) => {
            const input = scope.querySelector(`[data-coo-field="${valueEl.dataset.cooSliderValue}"]`);
            if (input) valueEl.textContent = formatSliderValue(input);
        });
    }

    function createStatRow(label, field) {
        const row = document.createElement('div');
        row.className = 'coo-row coo-stat-row';
        row.appendChild(createText('span', 'coo-row-label', label));
        const value = createText('span', 'coo-stat-value', '—');
        value.dataset.cooField = field;
        row.appendChild(value);
        return row;
    }

    function createSection(iconClass, title) {
        const section = document.createElement('div');
        section.className = 'coo-section';
        const header = document.createElement('div');
        header.className = 'coo-section-header';
        header.appendChild(createIcon(iconClass));
        header.appendChild(createText('span', 'coo-section-title', title));
        section.appendChild(header);
        return section;
    }

    function createTemplateBlock(title, field, rows, grow, options) {
        const block = document.createElement('div');
        block.className = 'coo-template-block';
        if (grow) block.style.flexGrow = String(grow);

        const head = document.createElement('div');
        head.className = 'coo-template-head';
        head.appendChild(createText('span', 'coo-row-label', title));
        const badge = createText('span', 'coo-badge coo-badge-muted', '(检测中)');
        badge.dataset.cooValidity = field;
        const reset = createButton('重置', 'coo-button coo-button-ghost coo-button-sm', 'fa-solid fa-rotate-left');
        reset.dataset.cooReset = field;
        reset.title = `重置${title}`;
        head.append(badge, reset);
        block.appendChild(head);

        // 可选「使用范围」行（当前仅角色卡模板用）：select 决定编辑/保存目标
        // （全局 extension_settings 或当前聊天 chat_metadata 覆盖档）。
        if (options && options.scope && options.scope.field) {
            const scopeRow = document.createElement('div');
            scopeRow.className = 'coo-template-scope-row';
            scopeRow.appendChild(createText('span', 'coo-row-label', options.scope.label || '使用范围'));
            const select = document.createElement('select');
            select.className = 'coo-select';
            select.dataset.cooField = options.scope.field;
            select.setAttribute('aria-label', `${title}使用范围`);
            for (const choice of options.scope.choices || []) {
                const opt = document.createElement('option');
                opt.value = choice.value;
                opt.textContent = choice.label;
                select.appendChild(opt);
            }
            scopeRow.appendChild(select);
            block.appendChild(scopeRow);
        }

        const textarea = document.createElement('textarea');
        textarea.className = 'coo-textarea';
        textarea.dataset.cooField = field;
        textarea.rows = rows;
        textarea.spellcheck = false;
        textarea.setAttribute('aria-label', `${title}模板`);
        block.appendChild(textarea);
        return block;
    }

    // ------------------------------------------------------------------
    // Shell construction
    // ------------------------------------------------------------------

    function buildSidebarStatus() {
        const footer = document.createElement('div');
        footer.className = 'coo-sidebar-status';
        footer.setAttribute('aria-label', '运行状态');

        const head = document.createElement('div');
        head.className = 'coo-sidebar-status-head';
        head.appendChild(createIcon('fa-solid fa-gauge-high'));
        head.appendChild(createText('span', 'coo-sidebar-status-title', '运行状态'));
        footer.appendChild(head);

        const failedRow = createStatRow('失败的楼层', 'failedFloors');
        failedRow.title = '失败的楼层';
        const tokenRow = createStatRow('将发送词元数', 'tokenCount');
        tokenRow.title = '将发送词元数（当前 / Token 限制）';
        footer.append(failedRow, tokenRow);
        return footer;
    }

    function buildSidebar() {
        const sidebar = document.createElement('div');
        sidebar.className = 'coo-sidebar';
        sidebar.setAttribute('role', 'navigation');
        sidebar.setAttribute('aria-label', '功能导航');

        const main = document.createElement('div');
        main.className = 'coo-sidebar-main';

        const group = document.createElement('div');
        group.className = 'coo-sidebar-group-label';
        const groupSpan = document.createElement('span');
        groupSpan.textContent = '功能';
        group.appendChild(groupSpan);
        main.appendChild(group);

        for (const tab of TABS) {
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'coo-nav-item';
            item.dataset.cooTab = tab.id;
            item.title = tab.label;
            item.appendChild(createIcon(tab.icon));
            item.appendChild(createText('span', 'coo-nav-label', tab.label));
            main.appendChild(item);
        }

        sidebar.appendChild(main);
        sidebar.appendChild(buildSidebarStatus());
        return sidebar;
    }

    function buildShell() {
        const shell = document.createElement('div');
        shell.className = 'coo-shell';
        shell.hidden = true;
        shell.setAttribute('role', 'dialog');
        shell.setAttribute('aria-label', DISPLAY_NAME);

        const bar = document.createElement('div');
        bar.className = 'coo-shell-bar';

        const brand = document.createElement('div');
        brand.className = 'coo-shell-brand';
        brand.appendChild(createIcon(`${BRAND_ICON} coo-shell-logo`));
        brand.appendChild(createText('span', 'coo-shell-title', DISPLAY_NAME));
        const version = createText('span', 'coo-version-badge', `v${NS.version}`);
        brand.appendChild(version);

        const actions = document.createElement('div');
        actions.className = 'coo-shell-actions';
        const closeButton = createIconButton('关闭窗口', 'fa-solid fa-xmark', 'coo-icon-button coo-shell-close');
        closeButton.dataset.cooAction = 'close';
        actions.append(closeButton);

        bar.append(brand, actions);
        shell.appendChild(bar);

        const body = document.createElement('div');
        body.className = 'coo-shell-body';
        body.appendChild(buildSidebar());

        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'coo-sidebar-toggle';
        toggle.dataset.cooAction = 'toggleSidebar';
        toggle.title = '折叠侧边栏';
        toggle.setAttribute('aria-label', '折叠侧边栏');
        toggle.appendChild(createIcon('fa-solid fa-chevron-left'));

        const workspace = document.createElement('div');
        workspace.className = 'coo-workspace';

        body.append(toggle, workspace);
        shell.appendChild(body);
        return shell;
    }

    function ensureRoot() {
        let root = document.getElementById(ROOT_ID);
        if (root) return root;

        root = document.createElement('div');
        root.id = ROOT_ID;
        root.className = 'coo-root';
        root.appendChild(buildShell());
        document.body.appendChild(root);
        return root;
    }

    // ------------------------------------------------------------------
    // Tab renderers (each builds its panel content from scratch)
    // ------------------------------------------------------------------

    function updateValidityBadge(scope, field) {
        const badge = scope.querySelector(`[data-coo-validity="${field}"]`);
        if (!badge) return;
        const textarea = scope.querySelector(`[data-coo-field="${field}"]`);
        const valid = Engine.validateTemplate(textarea ? textarea.value : '');
        badge.textContent = valid ? '(有效)' : '(无效)';
        badge.className = `coo-badge ${valid ? 'coo-badge-valid' : 'coo-badge-invalid'}`;
    }

    function renderSettingsTab(panel) {
        const section = createSection('fa-solid fa-sliders', '基础设置');
        section.appendChild(createSwitchRow('启用功能', 'extensionToggle'));
        section.appendChild(createSwitchRow('启用角色卡', 'roleCardToggle'));
        section.appendChild(createNumberRow('角色卡上限', '（最多同时注入的角色卡数量，超出按活跃度淘汰；每张卡约数百 token）', 'roleCardMaxSlots', { min: 1, max: 50, step: 1 }));
        section.appendChild(createNumberRow('正文深度', '（保留的AI最后回复条数，拼接时剥离其中NEW_STORY_DATA块，其历程并入前文中段）', 'keepCount', { min: 0, max: 100, step: 1 }));
        section.appendChild(createNumberRow('Token 限制', '（超限时启用分层折叠注入）', 'tokenLimit', { min: 0, max: 2000000, step: 1024 }));
        section.appendChild(createTemplateBlock('故事历程 JSON 模板', 'historyPrompt', 14, 40));
        section.appendChild(createTemplateBlock('角色卡 JSON 模板(属性注释中加入<可变>开启该属性的状态追踪)', 'characterPrompt', 10, 60, {
            scope: {
                label: '使用范围',
                field: 'characterPromptScope',
                choices: [
                    { value: 'global', label: '全局（所有聊天共用）' },
                    { value: 'chat', label: '当前聊天（随本聊天保存）' },
                ],
            },
        }));

        const settings = Settings.getSettings();
        section.querySelector('[data-coo-field="extensionToggle"]').checked = Boolean(settings.extensionToggle);
        section.querySelector('[data-coo-field="roleCardToggle"]').checked = Boolean(settings.roleCardToggle);
        section.querySelector('[data-coo-field="roleCardMaxSlots"]').value = settings.roleCardMaxSlots;
        section.querySelector('[data-coo-field="keepCount"]').value = settings.keepCount;
        section.querySelector('[data-coo-field="tokenLimit"]').value = settings.tokenLimit;
        section.querySelector('[data-coo-field="historyPrompt"]').value = settings.historyPrompt;
        // 角色卡模板按生效范围填充：当前聊天 → 覆盖档原文（含编辑瞬态的空文本），
        // 全局 → 全局设置值。
        const charStore = Settings.getCharacterTemplateStore();
        const charScope = charStore && charStore.scope === 'chat' ? 'chat' : 'global';
        const charScopeSelect = section.querySelector('[data-coo-field="characterPromptScope"]');
        if (charScopeSelect) charScopeSelect.value = charScope;
        section.querySelector('[data-coo-field="characterPrompt"]').value = charScope === 'chat' && charStore
            ? charStore.template
            : settings.characterPrompt;
        updateValidityBadge(section, 'historyPrompt');
        updateValidityBadge(section, 'characterPrompt');

        panel.appendChild(section);
    }

    function renderRolesTab(panel) {
        const section = createSection('fa-solid fa-id-card', '角色查看');
        const select = document.createElement('select');
        select.className = 'coo-select';
        select.dataset.cooField = 'roleSelect';
        select.setAttribute('aria-label', '角色选择');
        const info = document.createElement('div');
        info.className = 'coo-role-info';
        info.dataset.cooField = 'roleInfo';
        section.append(select, info);
        panel.appendChild(section);
        renderRoleSelect(panel);
        renderRoleInfo(panel);
    }

    function createStoryRangeField(label, field) {
        const fieldBox = document.createElement('div');
        fieldBox.className = 'coo-story-range-field';
        fieldBox.appendChild(createText('label', 'coo-row-label', label));
        const input = document.createElement('input');
        input.type = 'number';
        input.className = 'coo-input';
        input.dataset.cooField = field;
        input.min = 1;
        input.placeholder = '全部';
        fieldBox.appendChild(input);
        return fieldBox;
    }

    function parseStoryDayNumber(dayStr) {
        if (typeof dayStr !== 'string') return null;
        const m = dayStr.match(/第\s*(\d+)\s*天/);
        return m ? parseInt(m[1], 10) : null;
    }

    function storyDayKey(entry) {
        const day = parseStoryDayNumber(entry.天数);
        return day !== null ? String(day) : 'unknown';
    }

    function storyDayLabel(dayKey) {
        return dayKey === 'unknown' ? '未知天' : `第${dayKey}天`;
    }

    // 层级徽章：0=原文，1=天摘要，≥2=Lx合并，-1=已丢弃
    function buildLevelBadge(level) {
        if (level === 1) return createText('span', 'coo-rag-hit-score', '天摘要');
        if (level > 1) return createText('span', 'coo-rag-hit-score', `L${level}合并`);
        if (level < 0) return createText('span', 'coo-rag-miss-score', '已丢弃');
        return createText('span', 'coo-rag-miss-score', '原文');
    }

    function buildDaySummaryBox(dayKey, dayText, emptyText) {
        const box = document.createElement('div');
        box.className = 'coo-story-summary';
        const head = document.createElement('div');
        head.className = 'coo-story-summary-head';
        head.appendChild(createText('span', 'coo-story-summary-label', '天摘要'));

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'coo-button coo-button-ghost coo-button-sm';
        button.dataset.cooDay = dayKey;
        if (dayText) {
            button.dataset.cooAction = 'dayRegenerate';
            button.appendChild(createIcon('fa-solid fa-rotate'));
            button.appendChild(createText('span', 'coo-button-label', '重新生成天摘要'));
            button.title = '重新生成该天的天摘要';
        } else {
            button.dataset.cooAction = 'dayGenerate';
            button.appendChild(createIcon('fa-solid fa-wand-magic-sparkles'));
            button.appendChild(createText('span', 'coo-button-label', '生成天摘要'));
            button.title = '为该天生成天摘要';
        }
        head.appendChild(button);
        box.appendChild(head);

        if (dayText) {
            box.appendChild(createText('div', 'coo-story-summary-body', dayText));
        } else {
            box.appendChild(createText('div', 'coo-role-empty coo-story-summary-empty',
                emptyText || '尚未生成天摘要'));
        }
        return box;
    }

    // mergedInto 非空：该天已被上层摘要吞并，徽章改为「已并入 Lx:… 合并摘要」标注，
    // 但天与楼层卡片照常展示（完整楼层时间线，楼层序号不出现断层）
    function buildDayGroup(dayKey, label, entryCount, level, dayText, floorCards, mergedInto) {
        const group = document.createElement('div');
        group.className = 'coo-story-item coo-story-day';
        const head = document.createElement('div');
        head.className = 'coo-story-item-head';
        head.appendChild(createText('span', 'coo-story-floor', `${label}（${entryCount} 条）`));
        if (mergedInto) {
            head.appendChild(createText('span', 'coo-story-merged', `已并入 ${mergedInto} 合并摘要`));
        } else {
            head.appendChild(buildLevelBadge(level));
        }
        group.appendChild(head);
        group.appendChild(buildDaySummaryBox(dayKey, dayText, level < 0 ? '该天已超出预算被丢弃' : null));
        for (const floorCard of floorCards) {
            group.appendChild(floorCard);
        }
        return group;
    }

    function buildUpperCard(node) {
        const card = document.createElement('div');
        card.className = 'coo-story-item coo-story-upper';
        const head = document.createElement('div');
        head.className = 'coo-story-item-head';
        head.appendChild(createText('span', 'coo-story-floor', `L${node.level} · ${node.startLabel}~${node.endLabel}`));
        head.appendChild(createText('span', 'coo-rag-hit-score', '合并摘要'));
        card.appendChild(head);
        card.appendChild(createText('div', 'coo-story-item-body', node.text));
        return card;
    }

    function isRoleTrackStaleFloor(floorInfo) {
        return Boolean(!floorInfo.valid && (floorInfo.stale || (floorInfo.hasSlot && floorInfo.states)));
    }

    // 楼层卡片内角色状态区：有变化才显示，整对象单行 JSON（{ "角色名":{…}, "角色名2":{…} }）；空/未追踪返回 null
    function buildRoleTrackFloorStates(floorInfo) {
        const states = floorInfo.states;
        if (!states || Object.keys(states).length === 0) return null;
        const section = document.createElement('div');
        section.className = 'coo-story-floor-roles';
        if (isRoleTrackStaleFloor(floorInfo)) {
            section.appendChild(createText('div', 'coo-subsummary-status', `${describeRoleTrackDirtyReason(floorInfo)}，以下角色状态为过期存档（仍参与最终合并），建议重新生成角色状态追踪`));
        }
        section.appendChild(createText('div', 'coo-story-item-body', JSON.stringify(states)));
        return section;
    }

    // 统一楼层卡片：该楼层故事条目 + 角色状态（roleTracking=false 或无覆盖时仅故事条目）
    function buildStoryFloorCard(floor, entries, floorInfo, roleTracking) {
        const card = document.createElement('div');
        card.className = 'coo-story-item coo-story-floor-card';
        const head = document.createElement('div');
        head.className = 'coo-story-item-head';
        head.appendChild(createText('span', 'coo-story-floor', `楼层${floor}（${entries.length} 条历程）`));
        if (roleTracking && floorInfo) {
            if (floorInfo.valid) {
                head.appendChild(createText('span', 'coo-rag-hit-score', '角色状态已追踪'));
            } else if (isRoleTrackStaleFloor(floorInfo)) {
                head.appendChild(createText('span', 'coo-rag-miss-score', '角色状态已过期'));
            } else {
                head.appendChild(createText('span', 'coo-rag-miss-score', '角色状态未追踪'));
            }
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'coo-button coo-button-ghost coo-button-sm';
            button.dataset.cooFloor = String(floor);
            if (floorInfo.valid || isRoleTrackStaleFloor(floorInfo)) {
                button.dataset.cooAction = 'roleTrackFloorRegenerate';
                button.appendChild(createIcon('fa-solid fa-rotate'));
                button.appendChild(createText('span', 'coo-button-label', '重新生成角色状态追踪'));
                button.title = `重新生成楼层${floor}的角色状态追踪`;
            } else {
                button.dataset.cooAction = 'roleTrackFloorGenerate';
                button.appendChild(createIcon('fa-solid fa-wand-magic-sparkles'));
                button.appendChild(createText('span', 'coo-button-label', '生成角色状态追踪'));
                button.title = `生成楼层${floor}的角色状态追踪`;
            }
            head.appendChild(button);
        }
        card.appendChild(head);
        if (entries.length === 0) {
            card.appendChild(createText('div', 'coo-story-item-meta', '本楼层无新增故事条目（条目与更早楼层重复，仅显示角色状态）'));
        }
        for (const entry of entries) {
            const row = document.createElement('div');
            row.className = 'coo-story-day-entry';
            const meta = [`楼层 ${entry.floor}`, entry.时间段, entry.地点].filter(Boolean).join(' · ');
            row.appendChild(createText('span', 'coo-story-item-meta', meta));
            if (entry.历程) {
                row.appendChild(createText('div', 'coo-story-item-body', entry.历程));
            }
            card.appendChild(row);
        }
        if (roleTracking && floorInfo) {
            const roleSection = buildRoleTrackFloorStates(floorInfo);
            if (roleSection) card.appendChild(roleSection);
        }
        return card;
    }

    // 按天分组 + 天内按楼层统一渲染：天摘要来自 SubSummary 快照，本次装配的折叠层级来自
    // stats.hier，角色状态来自 RoleTrack 单次快照（轻量口径：只读 extra + hash，不走 LLM）。
    // 楼层范围查询同时作用于历程条目与角色状态。
    function renderStoryList(scope) {
        const info = scope.querySelector('[data-coo-field="storyInfo"]');
        const list = scope.querySelector('[data-coo-field="storyList"]');
        if (!info || !list) return;
        const result = Engine.getStoryProgressRange(storyQuery.start, storyQuery.end);
        const hier = Engine.getStats().hier;
        const levelByDay = new Map();
        const mergedByDay = new Map();
        if (hier && Array.isArray(hier.days)) {
            for (const d of hier.days) {
                levelByDay.set(d.dayKey, d.level);
                if (d.mergedInto) mergedByDay.set(d.dayKey, d.mergedInto);
            }
        }
        const textByDay = new Map();
        const validUpper = [];
        const dayFloorsByDay = new Map();
        if (NS.SubSummary) {
            const cov = NS.SubSummary.getCoverage();
            for (const d of cov.days) {
                if (d.text) textByDay.set(d.dayKey, d.text);
                dayFloorsByDay.set(d.dayKey, d.floors || []);
            }
            for (const u of cov.upper) {
                if (u.text) validUpper.push(u);
            }
        }
        // 角色状态单次快照：只保留查询范围内的楼层（与历程范围同一 startFloor/endFloor 口径）
        const roleByFloor = new Map();
        const roleCov = (NS.RoleTrack && typeof NS.RoleTrack.getCoverage === 'function') ? NS.RoleTrack.getCoverage() : null;
        const roleTracking = !!(roleCov && roleCov.hasVariable);
        if (roleTracking) {
            for (const floorInfo of roleCov.floors) {
                if (floorInfo.floor < result.startFloor || floorInfo.floor > result.endFloor) continue;
                roleByFloor.set(floorInfo.floor, floorInfo);
            }
        }
        // 首现顺序按天分组；天内按楼层细分（楼层归属其首现天）
        const groups = new Map();
        const dayGroupOf = (dk) => {
            let g = groups.get(dk);
            if (!g) {
                g = { entries: [], floors: new Map() };
                groups.set(dk, g);
            }
            return g;
        };
        for (const entry of result.entries) {
            const g = dayGroupOf(storyDayKey(entry));
            g.entries.push(entry);
            let floorEntries = g.floors.get(entry.floor);
            if (!floorEntries) {
                floorEntries = [];
                g.floors.set(entry.floor, floorEntries);
            }
            floorEntries.push(entry);
        }
        // 有角色追踪覆盖但范围内无新增历程的楼层（条目与更早楼层重复被去重）：
        // 按自身所属天（SubSummary 天→楼层映射）放置楼层卡片，避免追踪结果在列表里消失
        if (roleTracking) {
            for (const [floor, floorInfo] of roleByFloor) {
                let placed = false;
                for (const g of groups.values()) {
                    if (g.floors.has(floor)) {
                        placed = true;
                        break;
                    }
                }
                if (placed) continue;
                let dk = 'unknown';
                for (const [dayKey, floors] of dayFloorsByDay) {
                    if (floors.includes(floor)) {
                        dk = dayKey;
                        break;
                    }
                }
                const g = dayGroupOf(dk);
                g.floors.set(floor, []);
            }
        }
        const folded = hier && hier.active ? hier.foldedDays : 0;
        const dropped = hier && hier.active ? hier.droppedDays : 0;
        info.textContent = `楼层 ${result.startFloor} - ${result.endFloor}，共 ${result.entries.length} 条历程，${groups.size} 天`
            + (hier && hier.active ? `（折叠 ${folded} 天，丢弃 ${dropped} 天，上层 ${validUpper.length} 个）` : '（未折叠，全量原文）')
            + (roleTracking ? `，已查角色状态追踪楼层 ${roleByFloor.size} 个` : '');
        list.textContent = '';
        if (groups.size === 0) {
            list.appendChild(createText('span', 'coo-role-empty', '该楼层范围内没有新的故事历程'));
            return;
        }
        for (const u of validUpper) {
            list.appendChild(buildUpperCard(u));
        }
        for (const [dayKey, g] of groups) {
            // 完整楼层时间线：被上层合并吞掉的天不再隐藏（仅加「已并入 Lx:…」标注），
            // 所有天的楼层卡片均展示，楼层序号连续无断层
            const level = levelByDay.has(dayKey) ? levelByDay.get(dayKey) : 0;
            const mergedInto = mergedByDay.get(dayKey) || null;
            const floorCards = [];
            const floorNumbers = [...g.floors.keys()].sort((a, b) => a - b);
            for (const floor of floorNumbers) {
                floorCards.push(buildStoryFloorCard(floor, g.floors.get(floor) || [], roleByFloor.get(floor), roleTracking));
            }
            list.appendChild(buildDayGroup(dayKey, storyDayLabel(dayKey), g.entries.length, level, textByDay.get(dayKey) || null, floorCards, mergedInto));
        }
    }

    function queryStoryRange(scope, start, end) {
        storyQuery = { start, end };
        renderStoryList(scope);
    }

    function handleStoryAction(scope, action) {
        const startInput = scope.querySelector('[data-coo-field="storyStart"]');
        const endInput = scope.querySelector('[data-coo-field="storyEnd"]');
        if (action === 'storyAll') {
            if (startInput) startInput.value = '1';
            if (endInput) endInput.value = '';
            queryStoryRange(scope, 1, '');
        } else if (action === 'storyQuery') {
            queryStoryRange(scope, startInput ? startInput.value : '1', endInput ? endInput.value : '');
        }
    }

    function handleDaySummaryAction(button, force) {
        const scope = button.closest ? button.closest('.coo-workspace') : null;
        if (scope && !requireConfigured(scope)) return;
        const dayKey = button.dataset.cooDay;
        if (!dayKey) return;
        NS.SubSummary.generateForDay(dayKey, { force });
    }

    function handleSubGenerateMissing(scope) {
        if (!requireConfigured(scope)) return;
        NS.SubSummary.generateMissing();
        updateSubSummaryStatus(scope);
    }

    function handleSubForceGenerateAll(scope) {
        if (!requireConfigured(scope)) return;
        NS.SubSummary.forceRebuild();
        updateSubSummaryStatus(scope);
    }

    // 擦除确认弹层：输入 ERASE_ALL_CONFIRM_TEXT 后才可执行，Esc/点遮罩/取消 关闭
    function showEraseAllConfirm(titleOrConfirm, warnText, placeholderText, onConfirm) {
        let title = '擦除全部层级摘要';
        let warn = '将清空全部天摘要与上层合并摘要，不影响故事历程原文。此操作不可撤销。';
        let placeholder = `输入「${ERASE_ALL_CONFIRM_TEXT}」以确认`;
        if (typeof titleOrConfirm === 'function') {
            onConfirm = titleOrConfirm;
        } else if (typeof titleOrConfirm === 'string') {
            title = titleOrConfirm;
            if (typeof warnText === 'string') warn = warnText;
            if (typeof placeholderText === 'string') placeholder = placeholderText;
        }
        const root = document.getElementById(ROOT_ID);
        if (!root || root.querySelector('.coo-erase-confirm-overlay')) return;

        const overlay = createText('div', 'coo-erase-confirm-overlay');
        const dialog = createText('div', 'coo-erase-confirm-dialog');
        dialog.appendChild(createText('div', 'coo-erase-confirm-title', title));
        dialog.appendChild(createText('div', 'coo-erase-confirm-warn', warn));
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'coo-erase-confirm-input';
        input.placeholder = placeholder;
        input.setAttribute('aria-label', '擦除确认口令');
        dialog.appendChild(input);

        const buttons = document.createElement('div');
        buttons.className = 'coo-erase-confirm-buttons';
        const cancelButton = createButton('取消', 'coo-button coo-button-ghost coo-button-sm');
        const confirmButton = createButton('确认擦除', 'coo-button coo-button-danger coo-button-sm', 'fa-solid fa-eraser');
        confirmButton.disabled = true;
        buttons.append(cancelButton, confirmButton);
        dialog.appendChild(buttons);
        overlay.appendChild(dialog);

        const onKey = (e) => { if (e.key === 'Escape') close(); };
        function close() {
            document.removeEventListener('keydown', onKey, true);
            overlay.remove();
        }
        input.addEventListener('input', () => {
            confirmButton.disabled = input.value.trim() !== ERASE_ALL_CONFIRM_TEXT;
        });
        cancelButton.addEventListener('click', close);
        confirmButton.addEventListener('click', () => {
            close();
            onConfirm();
        });
        overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
        document.addEventListener('keydown', onKey, true);

        root.appendChild(overlay);
        input.focus();
    }

    function handleSubEraseAll(scope) {
        showEraseAllConfirm(() => {
            NS.SubSummary.eraseAll();
            updateSubSummaryStatus(scope);
            updateHierInfo(scope);
        });
    }

    function createStoryToolbarGroup(label) {
        const group = document.createElement('div');
        group.className = 'coo-story-toolbar-group';
        group.appendChild(createText('span', 'coo-story-toolbar-label', label));
        return group;
    }

    function renderStoryTab(panel) {
        const section = createSection('fa-solid fa-route', '故事历程');

        const toolbar = document.createElement('div');
        toolbar.className = 'coo-story-toolbar';

        const queryGroup = createStoryToolbarGroup('楼层范围');
        queryGroup.appendChild(createStoryRangeField('起始楼层', 'storyStart'));
        queryGroup.appendChild(createStoryRangeField('结束楼层', 'storyEnd'));
        const queryButton = createButton('查看', 'coo-button coo-button-sm', 'fa-solid fa-magnifying-glass');
        queryButton.dataset.cooAction = 'storyQuery';
        queryButton.title = '查看指定楼层范围的故事历程与角色状态';
        const allButton = createButton('全部楼层', 'coo-button coo-button-ghost coo-button-sm', 'fa-solid fa-arrows-up-down');
        allButton.dataset.cooAction = 'storyAll';
        allButton.title = '查看全部楼层的故事历程与角色状态';
        queryGroup.append(queryButton, allButton);
        toolbar.appendChild(queryGroup);

        const subGroup = createStoryToolbarGroup('分层摘要');
        const subMissingButton = createButton('补齐缺失', 'coo-button coo-button-ghost coo-button-sm', 'fa-solid fa-compress');
        subMissingButton.dataset.cooAction = 'subGenerateMissing';
        subMissingButton.title = '后台补齐缺失的天摘要与上层合并摘要（不阻塞发送）';
        const subForceButton = createButton('强制重建全部', 'coo-button coo-button-ghost coo-button-sm', 'fa-solid fa-bolt');
        subForceButton.dataset.cooAction = 'subForceGenerateAll';
        subForceButton.title = '清空现有层级摘要后全部重新生成';
        const subEraseButton = createButton('擦除全部', 'coo-button coo-button-ghost coo-button-sm', 'fa-solid fa-eraser');
        subEraseButton.dataset.cooAction = 'subEraseAll';
        subEraseButton.title = '清空全部层级摘要（不影响故事历程原文）';
        subGroup.append(subMissingButton, subForceButton, subEraseButton);
        toolbar.appendChild(subGroup);

        const rtGroup = createStoryToolbarGroup('角色状态');
        const rtMissingButton = createButton('补齐缺失', 'coo-button coo-button-ghost coo-button-sm', 'fa-solid fa-wand-magic-sparkles');
        rtMissingButton.dataset.cooAction = 'roleTrackGenerateMissing';
        rtMissingButton.title = '后台补齐缺失的楼层状态追踪（已有有效的跳过）';
        const rtForceButton = createButton('强制重建全部', 'coo-button coo-button-ghost coo-button-sm', 'fa-solid fa-bolt');
        rtForceButton.dataset.cooAction = 'roleTrackForceRebuild';
        rtForceButton.title = '清空现有楼层追踪后全部重新生成';
        const rtEraseButton = createButton('擦除全部', 'coo-button coo-button-ghost coo-button-sm', 'fa-solid fa-eraser');
        rtEraseButton.dataset.cooAction = 'roleTrackEraseAll';
        rtEraseButton.title = '清空全部楼层的状态追踪（不影响故事历程原文与角色卡）';
        rtGroup.append(rtMissingButton, rtForceButton, rtEraseButton);
        toolbar.appendChild(rtGroup);
        section.appendChild(toolbar);

        const subStatus = createText('div', 'coo-subsummary-status', '分层摘要：空闲');
        subStatus.dataset.cooField = 'subSummaryStatus';
        const rtStatus = createText('div', 'coo-subsummary-status', '角色状态追踪：空闲');
        rtStatus.dataset.cooField = 'roleTrackStatus';

        const ragInfo = createText('div', 'coo-rag-info', '');
        ragInfo.dataset.cooField = 'hierInfo';
        const rtInfo = createText('div', 'coo-subsummary-status', '角色状态追踪：暂无数据');
        rtInfo.dataset.cooField = 'roleTrackInfo';
        const rtVarInfo = createText('div', 'coo-subsummary-status', '可变状态模版：检测中');
        rtVarInfo.dataset.cooField = 'roleTrackVarInfo';

        const info = createText('div', 'coo-story-info', '—');
        info.dataset.cooField = 'storyInfo';
        const list = document.createElement('div');
        list.className = 'coo-story-list';
        list.dataset.cooField = 'storyList';
        section.append(subStatus, rtStatus, ragInfo, rtInfo, rtVarInfo, info, list);
        panel.appendChild(section);

        const startInput = section.querySelector('[data-coo-field="storyStart"]');
        const endInput = section.querySelector('[data-coo-field="storyEnd"]');
        startInput.value = '1';
        endInput.value = '';
        updateSubSummaryStatus(section);
        updateRoleTrackStatus(section);
        updateRoleTrackInfo(section);
        updateHierInfo(section);
        queryStoryRange(section, 1, '');
    }

    function updateHierBadge(scope, field, validator) {
        const badge = scope.querySelector(`[data-coo-validity="${field}"]`);
        const textarea = scope.querySelector(`[data-coo-field="${field}"]`);
        if (!badge || !textarea) return;
        const valid = NS.SubSummary ? validator.call(NS.SubSummary, textarea.value) : false;
        badge.textContent = valid ? '(有效)' : '(无效)';
        badge.className = `coo-badge ${valid ? 'coo-badge-valid' : 'coo-badge-invalid'}`;
    }

    function updateSubSummaryBadge(scope) {
        if (!NS.SubSummary) return;
        updateHierBadge(scope, 'hierDayPrompt', NS.SubSummary.validateDayTemplate);
        updateHierBadge(scope, 'hierMergePrompt', NS.SubSummary.validateMergeTemplate);
        if (NS.SubSummary.validateExtraParams) {
            updateHierBadge(scope, 'subSummaryExtraParams', NS.SubSummary.validateExtraParams);
        }
    }

    function updateSubSummaryStatus(scope) {
        scope.querySelectorAll('[data-coo-field="subSummaryStatus"]').forEach((el) => {
            const status = NS.SubSummary ? NS.SubSummary.getStatus() : { running: false, current: '', done: 0, failed: 0, error: null, message: null };
            if (status.running) {
                el.textContent = `分层摘要生成中：${status.current}（成功 ${status.done} / 失败 ${status.failed}）`;
                el.className = 'coo-subsummary-status coo-subsummary-status-running';
            } else if (status.error) {
                el.textContent = `分层摘要：${status.error}`;
                el.className = 'coo-subsummary-status coo-subsummary-status-error';
            } else if (status.done > 0 || status.failed > 0) {
                el.textContent = `分层摘要完成：成功 ${status.done}，失败 ${status.failed}`;
                el.className = 'coo-subsummary-status';
            } else if (status.message) {
                el.textContent = `分层摘要：${status.message}`;
                el.className = 'coo-subsummary-status';
            } else {
                el.textContent = '分层摘要：空闲';
                el.className = 'coo-subsummary-status';
            }
        });
    }

    function requireConfigured(scope) {
        if (NS.SubSummary && NS.SubSummary.isConfigured()) return true;
        scope.querySelectorAll('[data-coo-field="subSummaryStatus"]').forEach((el) => {
            el.textContent = '分层摘要未配置：请在"分层摘要"选项卡选择 connection profile，或配置直连的 baseUrl、apiKey 和模型';
            el.className = 'coo-subsummary-status coo-subsummary-status-error';
        });
        return false;
    }

    function fillProfileSelect(select) {
        if (!select) return;
        const previous = select.value;
        const options = NS.SubSummary ? NS.SubSummary.getProfileOptions() : [];
        select.textContent = '';
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = options.length ? '(请选择)' : '（无可用 CC profile，Connection Manager 可能未启用）';
        select.appendChild(placeholder);
        for (const profile of options) {
            const opt = document.createElement('option');
            opt.value = profile.id;
            opt.textContent = `${profile.name}（${profile.model}）`;
            select.appendChild(opt);
        }
        const stillExists = previous && options.some((p) => p.id === previous);
        select.value = stillExists ? previous : '';
    }

    function applySubSummarySourceState(scope) {
        const sourceSelect = scope.querySelector('[data-coo-field="subSummarySource"]');
        const isProfile = Boolean(sourceSelect && sourceSelect.value === 'profile');
        for (const field of ['subSummaryBaseUrl', 'subSummaryApiKey', 'subSummaryModel']) {
            const input = scope.querySelector(`[data-coo-field="${field}"]`);
            if (!input) continue;
            input.disabled = isProfile;
            const row = input.closest ? input.closest('.coo-row') : null;
            if (row) row.classList.toggle('coo-row-disabled', isProfile);
        }
        const profileSelect = scope.querySelector('[data-coo-field="subSummaryProfileId"]');
        if (profileSelect) {
            profileSelect.disabled = !isProfile;
            const row = profileSelect.closest ? profileSelect.closest('.coo-row') : null;
            if (row) row.classList.toggle('coo-row-disabled', !isProfile);
        }
    }

    function renderSubSummaryTab(panel) {
        const section = createSection('fa-solid fa-compress', '分层摘要');
        section.appendChild(createSwitchRow('启用分层摘要', 'subSummaryToggle'));
        section.appendChild(createText('div', 'coo-preview-hint', 'AI 回复生成完成后后台补齐缺失的天摘要与上层合并摘要（手动生成不受此开关限制；当天未封天自动跳过，次日出现即转正；发送前永不等 LLM，缺失部分用原文兜底）'));
        section.appendChild(createSelectRow('连接方式', '直连走浏览器 fetch；profile 走 SillyTavern Connection Manager（API Key 由服务端解密，不经过浏览器）', 'subSummarySource', [
            { value: 'fetch', label: '直连（fetch）' },
            { value: 'profile', label: 'SillyTavern connection profile' },
        ]));
        section.appendChild(createSelectRow('连接 profile', '仅支持 Chat Completion 类型的 profile', 'subSummaryProfileId'));
        section.appendChild(createTextRow('API baseUrl', 'OpenAI 兼容接口，如 http://localhost:8080 或 http://localhost:8080/v1', 'subSummaryBaseUrl', { placeholder: 'http://localhost:8080' }));
        section.appendChild(createTextRow('API Key', '', 'subSummaryApiKey', { type: 'password' }));
        section.appendChild(createTextRow('模型名', '', 'subSummaryModel'));
        section.appendChild(createNumberRow('temperature', '（采样温度）', 'subSummaryTemperature', { min: 0, max: 2, step: 0.1 }));
        section.appendChild(createNumberRow('maxTokens', '（单次生成最大 token 数）', 'subSummaryMaxTokens', { min: 1, step: 1 }));
        section.appendChild(createNumberRow('并行数', '（批量生成同时进行的请求数，1 为串行；API 限流时调小）', 'subSummaryConcurrency', { min: 1, max: 8, step: 1 }));
        section.appendChild(createNumberRow('超时（秒）', '（单次请求超时，超时按失败重试；本地慢模型调大）', 'subSummaryTimeoutSec', { min: 10, max: 600, step: 10 }));
        section.appendChild(createNumberRow('合并扇入', '（连续几个同层摘要合并成一条父摘要）', 'hierFanin', { min: 2, max: 10, step: 1 }));
        section.appendChild(createTemplateBlock('profile 附加参数（JSON 对象，仅 profile 模式生效；如 {"top_p": 0.9}，CUSTOM 源另支持 custom_include_body / custom_include_headers）', 'subSummaryExtraParams', 3, 0));
        section.appendChild(createTemplateBlock('天摘要模板（{{当天历程}} 为当天全部历程占位符，长度由模板措辞控制）', 'hierDayPrompt', 8, 10));
        section.appendChild(createTemplateBlock('合并摘要模板（{{子摘要列表}} 为连续子摘要占位符，L2 及以上复用）', 'hierMergePrompt', 8, 10));
        section.appendChild(createText('div', 'coo-preview-hint', '纯设置页：生成状态、层级统计、补齐/重建/擦除按钮与摘要结果均在「故事历程」选项卡'));

        const settings = Settings.getSettings();
        section.querySelector('[data-coo-field="subSummaryToggle"]').checked = Boolean(settings.subSummaryToggle);
        const sourceSelect = section.querySelector('[data-coo-field="subSummarySource"]');
        sourceSelect.value = settings.subSummarySource === 'profile' ? 'profile' : 'fetch';
        const profileSelect = section.querySelector('[data-coo-field="subSummaryProfileId"]');
        fillProfileSelect(profileSelect);
        profileSelect.value = String(settings.subSummaryProfileId || '');
        section.querySelector('[data-coo-field="subSummaryBaseUrl"]').value = settings.subSummaryBaseUrl || '';
        section.querySelector('[data-coo-field="subSummaryApiKey"]').value = settings.subSummaryApiKey || '';
        section.querySelector('[data-coo-field="subSummaryModel"]').value = settings.subSummaryModel || '';
        section.querySelector('[data-coo-field="subSummaryTemperature"]').value = settings.subSummaryTemperature;
        section.querySelector('[data-coo-field="subSummaryMaxTokens"]').value = settings.subSummaryMaxTokens;
        section.querySelector('[data-coo-field="subSummaryConcurrency"]').value = settings.subSummaryConcurrency;
        section.querySelector('[data-coo-field="subSummaryTimeoutSec"]').value = settings.subSummaryTimeoutSec;
        section.querySelector('[data-coo-field="hierFanin"]').value = settings.hierFanin;
        section.querySelector('[data-coo-field="subSummaryExtraParams"]').value = settings.subSummaryExtraParams || '';
        section.querySelector('[data-coo-field="hierDayPrompt"]').value = settings.hierDayPrompt;
        section.querySelector('[data-coo-field="hierMergePrompt"]').value = settings.hierMergePrompt;
        applySubSummarySourceState(section);
        updateSubSummaryBadge(section);

        panel.appendChild(section);
    }

    function updateHierInfo(scope) {
        scope.querySelectorAll('[data-coo-field="hierInfo"]').forEach((el) => {
            if (!NS.SubSummary || typeof NS.SubSummary.getCoverage !== 'function') {
                el.textContent = '分层摘要统计：模块未加载';
                el.className = 'coo-subsummary-status';
                return;
            }
            const cov = NS.SubSummary.getCoverage();
            const l1 = cov.days.filter((d) => d.text).length;
            const up = cov.upper.filter((u) => u.text).length;
            el.textContent = `分层摘要统计：${cov.days.length} 天（天摘要 ${l1}），上层合并 ${up} 个，扇入 ${cov.fanin}`;
            el.className = 'coo-subsummary-status';
        });
    }

    // ------------------------------------------------------------------
    // 角色状态追踪 tab（roletrack.js）：独立连接 + 逐楼层 extra 存储。
    // ------------------------------------------------------------------

    function updateRoleTrackBadge(scope) {
        if (!NS.RoleTrack) return;
        const badge = scope.querySelector('[data-coo-validity="roleTrackPrompt"]');
        const textarea = scope.querySelector('[data-coo-field="roleTrackPrompt"]');
        if (badge && textarea) {
            const valid = NS.RoleTrack.validateRoleTrackTemplate(textarea.value);
            badge.textContent = valid ? '(有效)' : '(无效)';
            badge.className = `coo-badge ${valid ? 'coo-badge-valid' : 'coo-badge-invalid'}`;
        }
        const extraBadge = scope.querySelector('[data-coo-validity="roleTrackExtraParams"]');
        const extraTextarea = scope.querySelector('[data-coo-field="roleTrackExtraParams"]');
        if (extraBadge && extraTextarea) {
            const valid = NS.RoleTrack.validateExtraParams(extraTextarea.value);
            extraBadge.textContent = valid ? '(有效)' : '(无效)';
            extraBadge.className = `coo-badge ${valid ? 'coo-badge-valid' : 'coo-badge-invalid'}`;
        }
    }

    function updateRoleTrackStatus(scope) {
        scope.querySelectorAll('[data-coo-field="roleTrackStatus"]').forEach((el) => {
            const status = NS.RoleTrack ? NS.RoleTrack.getStatus() : { running: false, current: '', done: 0, failed: 0, error: null, message: null };
            if (status.running) {
                el.textContent = `角色状态追踪中：${status.current}（成功 ${status.done} / 失败 ${status.failed}）`;
                el.className = 'coo-subsummary-status coo-subsummary-status-running';
            } else if (status.error) {
                el.textContent = `角色状态追踪：${status.error}`;
                el.className = 'coo-subsummary-status coo-subsummary-status-error';
            } else if (status.done > 0 || status.failed > 0) {
                el.textContent = `角色状态追踪完成：成功 ${status.done}，失败 ${status.failed}`;
                el.className = 'coo-subsummary-status';
            } else if (status.message) {
                el.textContent = `角色状态追踪：${status.message}`;
                el.className = 'coo-subsummary-status';
            } else {
                el.textContent = '角色状态追踪：空闲';
                el.className = 'coo-subsummary-status';
            }
        });
    }

    // 角色状态统计行 + 可变模板预览共用一次 getCoverage 快照（调用方可传入已算好的 cov，避免一次刷新扫三遍）。
    function updateRoleTrackInfo(scope, covOpt) {
        const cov = covOpt || ((NS.RoleTrack && typeof NS.RoleTrack.getCoverage === 'function') ? NS.RoleTrack.getCoverage() : null);
        scope.querySelectorAll('[data-coo-field="roleTrackInfo"]').forEach((el) => {
            if (!cov) {
                el.textContent = '角色状态追踪：模块未加载';
                el.className = 'coo-subsummary-status';
                return;
            }
            if (!cov.hasVariable) {
                el.textContent = '角色状态追踪：角色卡模板中未检测到 <可变> 标记（请在基础设置 tab 的角色卡 JSON 模板属性行 // 注释中标记）';
                el.className = 'coo-subsummary-status coo-subsummary-status-error';
                return;
            }
            const stale = (typeof cov.stale === 'number') ? cov.stale : 0;
            const untracked = (typeof cov.untracked === 'number') ? cov.untracked : Math.max(0, cov.missing - stale);
            el.textContent = `角色状态追踪：已追踪 ${cov.tracked} / 共 ${cov.floors.length} 个有历程楼层（过期 ${stale}，从未追踪 ${untracked}），可变属性 ${cov.variableCount} 个`;
            el.className = 'coo-subsummary-status';
        });
        scope.querySelectorAll('[data-coo-field="roleTrackVarInfo"]').forEach((el) => {
            if (!cov) {
                el.textContent = '可变状态模版：模块未加载';
                return;
            }
            if (!cov.hasVariable) {
                el.textContent = '可变状态模版：未检测到 <可变> 标记';
                return;
            }
            const preview = (cov.variableTemplateText && cov.variableTemplateText.trim() !== '')
                ? cov.variableTemplateText
                : JSON.stringify(cov.variableTemplate);
            el.textContent = `可变状态模版（${cov.variableCount} 个可变属性）：${preview}`;
        });
    }

    function describeRoleTrackDirtyReason(floorInfo) {
        if (floorInfo.dirtyReason === 'template') return '可变模板已变更';
        if (floorInfo.dirtyReason === 'story') return '本楼层历程已变更';
        return '模板或历程已变更';
    }

    function fillRoleTrackProfileSelect(select) {
        if (!select) return;
        const previous = select.value;
        const options = NS.RoleTrack ? NS.RoleTrack.getProfileOptions() : [];
        select.textContent = '';
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = options.length ? '(请选择)' : '（无可用 CC profile，Connection Manager 可能未启用）';
        select.appendChild(placeholder);
        for (const profile of options) {
            const opt = document.createElement('option');
            opt.value = profile.id;
            opt.textContent = `${profile.name}（${profile.model}）`;
            select.appendChild(opt);
        }
        const stillExists = previous && options.some((p) => p.id === previous);
        select.value = stillExists ? previous : '';
    }

    function applyRoleTrackSourceState(scope) {
        const sourceSelect = scope.querySelector('[data-coo-field="roleTrackSource"]');
        const isProfile = Boolean(sourceSelect && sourceSelect.value === 'profile');
        for (const field of ['roleTrackBaseUrl', 'roleTrackApiKey', 'roleTrackModel']) {
            const input = scope.querySelector(`[data-coo-field="${field}"]`);
            if (!input) continue;
            input.disabled = isProfile;
            const row = input.closest ? input.closest('.coo-row') : null;
            if (row) row.classList.toggle('coo-row-disabled', isProfile);
        }
        const profileSelect = scope.querySelector('[data-coo-field="roleTrackProfileId"]');
        if (profileSelect) {
            profileSelect.disabled = !isProfile;
            const row = profileSelect.closest ? profileSelect.closest('.coo-row') : null;
            if (row) row.classList.toggle('coo-row-disabled', !isProfile);
        }
    }

    function requireRoleTrackConfigured(scope) {
        if (NS.RoleTrack && NS.RoleTrack.isConfigured()) return true;
        scope.querySelectorAll('[data-coo-field="roleTrackStatus"]').forEach((el) => {
            el.textContent = '角色状态追踪未配置：请在"角色状态"选项卡选择 connection profile，或配置直连的 baseUrl、apiKey 和模型';
            el.className = 'coo-subsummary-status coo-subsummary-status-error';
        });
        return false;
    }

    function handleRoleTrackFloorAction(button, force) {
        const scope = button.closest ? button.closest('.coo-workspace') : null;
        if (scope && !requireRoleTrackConfigured(scope)) return;
        const floor = parseInt(button.dataset.cooFloor, 10);
        if (isNaN(floor) || floor < 1) return;
        NS.RoleTrack.generateForFloor(floor, { force });
    }

    function handleRoleTrackGenerateMissing(scope) {
        if (!requireRoleTrackConfigured(scope)) return;
        NS.RoleTrack.generateMissing();
        updateRoleTrackStatus(scope);
    }

    function handleRoleTrackForceRebuild(scope) {
        if (!requireRoleTrackConfigured(scope)) return;
        NS.RoleTrack.forceRebuild();
        updateRoleTrackStatus(scope);
    }

    function handleRoleTrackEraseAll(scope) {
        showEraseAllConfirm('擦除全部角色状态追踪', '将清空全部楼层 extra 中的状态追踪，不影响故事历程原文与角色卡。此操作不可撤销。', '输入「确认全部擦除」以确认', () => {
            NS.RoleTrack.eraseAll();
            updateRoleTrackStatus(scope);
            updateRoleTrackInfo(scope);
            renderStoryList(scope);
        });
    }

    function renderRoleTrackTab(panel) {
        const section = createSection('fa-solid fa-user-clock', '角色状态');
        section.appendChild(createSwitchRow('启用角色状态追踪', 'roleTrackToggle'));
        section.appendChild(createText('div', 'coo-preview-hint', '助手新回复到达后后台追踪本楼层 L0 的可变状态（手动生成不受此开关限制；结果存楼层 extra，角色卡按楼层顺序合并；发送前不等待追踪）'));
        section.appendChild(createSelectRow('连接方式', '直连走浏览器 fetch；profile 走 SillyTavern Connection Manager（API Key 由服务端解密，不经过浏览器）', 'roleTrackSource', [
            { value: 'fetch', label: '直连（fetch）' },
            { value: 'profile', label: 'SillyTavern connection profile' },
        ]));
        section.appendChild(createSelectRow('连接 profile', '仅支持 Chat Completion 类型的 profile', 'roleTrackProfileId'));
        section.appendChild(createTextRow('API baseUrl', 'OpenAI 兼容接口，如 http://localhost:8080 或 http://localhost:8080/v1', 'roleTrackBaseUrl', { placeholder: 'http://localhost:8080' }));
        section.appendChild(createTextRow('API Key', '', 'roleTrackApiKey', { type: 'password' }));
        section.appendChild(createTextRow('模型名', '', 'roleTrackModel'));
        section.appendChild(createNumberRow('temperature', '（采样温度）', 'roleTrackTemperature', { min: 0, max: 2, step: 0.1 }));
        section.appendChild(createNumberRow('maxTokens', '（单次追踪最大 token 数）', 'roleTrackMaxTokens', { min: 1, step: 1 }));
        section.appendChild(createNumberRow('并行数', '（批量补齐同时进行的请求数，1 为串行；API 限流时调小）', 'roleTrackConcurrency', { min: 1, max: 8, step: 1 }));
        section.appendChild(createNumberRow('超时（秒）', '（单次请求超时，超时按失败重试；本地慢模型调大）', 'roleTrackTimeoutSec', { min: 10, max: 600, step: 10 }));
        section.appendChild(createTemplateBlock('profile 附加参数（JSON 对象，仅 profile 模式生效）', 'roleTrackExtraParams', 3, 0));
        section.appendChild(createTemplateBlock('状态追踪模板（{{可变状态模版}} / {{角色列表}} / {{故事历程}} 三个占位符必填）', 'roleTrackPrompt', 10, 10));
        section.appendChild(createText('div', 'coo-preview-hint', '纯设置页：追踪状态、统计、可变状态模版预览、补齐/重建/擦除按钮与逐楼层角色状态均在「故事历程」选项卡'));

        const settings = Settings.getSettings();
        section.querySelector('[data-coo-field="roleTrackToggle"]').checked = Boolean(settings.roleTrackToggle);
        const sourceSelect = section.querySelector('[data-coo-field="roleTrackSource"]');
        sourceSelect.value = settings.roleTrackSource === 'profile' ? 'profile' : 'fetch';
        const profileSelect = section.querySelector('[data-coo-field="roleTrackProfileId"]');
        fillRoleTrackProfileSelect(profileSelect);
        profileSelect.value = String(settings.roleTrackProfileId || '');
        section.querySelector('[data-coo-field="roleTrackBaseUrl"]').value = settings.roleTrackBaseUrl || '';
        section.querySelector('[data-coo-field="roleTrackApiKey"]').value = settings.roleTrackApiKey || '';
        section.querySelector('[data-coo-field="roleTrackModel"]').value = settings.roleTrackModel || '';
        section.querySelector('[data-coo-field="roleTrackTemperature"]').value = settings.roleTrackTemperature;
        section.querySelector('[data-coo-field="roleTrackMaxTokens"]').value = settings.roleTrackMaxTokens;
        section.querySelector('[data-coo-field="roleTrackConcurrency"]').value = settings.roleTrackConcurrency;
        section.querySelector('[data-coo-field="roleTrackTimeoutSec"]').value = settings.roleTrackTimeoutSec;
        section.querySelector('[data-coo-field="roleTrackExtraParams"]').value = settings.roleTrackExtraParams || '';
        section.querySelector('[data-coo-field="roleTrackPrompt"]').value = settings.roleTrackPrompt;
        applyRoleTrackSourceState(section);
        updateRoleTrackBadge(section);

        panel.appendChild(section);
    }

    function renderPreviewText(scope) {
        const box = scope.querySelector('[data-coo-field="previewText"]');
        if (!box) return;
        const text = Engine.getStats().lastMessage;
        box.textContent = text || '暂无数据（打开窗口或生成一次后自动刷新）';
        box.classList.toggle('coo-preview-empty', !text);
    }

    function renderPreviewTab(panel) {
        const section = createSection('fa-solid fa-paper-plane', '发送预览');
        section.appendChild(createText('div', 'coo-preview-hint', '与正常生成同一逻辑，按当前聊天实时拼接的最后一条消息（若现在生成将原样发送）'));
        const box = document.createElement('pre');
        box.className = 'coo-preview-text';
        box.dataset.cooField = 'previewText';
        box.setAttribute('aria-label', '发送预览内容');
        section.appendChild(box);
        panel.appendChild(section);
        renderPreviewText(panel);
    }

    const TAB_RENDERERS = {
        settings: renderSettingsTab,
        roles: renderRolesTab,
        story: renderStoryTab,
        subsummary: renderSubSummaryTab,
        roletrack: renderRoleTrackTab,
        preview: renderPreviewTab,
    };

    function renderActiveTab(shell) {
        const workspace = shell.querySelector('.coo-workspace');
        if (!workspace) return;
        workspace.textContent = '';

        const panel = document.createElement('div');
        panel.className = 'coo-tab-panel';
        panel.dataset.cooTab = activeTabId;
        (TAB_RENDERERS[activeTabId] || renderSettingsTab)(panel);
        workspace.appendChild(panel);

        updateStatsValues(shell);

        shell.querySelectorAll('.coo-nav-item').forEach((item) => {
            item.classList.toggle('coo-nav-item-active', item.dataset.cooTab === activeTabId);
            item.setAttribute('aria-pressed', item.dataset.cooTab === activeTabId ? 'true' : 'false');
        });
    }

    function setActiveTab(shell, tabId) {
        if (!TABS.some((tab) => tab.id === tabId)) return;
        activeTabId = tabId;
        writeStorage(TAB_STORAGE_KEY, tabId);
        renderActiveTab(shell);
    }

    // ------------------------------------------------------------------
    // Stats + role renderers (scoped to the current workspace)
    // ------------------------------------------------------------------

    function updateStatsValues(scope) {
        const stats = Engine.getStats();
        scope.querySelectorAll('[data-coo-field="failedFloors"]').forEach((failed) => {
            failed.textContent = stats.failedFloors.length > 0 ? stats.failedFloors.join(', ') : '无';
            failed.classList.toggle('coo-stat-bad', stats.failedFloors.length > 0);
        });
        const tokenLimit = Settings.get('tokenLimit');
        scope.querySelectorAll('[data-coo-field="tokenCount"]').forEach((token) => {
            const count = stats.tokenCount;
            token.textContent = `${count} / ${tokenLimit}`;
            token.classList.toggle('coo-stat-bad', count > tokenLimit);
        });
        updateHierDisplay(scope, stats.hier);
        renderPreviewText(scope);
    }

    function updateHierDisplay(scope, hier) {
        const hierInfo = scope.querySelector('[data-coo-field="hierInfo"]');
        if (hierInfo) {
            if (!hier) {
                hierInfo.textContent = '分层折叠：暂无数据（打开窗口或生成一次后刷新）';
            } else if (hier.active) {
                hierInfo.textContent = `分层折叠已启用：折叠 ${hier.foldedDays} 天，丢弃 ${hier.droppedDays} 天`;
            } else if (hier.willActivate) {
                hierInfo.textContent = '分层折叠将在下次生成时启用（当前历程超出预算）';
            } else {
                hierInfo.textContent = '分层折叠未启用（当前历程在预算内，全量原文）';
            }
        }
        // 层级徽章画在故事列表的天卡片上，hier 数据变化时重绘
        renderStoryList(scope);
        updateHierInfo(scope);
    }

    function buildRoleTree(container, roleObj) {
        container.textContent = '';
        if (!roleObj || typeof roleObj !== 'object') {
            container.appendChild(createText('span', 'coo-role-empty', '无信息'));
            return;
        }

        function render(obj, parent, depth) {
            for (const key of Object.keys(obj)) {
                const value = obj[key];
                const row = document.createElement('div');
                row.className = 'coo-role-row';
                row.style.paddingLeft = `${depth * 22}px`;

                const label = document.createElement('b');
                label.className = 'coo-role-key';
                label.textContent = `${key}:`;
                row.appendChild(label);

                if (value !== null && typeof value === 'object') {
                    const child = document.createElement('div');
                    child.className = 'coo-role-children';
                    row.appendChild(child);
                    render(value, child, depth + 1);
                } else {
                    row.appendChild(createText('span', 'coo-role-value', String(value)));
                }
                parent.appendChild(row);
            }
        }

        render(roleObj, container, 0);
    }

    function renderRoleSelect(scope) {
        const stats = Engine.getStats();
        const select = scope.querySelector('[data-coo-field="roleSelect"]');
        if (!select) return;

        const roles = stats.roles || {};
        const activeNames = new Set(stats.activeRoleNames || []);
        const names = Object.keys(roles);
        if (selectedRoleName && !roles[selectedRoleName]) selectedRoleName = '';

        const previous = select.value;
        select.textContent = '';
        const placeholder = document.createElement('option');
        placeholder.value = '';
        placeholder.textContent = names.length > 0 ? '请选择角色' : '无角色';
        select.appendChild(placeholder);
        for (const name of names) {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = activeNames.has(name) ? `${name} <活跃角色>` : name;
            select.appendChild(option);
        }
        select.value = selectedRoleName || (names.includes(previous) ? previous : '');
    }

    function renderRoleInfo(scope) {
        const info = scope.querySelector('[data-coo-field="roleInfo"]');
        if (!info) return;
        const stats = Engine.getStats();
        const role = stats.roles?.[selectedRoleName];
        if (!selectedRoleName || !role) {
            info.textContent = '';
            info.appendChild(createText('span', 'coo-role-empty', '请选择角色以查看信息'));
            return;
        }
        buildRoleTree(info, role);
    }

    // Engine stats 只刷轻量行（状态文本/预览/故事列表）；角色状态的覆盖扫描
    // 只由角色状态自身的完成事件（onRoleTrackStatusChanged）与 tab 打开驱动，
    // 避免每次生成统计都全量扫一遍 extra + hash。
    function refreshActiveTabData(shell) {
        const workspace = shell.querySelector('.coo-workspace');
        if (!workspace) return;
        updateStatsValues(shell);
        updateSubSummaryStatus(shell);
        updateRoleTrackStatus(shell);
        if (activeTabId === 'roles') {
            renderRoleSelect(workspace);
            renderRoleInfo(workspace);
        }
    }

    // ------------------------------------------------------------------
    // Sidebar collapse
    // ------------------------------------------------------------------

    function setSidebarCollapsed(shell, collapsed) {
        const body = shell.querySelector('.coo-shell-body');
        const toggle = shell.querySelector('[data-coo-action="toggleSidebar"]');
        if (body) body.classList.toggle('coo-sidebar-collapsed', collapsed);
        if (toggle) {
            toggle.textContent = '';
            toggle.appendChild(createIcon(collapsed ? 'fa-solid fa-chevron-right' : 'fa-solid fa-chevron-left'));
            toggle.title = collapsed ? '展开侧边栏' : '折叠侧边栏';
            toggle.setAttribute('aria-label', collapsed ? '展开侧边栏' : '折叠侧边栏');
        }
        writeStorage(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
    }

    // ------------------------------------------------------------------
    // Interactions
    // ------------------------------------------------------------------

    function bindShell(shell) {
        if (shell.dataset.cooBound) return;
        shell.dataset.cooBound = 'true';

        shell.querySelector('[data-coo-action="close"]').addEventListener('click', () => {
            shell.hidden = true;
        });

        shell.querySelectorAll('.coo-nav-item').forEach((item) => {
            item.addEventListener('click', () => setActiveTab(shell, item.dataset.cooTab));
        });

        shell.querySelector('[data-coo-action="toggleSidebar"]').addEventListener('click', () => {
            const body = shell.querySelector('.coo-shell-body');
            setSidebarCollapsed(shell, !body.classList.contains('coo-sidebar-collapsed'));
        });

        const workspace = shell.querySelector('.coo-workspace');

        workspace.addEventListener('input', (event) => {
            const field = event.target && event.target.dataset ? event.target.dataset.cooField : null;
            if (!field) return;
            switch (field) {
                case 'extensionToggle':
                    Settings.set('extensionToggle', Boolean(event.target.checked));
                    break;
                case 'roleCardToggle':
                    Settings.set('roleCardToggle', Boolean(event.target.checked));
                    break;
                case 'roleCardMaxSlots': {
                    const value = parseInt(event.target.value, 10);
                    const min = (NS.Constants && NS.Constants.ROLE_CARD_SLOTS_MIN) || 1;
                    const max = (NS.Constants && NS.Constants.ROLE_CARD_SLOTS_MAX) || 50;
                    const fallback = Settings.defaultSettings.roleCardMaxSlots;
                    Settings.set('roleCardMaxSlots', isNaN(value) ? fallback : Math.min(Math.max(min, value), max));
                    break;
                }
                case 'keepCount': {
                    const value = parseInt(event.target.value);
                    Settings.set('keepCount', isNaN(value) ? 0 : value);
                    break;
                }
                case 'tokenLimit': {
                    const value = parseInt(event.target.value);
                    Settings.set('tokenLimit', isNaN(value) ? 0 : value);
                    break;
                }
                case 'hierFanin': {
                    const value = parseInt(event.target.value, 10);
                    const min = (NS.Constants && NS.Constants.HIER_FANIN_MIN) || 2;
                    const max = (NS.Constants && NS.Constants.HIER_FANIN_MAX) || 10;
                    const fallback = Settings.defaultSettings.hierFanin;
                    Settings.set('hierFanin', isNaN(value) ? fallback : Math.min(Math.max(min, value), max));
                    break;
                }
                case 'subSummaryExtraParams':
                    Settings.set('subSummaryExtraParams', event.target.value);
                    updateSubSummaryBadge(workspace);
                    break;
                case 'hierDayPrompt':
                    Settings.set('hierDayPrompt', event.target.value);
                    updateSubSummaryBadge(workspace);
                    break;
                case 'hierMergePrompt':
                    Settings.set('hierMergePrompt', event.target.value);
                    updateSubSummaryBadge(workspace);
                    break;
                case 'historyPrompt':
                    Settings.set('historyPrompt', event.target.value);
                    updateValidityBadge(workspace, 'historyPrompt');
                    break;
                case 'characterPromptScope': {
                    const nextScope = event.target.value === 'chat' ? 'chat' : 'global';
                    const template = Settings.setCharacterPromptScope(nextScope);
                    if (template === null) {
                        // chat_metadata 不可用（无聊天打开等）：回滚选择
                        event.target.value = 'global';
                        console.warn('[Chat History Optimization] 当前没有可用的聊天，无法保存到当前聊天。');
                    } else {
                        const textarea = workspace.querySelector('[data-coo-field="characterPrompt"]');
                        if (textarea) textarea.value = template;
                        updateValidityBadge(workspace, 'characterPrompt');
                    }
                    break;
                }
                case 'characterPrompt': {
                    // 编辑按「使用范围」写入：当前聊天 → chat_metadata 覆盖档，
                    // 全局 → extension_settings（其他聊天的默认模板）。
                    const scopeSelect = workspace.querySelector('[data-coo-field="characterPromptScope"]');
                    if (scopeSelect && scopeSelect.value === 'chat') {
                        Settings.setCharacterPromptChat(event.target.value);
                    } else {
                        Settings.set('characterPrompt', event.target.value);
                    }
                    updateValidityBadge(workspace, 'characterPrompt');
                    break;
                }
                case 'roleTrackToggle':
                    Settings.set('roleTrackToggle', Boolean(event.target.checked));
                    break;
                case 'roleTrackExtraParams':
                    Settings.set('roleTrackExtraParams', event.target.value);
                    updateRoleTrackBadge(workspace);
                    break;
                case 'roleTrackPrompt':
                    Settings.set('roleTrackPrompt', event.target.value);
                    updateRoleTrackBadge(workspace);
                    break;
                case 'subSummaryToggle':
                    Settings.set('subSummaryToggle', Boolean(event.target.checked));
                    break;
                case 'roleTrackSource':
                    Settings.set('roleTrackSource', event.target.value === 'profile' ? 'profile' : 'fetch');
                    applyRoleTrackSourceState(workspace);
                    break;
                case 'roleTrackProfileId':
                    Settings.set('roleTrackProfileId', event.target.value);
                    break;
                case 'roleTrackBaseUrl':
                    Settings.set('roleTrackBaseUrl', event.target.value);
                    break;
                case 'roleTrackApiKey':
                    Settings.set('roleTrackApiKey', event.target.value);
                    break;
                case 'roleTrackModel':
                    Settings.set('roleTrackModel', event.target.value);
                    break;
                case 'roleTrackTemperature': {
                    const value = parseFloat(event.target.value);
                    Settings.set('roleTrackTemperature', isNaN(value) ? Settings.defaultSettings.roleTrackTemperature : value);
                    break;
                }
                case 'roleTrackMaxTokens': {
                    const value = parseInt(event.target.value, 10);
                    Settings.set('roleTrackMaxTokens', isNaN(value) || value <= 0 ? Settings.defaultSettings.roleTrackMaxTokens : value);
                    break;
                }
                case 'roleTrackConcurrency': {
                    const value = parseInt(event.target.value, 10);
                    const max = (NS.Constants && NS.Constants.ROLETRACK_CONCURRENCY_MAX) || 8;
                    const fallback = Settings.defaultSettings.roleTrackConcurrency;
                    Settings.set('roleTrackConcurrency', isNaN(value) ? fallback : Math.min(Math.max(1, value), max));
                    break;
                }
                case 'roleTrackTimeoutSec': {
                    const value = parseInt(event.target.value, 10);
                    const minMs = (NS.Constants && NS.Constants.SUBSUMMARY_TIMEOUT_MIN_MS) || 10000;
                    const maxMs = (NS.Constants && NS.Constants.SUBSUMMARY_TIMEOUT_MAX_MS) || 600000;
                    const fallback = Settings.defaultSettings.roleTrackTimeoutSec;
                    Settings.set('roleTrackTimeoutSec', isNaN(value) ? fallback : Math.min(Math.max(Math.round(minMs / 1000), value), Math.round(maxMs / 1000)));
                    break;
                }
                case 'subSummarySource':
                    Settings.set('subSummarySource', event.target.value === 'profile' ? 'profile' : 'fetch');
                    applySubSummarySourceState(workspace);
                    break;
                case 'subSummaryProfileId':
                    Settings.set('subSummaryProfileId', event.target.value);
                    break;
                case 'subSummaryBaseUrl':
                    Settings.set('subSummaryBaseUrl', event.target.value);
                    break;
                case 'subSummaryApiKey':
                    Settings.set('subSummaryApiKey', event.target.value);
                    break;
                case 'subSummaryModel':
                    Settings.set('subSummaryModel', event.target.value);
                    break;

                case 'subSummaryTemperature': {
                    const value = parseFloat(event.target.value);
                    Settings.set('subSummaryTemperature', isNaN(value) ? Settings.defaultSettings.subSummaryTemperature : value);
                    break;
                }
                case 'subSummaryMaxTokens': {
                    const value = parseInt(event.target.value, 10);
                    Settings.set('subSummaryMaxTokens', isNaN(value) || value <= 0 ? Settings.defaultSettings.subSummaryMaxTokens : value);
                    break;
                }
                case 'subSummaryConcurrency': {
                    const value = parseInt(event.target.value, 10);
                    const max = (NS.Constants && NS.Constants.SUBSUMMARY_CONCURRENCY_MAX) || 8;
                    const fallback = Settings.defaultSettings.subSummaryConcurrency;
                    Settings.set('subSummaryConcurrency', isNaN(value) ? fallback : Math.min(Math.max(1, value), max));
                    break;
                }
                case 'subSummaryTimeoutSec': {
                    const value = parseInt(event.target.value, 10);
                    const minMs = (NS.Constants && NS.Constants.SUBSUMMARY_TIMEOUT_MIN_MS) || 10000;
                    const maxMs = (NS.Constants && NS.Constants.SUBSUMMARY_TIMEOUT_MAX_MS) || 600000;
                    const fallback = Settings.defaultSettings.subSummaryTimeoutSec;
                    Settings.set('subSummaryTimeoutSec', isNaN(value) ? fallback : Math.min(Math.max(Math.round(minMs / 1000), value), Math.round(maxMs / 1000)));
                    break;
                }
                default:
                    break;
            }
            if (event.target.type === 'range') {
                refreshSliderValues(workspace);
            }
        });

        workspace.addEventListener('change', (event) => {
            const field = event.target && event.target.dataset ? event.target.dataset.cooField : null;
            if (field === 'roleSelect') {
                selectedRoleName = event.target.value;
                renderRoleInfo(workspace);
            }
        });

        workspace.addEventListener('click', (event) => {
            const target = event.target;
            const closest = target && target.closest ? target.closest.bind(target) : null;
            const actionButton = closest ? closest('[data-coo-action]') : null;
            if (actionButton) {
                const action = actionButton.dataset.cooAction;
                if (action === 'storyAll' || action === 'storyQuery') {
                    handleStoryAction(workspace, action);
                } else if (action === 'subGenerateMissing') {
                    handleSubGenerateMissing(workspace);
                } else if (action === 'subForceGenerateAll') {
                    handleSubForceGenerateAll(workspace);
                } else if (action === 'subEraseAll') {
                    handleSubEraseAll(workspace);
                } else if (action === 'dayGenerate' || action === 'dayRegenerate') {
                    handleDaySummaryAction(actionButton, action === 'dayRegenerate');
                } else if (action === 'roleTrackGenerateMissing') {
                    handleRoleTrackGenerateMissing(workspace);
                } else if (action === 'roleTrackForceRebuild') {
                    handleRoleTrackForceRebuild(workspace);
                } else if (action === 'roleTrackEraseAll') {
                    handleRoleTrackEraseAll(workspace);
                } else if (action === 'roleTrackFloorGenerate' || action === 'roleTrackFloorRegenerate') {
                    handleRoleTrackFloorAction(actionButton, action === 'roleTrackFloorRegenerate');
                }
                return;
            }
            const resetButton = closest ? closest('[data-coo-reset]') : null;
            if (!resetButton) return;
            const field = resetButton.dataset.cooReset;
            const textarea = workspace.querySelector(`[data-coo-field="${field}"]`);
            if (!textarea) return;
            textarea.value = Settings.defaultSettings[field];
            if (field === 'characterPrompt') {
                // 重置按「使用范围」写入：当前聊天 → 覆盖档置为默认模板；
                // 全局 → 全局设置置为默认模板。
                const scopeSelect = workspace.querySelector('[data-coo-field="characterPromptScope"]');
                if (scopeSelect && scopeSelect.value === 'chat') {
                    Settings.setCharacterPromptChat(textarea.value);
                } else {
                    Settings.set('characterPrompt', textarea.value);
                }
            } else {
                Settings.set(field, textarea.value);
            }
            if (field === 'hierDayPrompt' || field === 'hierMergePrompt' || field === 'subSummaryExtraParams') {
                updateSubSummaryBadge(workspace);
            } else if (field === 'roleTrackPrompt' || field === 'roleTrackExtraParams') {
                updateRoleTrackBadge(workspace);
            } else {
                updateValidityBadge(workspace, field);
            }
        });

        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !shell.hidden) {
                shell.hidden = true;
            }
        });

        setSidebarCollapsed(shell, readStorage(SIDEBAR_STORAGE_KEY, '0') === '1');
    }

    function onStatsChanged() {
        const root = document.getElementById(ROOT_ID);
        const shell = root ? root.querySelector('.coo-shell') : null;
        if (!shell || shell.hidden) return;
        refreshActiveTabData(shell);
    }

    // 分层摘要状态变化：状态行文本始终原地更新；故事历程 tab 下，
    // 批次结束（running=false）或单天完成（lastDone 非空）时重绘天分组列表
    // （天数少，重绘成本低）。
    function onSubSummaryStatusChanged(snapshot) {
        const root = document.getElementById(ROOT_ID);
        const shell = root ? root.querySelector('.coo-shell') : null;
        if (!shell || shell.hidden) return;
        updateSubSummaryStatus(shell);
        updateHierInfo(shell);
        if (activeTabId !== 'story') return;
        const workspace = shell.querySelector('.coo-workspace');
        if (!workspace) return;
        if ((snapshot && snapshot.running === false) || (snapshot && snapshot.lastDone)) {
            renderStoryList(workspace);
        }
    }

    // 角色状态追踪状态变化：中间进度 tick 只原地更新状态行文本（零扫描）；
    // 批次结束或单楼层完成时才做一次快照刷统计行 + 故事历程列表（楼层卡片在故事历程 tab 内）。
    function onRoleTrackStatusChanged(snapshot) {
        const root = document.getElementById(ROOT_ID);
        const shell = root ? root.querySelector('.coo-shell') : null;
        if (!shell || shell.hidden) return;
        updateRoleTrackStatus(shell);
        const finished = (snapshot && snapshot.running === false) || (snapshot && snapshot.lastDone);
        if (!finished) return;
        if (activeTabId !== 'story') return;
        const workspace = shell.querySelector('.coo-workspace');
        if (!workspace) return;
        updateRoleTrackInfo(workspace);
        renderStoryList(workspace);
    }

    // ------------------------------------------------------------------
    // <NEW_STORY_DATA> 解析失败气泡（NS.Engine.onParseFail 驱动，自动隐藏）
    // ------------------------------------------------------------------
    const PARSE_FAIL_BUBBLE_ID = 'coo-parsefail-bubble';
    let parseFailTimer = null;

    function showParseFailBubble(details) {
        const root = document.getElementById(ROOT_ID) || ensureRoot();
        let bubble = document.getElementById(PARSE_FAIL_BUBBLE_ID);
        if (!bubble) {
            bubble = document.createElement('div');
            bubble.id = PARSE_FAIL_BUBBLE_ID;
            bubble.className = 'coo-parsefail-bubble';
            bubble.hidden = true;
            root.appendChild(bubble);
        }
        const lines = (details || [])
            .map(d => `楼层${d.index}：${(d.reasons || []).join('；')}`);
        bubble.textContent = `NEW_STORY_DATA 解析失败（${lines.join('；')}）`;
        bubble.hidden = false;
        if (parseFailTimer) clearTimeout(parseFailTimer);
        parseFailTimer = setTimeout(hideParseFailBubble, Constants.PARSE_FAIL_BUBBLE_TIMEOUT_MS);
    }

    function hideParseFailBubble() {
        if (parseFailTimer) {
            clearTimeout(parseFailTimer);
            parseFailTimer = null;
        }
        const bubble = document.getElementById(PARSE_FAIL_BUBBLE_ID);
        if (bubble) bubble.hidden = true;
    }

    // ------------------------------------------------------------------
    // Shell visibility
    // ------------------------------------------------------------------

    function toggleShell(forceOpen = false) {
        const root = ensureRoot();
        const shell = root.querySelector('.coo-shell');
        if (!shell) return;
        shell.hidden = forceOpen ? false : !shell.hidden;
        if (!shell.hidden) {
            renderActiveTab(shell);
            Engine.refreshStats();
        }
    }

    // ------------------------------------------------------------------
    // Extension menu entry (wand dropdown), borrowed from yuzuki-Memory
    // ------------------------------------------------------------------

    function getExtensionMenuHost() {
        return document.getElementById('extensionsMenu');
    }

    function createExtensionMenuEntry() {
        const entry = document.createElement('div');
        entry.id = EXTENSION_ENTRY_ID;
        entry.className = 'extension_container interactable coo-extension-entry';
        entry.title = DISPLAY_NAME;
        entry.setAttribute('role', 'button');
        entry.setAttribute('aria-label', DISPLAY_NAME);
        entry.tabIndex = 0;

        const row = document.createElement('div');
        row.id = EXTENSION_ROW_ID;
        row.className = 'list-group-item flex-container flexGap5 interactable coo-extension-row';
        row.setAttribute('role', 'listitem');
        row.tabIndex = 0;
        row.title = DISPLAY_NAME;

        const icon = document.createElement('div');
        icon.id = EXTENSION_ICON_ID;
        icon.className = `fa-fw ${BRAND_ICON} extensionsMenuExtensionButton coo-extension-icon`;
        icon.setAttribute('role', 'button');
        icon.tabIndex = 0;

        const label = createText('span', 'coo-extension-label', DISPLAY_NAME);

        row.append(icon, label);
        entry.appendChild(row);

        const handleOpen = (event) => {
            event.preventDefault();
            event.stopPropagation();
            toggleShell();
        };

        entry.addEventListener('click', handleOpen);
        row.addEventListener('click', handleOpen);
        entry.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') handleOpen(event);
        });
        row.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') handleOpen(event);
        });

        return entry;
    }

    function mountExtensionMenuEntry() {
        const host = getExtensionMenuHost() || document.getElementById('top-settings-holder');
        if (!host) return false;

        let entry = document.getElementById(EXTENSION_ENTRY_ID);
        if (!entry) {
            entry = createExtensionMenuEntry();
        }

        if (entry.parentElement !== host) {
            host.insertBefore(entry, host.firstChild);
        }

        return true;
    }

    function watchExtensionMenuButton() {
        const button = document.getElementById('extensionsMenuButton');
        if (!button || button.dataset.cooBound === 'true') return;

        button.dataset.cooBound = 'true';
        button.addEventListener('click', () => {
            window.setTimeout(mountExtensionMenuEntry, 0);
            window.setTimeout(mountExtensionMenuEntry, Constants.MENU_REMOUNT_DELAY_MS);
        });
    }

    function startExtensionEntryRetry() {
        if (mountExtensionMenuEntry()) return;
        let extensionAttempts = 0;
        window.clearInterval(extensionRetryTimer);
        extensionRetryTimer = window.setInterval(() => {
            extensionAttempts += 1;
            watchExtensionMenuButton();
            if (mountExtensionMenuEntry() || extensionAttempts >= Constants.MENU_RETRY_MAX_ATTEMPTS) {
                window.clearInterval(extensionRetryTimer);
                extensionRetryTimer = null;
            }
        }, Constants.MENU_RETRY_INTERVAL_MS);
    }

    // ------------------------------------------------------------------
    // Mount
    // ------------------------------------------------------------------

    function mount() {
        const root = ensureRoot();
        const shell = root.querySelector('.coo-shell');
        const savedTab = readStorage(TAB_STORAGE_KEY, 'settings');
        activeTabId = TABS.some((tab) => tab.id === savedTab) ? savedTab : 'settings';
        bindShell(shell);
        Engine.onStats(onStatsChanged);
        if (NS.SubSummary) NS.SubSummary.onStatus(onSubSummaryStatusChanged);
        if (NS.RoleTrack) NS.RoleTrack.onStatus(onRoleTrackStatusChanged);
        Engine.onParseFail(showParseFailBubble);
        watchConnectionProfiles(root);
        watchChatSwitch(root);
        startExtensionEntryRetry();
    }

    // 切换/加载聊天后，基础设置 tab 的角色卡模板块需按新聊天的覆盖档刷新
    // （其余 tab 在切换时本就整块重绘，全局设置项不随聊天变）。
    function watchChatSwitch(root) {
        const eventSource = NS.bridge && NS.bridge.eventSource;
        const eventTypes = NS.bridge && NS.bridge.eventTypes;
        if (!eventSource || !eventTypes) return;
        const types = [eventTypes.CHAT_CHANGED, eventTypes.CHAT_LOADED].filter(t => typeof t === 'string');
        const refresh = () => {
            const shell = root.querySelector('.coo-shell');
            if (!shell || shell.hidden || activeTabId !== 'settings') return;
            renderActiveTab(shell);
        };
        for (const type of types) eventSource.on(type, refresh);
    }

    function watchConnectionProfiles(root) {
        const eventSource = NS.bridge && NS.bridge.eventSource;
        const eventTypes = NS.bridge && NS.bridge.eventTypes;
        if (!eventSource || !eventTypes) return;
        const types = [eventTypes.CONNECTION_PROFILE_LOADED, eventTypes.CONNECTION_PROFILE_CREATED, eventTypes.CONNECTION_PROFILE_UPDATED, eventTypes.CONNECTION_PROFILE_DELETED];
        const refresh = () => {
            const shell = root.querySelector('.coo-shell');
            if (!shell || !shell.querySelector) return;
            const select = shell.querySelector('[data-coo-field="subSummaryProfileId"]');
            if (select) {
                const savedId = String(Settings.get('subSummaryProfileId') || '');
                fillProfileSelect(select);
                if (savedId && select.value !== savedId) {
                    Settings.set('subSummaryProfileId', '');
                }
                applySubSummarySourceState(shell);
            }
            const roleSelect = shell.querySelector('[data-coo-field="roleTrackProfileId"]');
            if (roleSelect) {
                const savedRoleId = String(Settings.get('roleTrackProfileId') || '');
                fillRoleTrackProfileSelect(roleSelect);
                if (savedRoleId && roleSelect.value !== savedRoleId) {
                    Settings.set('roleTrackProfileId', '');
                }
                applyRoleTrackSourceState(shell);
            }
        };
        for (const type of types) {
            if (typeof type === 'string') eventSource.on(type, refresh);
        }
    }

    NS.CooWindow = Object.assign(NS.CooWindow || {}, {
        mount,
        toggle: toggleShell,
    });
})();
