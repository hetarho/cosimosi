/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Born_TitleInputs */

const en_landing_exp_born_title = /** @type {(inputs: Landing_Exp_Born_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Each scene becomes a star.`)
};

const ko_landing_exp_born_title = /** @type {(inputs: Landing_Exp_Born_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`한 장면이 별 하나가 돼요.`)
};

/**
* | output |
* | --- |
* | "Each scene becomes a star." |
*
* @param {Landing_Exp_Born_TitleInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_born_title = /** @type {((inputs?: Landing_Exp_Born_TitleInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Born_TitleInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_born_title(inputs)
	return ko_landing_exp_born_title(inputs)
});