/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Choose_TitleInputs */

const en_landing_exp_choose_title = /** @type {(inputs: Landing_Exp_Choose_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`cosimosi is a diary you can look up at.`)
};

const ko_landing_exp_choose_title = /** @type {(inputs: Landing_Exp_Choose_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`cosimosi는 올려다보는 일기예요.`)
};

/**
* | output |
* | --- |
* | "cosimosi is a diary you can look up at." |
*
* @param {Landing_Exp_Choose_TitleInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_choose_title = /** @type {((inputs?: Landing_Exp_Choose_TitleInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Choose_TitleInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_choose_title(inputs)
	return ko_landing_exp_choose_title(inputs)
});