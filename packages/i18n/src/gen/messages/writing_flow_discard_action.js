/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Writing_Flow_Discard_ActionInputs */

const en_writing_flow_discard_action = /** @type {(inputs: Writing_Flow_Discard_ActionInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Discard and close`)
};

const ko_writing_flow_discard_action = /** @type {(inputs: Writing_Flow_Discard_ActionInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`버리고 닫기`)
};

/**
* | output |
* | --- |
* | "Discard and close" |
*
* @param {Writing_Flow_Discard_ActionInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const writing_flow_discard_action = /** @type {((inputs?: Writing_Flow_Discard_ActionInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Writing_Flow_Discard_ActionInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_writing_flow_discard_action(inputs)
	return ko_writing_flow_discard_action(inputs)
});