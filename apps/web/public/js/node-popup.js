import * as ntools from './node-utils.js';
import { CONTACT_ADDABLE_TYPES, NODE_TYPE_KEYS, formatCoords, formatTimeAgo } from '/core/nodes.js';
import { buildContactUrl } from '/core/contact.js';
import { formatRadioValue, RADIO_DISPLAY_ORDER, RADIO_UNITS, radioValue } from '/core/radio-filter-utils.js';
import { readStored } from './storage.js';
import { t } from './i18n.js';
import { escapeHtml } from './pathtools.js';
import { getPresetLabel } from './radio-presets.js';
import { ownerCardPlaceholder, spotlightPlaceholder } from './owner-card.js';

// The HTML of a node's popup (and the mobile node panel): header with QR code, info table, actions. Copy buttons carry data-copy-value and are handled by map.js.

const typeName = type => t(`node:types.${NODE_TYPE_KEYS[type]}`);
const statusDesc = status => t(`node:status.${status}`);

const radioParamLabel = key => t(`node:radioParams.${key}`);

const statusBadgeClass = {
	'none': 'badge-status-none',
	'recent': 'badge-status-recent',
	'stale': 'badge-status-stale',
	'old': 'badge-status-old',
	'extinct': 'badge-status-extinct',
};

const columnOrder = ['public_key', 'link', 'inserted_date', 'updated_date', 'coords', 'preset', 'params'];

export const timeAgo = msec => formatTimeAgo(msec, t);
const getRadioParamKeys = params => RADIO_DISPLAY_ORDER.filter(key => radioValue(params, key) !== 'unknown');

const withCopyButton = (displayHtml, copyValue, btnTitle, textTitle = '') => `
	<span class="copy-cell">
		<span class="copy-cell-text"${textTitle ? ` title="${textTitle}"` : ''}>${displayHtml}</span>
		<button type="button" class="copy-icon-btn" title="${btnTitle}" aria-label="${btnTitle}" data-copy-value="${escapeHtml(copyValue)}">
			<svg class="icon" aria-hidden="true"><use href="/icons/icons.svg#copy"></use></svg>
		</button>
	</span>`;

const columns = {
	coords: {
		label: t('node:fields.coords'),
		value: val => withCopyButton(
			`<a href="https://google.com/maps/place/${val.replace(' ', '')}" class="coords-link" target="_blank" rel="noopener nofollow">${val}</a>`,
			val,
			t('node:actions.copyCoords')
		),
	},
	inserted_date: {
		label: t('node:fields.added'),
		value: val => {
			const dt = new Date(val);
			return `<time datetime="${val}" title="${ntools.formatDateTime(dt)}">${timeAgo(dt.getTime())}</time>`;
		},
	},
	updated_date: {
		label: t('node:fields.updated'),
		value: val => {
			const dt = new Date(val);
			return `<time datetime="${val}" title="${ntools.formatDateTime(dt)}">${timeAgo(dt.getTime())}</time>`;
		},
	},
	public_key: {
		label: t('node:fields.publicKey'),
		value: val => withCopyButton(
			escapeHtml(ntools.truncateKey(val)),
			val,
			t('node:actions.copyPublicKey'),
			escapeHtml(val)
		),
	},
	preset: {
		label: t('node:fields.preset'),
		value: getPresetLabel,
	},
	params: {
		label: t('node:fields.radioParams'),
		value: val => {
			const keys = getRadioParamKeys(val);
			if (!keys.length) return t('node:preset.noData');
			return `<span class="param-chips">${keys.map(key => `<span class="param-chip" title="${radioParamLabel(key)}">${escapeHtml(formatRadioValue(key, val[key]))}</span>`).join('')}</span>`;
		},
	},
	link: {
		label: t('node:fields.link'),
		value: publicKey => `<button type="button" class="copy-link-btn" data-copy-node-link="${escapeHtml(publicKey)}">${t('node:actions.copyLink')}</button>`,
	},
};

const getRow = (node, key) => {
	// The contact link is not part of the node data; its button fetches it by the public key.
	const value = key === 'link' ? node.public_key : key === 'coords' ? formatCoords(node) : node[key];
	if (!value && key !== 'preset' && key !== 'params') return [];

	const { label, value: format } = columns[key];
	return [`<td><b>${label}</b></td><td>${format ? format(value) : value}</td>`];
};

const getTable = node => `<table class="node-info"><tbody><tr>${columnOrder.flatMap(key => getRow(node, key)).join('</tr><tr>')}</tr></tbody></table>`;

