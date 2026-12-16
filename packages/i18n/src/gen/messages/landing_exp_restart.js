/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_RestartInputs */

const en_landing_exp_restart = /** @type {(inputs: Landing_Exp_RestartInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Pick another day`)
};

const ko_landing_exp_restart = /** @type {(inputs: Landing_Exp_RestartInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`다른 하루 골라 보기`)
};

/**
* | output |
* | --- |
* | "Pick another day" |
*
* @param {Landing_Exp_RestartInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_restart = /** @type {((inputs?: Landing_Exp_RestartInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_RestartInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_restart(inputs)
	return ko_landing_exp_restart(inputs)
});