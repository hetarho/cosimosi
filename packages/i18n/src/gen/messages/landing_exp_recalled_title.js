/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Recalled_TitleInputs */

const en_landing_exp_recalled_title = /** @type {(inputs: Landing_Exp_Recalled_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Your sky reflects the feelings you revisit.`)
};

const ko_landing_exp_recalled_title = /** @type {(inputs: Landing_Exp_Recalled_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`자주 떠올린 마음이 하늘을 물들여요.`)
};

/**
* | output |
* | --- |
* | "Your sky reflects the feelings you revisit." |
*
* @param {Landing_Exp_Recalled_TitleInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_recalled_title = /** @type {((inputs?: Landing_Exp_Recalled_TitleInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Recalled_TitleInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_recalled_title(inputs)
	return ko_landing_exp_recalled_title(inputs)
});