const discordTimestamp = date => `<t:${Math.floor(date.getTime() / 1000)}:R>`;
export const getShareUrl = node => `${location.origin}${location.pathname}?node=${node.public_key}`;

const getNodeInfoText = node => {
	const lines = [`# [${node.adv_name}](${getShareUrl(node)}) (${typeName(node.type)})`, ''];

	lines.push(`- **${t('node:fields.publicKey')}:** \`${node.public_key}\``);
	if (node.status) lines.push(`- **${t('node:fields.status')}:** ${statusDesc(node.status)}`);
	lines.push(`- **${t('node:fields.added')}:** ${ntools.formatDateTime(node.insertDate)} (${discordTimestamp(node.insertDate)})`);
	if (node.updatedDate) lines.push(`- **${t('node:fields.updated')}:** ${ntools.formatDateTime(node.updatedDate)} (${discordTimestamp(node.updatedDate)})`);
	const coords = formatCoords(node);
	lines.push(`- **${t('node:fields.coords')}:** \`${coords}\` ([${t('node:mapLink')}](https://google.com/maps/place/${coords.replace(' ', '')}))`);

	lines.push(`- **${t('node:fields.preset')}:** ${getPresetLabel(node.params)}`);
	const radioKeys = getRadioParamKeys(node.params);
	if (radioKeys.length) {
		lines.push(`- **${t('node:fields.radioParams')}:**`);
		for (const key of radioKeys) lines.push(`  - ${radioParamLabel(key)}: ${node.params[key]}${RADIO_UNITS[key]}`);
	} else {
		lines.push(`- **${t('node:fields.radioParams')}:** ${t('node:preset.noData')}`);
	}

	return lines.join('\n');
};

export const getNodePopupHTML = node => {
	const userActionUrl = encodeURI(readStored('userActionUrl') || '');
	const userActionLabel = escapeHtml(readStored('userActionLabel') || '');
	const userActionAnchor = userActionUrl ? `<a target="_blank" rel="noopener noreferrer" href="https://${escapeHtml(userActionUrl)}?nodes=${node.public_key}">${userActionLabel}</a>` : '';
	const qrValue = buildContactUrl(node);
	const statusClass = statusBadgeClass[node.status] || '';
	const shareUrl = getShareUrl(node);
	const canAddContact = CONTACT_ADDABLE_TYPES.includes(node.type);

	return `
		<div class="node-layout">
		<div class="node-main">
		<div class="node-header">
			<div class="node-qr" data-qr-value="${escapeHtml(qrValue)}"></div>
			<div class="node-header-info">
				<div class="node-title">
					<span class="node-title-text">${escapeHtml(node.adv_name)}</span>
					<button type="button" class="copy-icon-btn" title="${t('node:actions.copyName')}" aria-label="${t('node:actions.copyName')}" data-copy-value="${escapeHtml(node.adv_name)}">
						<svg class="icon" aria-hidden="true"><use href="/icons/icons.svg#copy"></use></svg>
					</button>
				</div>
				<div class="node-badges">
					<span class="badge">${typeName(node.type)}</span>
					${node.status ? `<span class="badge ${statusClass}"><span class="badge-dot"></span>${statusDesc(node.status)}</span>` : ''}
				</div>
			</div>
		</div>
		${getTable(node)}
		${spotlightPlaceholder(node.public_key)}
		<div class="user-actions">
			<div class="user-actions-left">
				<button type="button" class="copy-link-btn" data-copy-value="${escapeHtml(shareUrl)}" title="${t('node:actions.shareTooltip')}">${t('common:share')}</button>
				<button type="button" class="copy-link-btn" data-copy-value="${escapeHtml(getNodeInfoText(node))}" title="${t('node:actions.copyInfoTooltip')}">${t('node:actions.copyInfo')}</button>
				${canAddContact ? `<a class="action-link-btn" href="${escapeHtml(qrValue)}" title="${t('node:contact.addTooltip')}" data-meshcore-link>${t('node:contact.add')}</a>` : ''}
			</div>
			<div class="user-actions-right">
				<button type="button" class="node-deletion-btn" data-delete-node="${escapeHtml(node.public_key)}" data-node-name="${escapeHtml(node.adv_name)}" title="${t('deletion:actionTooltip')}">${t('deletion:action')}</button>
				${userActionAnchor}
			</div>
		</div>
		</div>
		${ownerCardPlaceholder(node.public_key)}
		</div>`;
};
