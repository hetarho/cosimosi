/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Born_TitleInputs */

const en_landing_exp_born_title = /** @type {(inputs: Landing_Exp_Born_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`The day came apart into its scenes, and each rose as a star in the colour of its feeling.`)
};

const ko_landing_exp_born_title = /** @type {(inputs: Landing_Exp_Born_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`하루가 장면별로 나뉘었고, 장면마다 그 감정의 색을 띤 별로 떠올랐어요.`)
};

/**
* | output |
* | --- |
* | "The day came apart into its scenes, and each rose as a star in the colour of its feeling." |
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