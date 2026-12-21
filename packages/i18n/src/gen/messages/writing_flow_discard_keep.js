/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Writing_Flow_Discard_KeepInputs */

const en_writing_flow_discard_keep = /** @type {(inputs: Writing_Flow_Discard_KeepInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Keep writing`)
};

const ko_writing_flow_discard_keep = /** @type {(inputs: Writing_Flow_Discard_KeepInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`계속 쓰기`)
};

/**
* | output |
* | --- |
* | "Keep writing" |
*
* @param {Writing_Flow_Discard_KeepInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const writing_flow_discard_keep = /** @type {((inputs?: Writing_Flow_Discard_KeepInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Writing_Flow_Discard_KeepInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_writing_flow_discard_keep(inputs)
	return ko_writing_flow_discard_keep(inputs)
});