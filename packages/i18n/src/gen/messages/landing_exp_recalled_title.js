/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Recalled_TitleInputs */

const en_landing_exp_recalled_title = /** @type {(inputs: Landing_Exp_Recalled_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`It brightened and came back a little changed. Its feeling now holds more of the sky.`)
};

const ko_landing_exp_recalled_title = /** @type {(inputs: Landing_Exp_Recalled_TitleInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`기억이 다시 밝아졌고, 조금 달라진 채로 돌아왔어요. 그 감정이 하늘에서 차지하는 자리도 넓어졌어요.`)
};

/**
* | output |
* | --- |
* | "It brightened and came back a little changed. Its feeling now holds more of the sky." |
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