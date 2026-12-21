/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Writing_Flow_Discard_ConfirmInputs */

const en_writing_flow_discard_confirm = /** @type {(inputs: Writing_Flow_Discard_ConfirmInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`What you've written will be lost. Close anyway?`)
};

const ko_writing_flow_discard_confirm = /** @type {(inputs: Writing_Flow_Discard_ConfirmInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`쓰던 일기가 사라져요. 닫을까요?`)
};

/**
* | output |
* | --- |
* | "What you've written will be lost. Close anyway?" |
*
* @param {Writing_Flow_Discard_ConfirmInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const writing_flow_discard_confirm = /** @type {((inputs?: Writing_Flow_Discard_ConfirmInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Writing_Flow_Discard_ConfirmInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_writing_flow_discard_confirm(inputs)
	return ko_writing_flow_discard_confirm(inputs)
});