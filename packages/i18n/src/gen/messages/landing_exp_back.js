/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_BackInputs */

const en_landing_exp_back = /** @type {(inputs: Landing_Exp_BackInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Back`)
};

const ko_landing_exp_back = /** @type {(inputs: Landing_Exp_BackInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`이전으로`)
};

/**
* | output |
* | --- |
* | "Back" |
*
* @param {Landing_Exp_BackInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_back = /** @type {((inputs?: Landing_Exp_BackInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_BackInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_back(inputs)
	return ko_landing_exp_back(inputs)
});