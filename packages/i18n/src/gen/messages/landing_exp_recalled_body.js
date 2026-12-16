/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Recalled_BodyInputs */

const en_landing_exp_recalled_body = /** @type {(inputs: Landing_Exp_Recalled_BodyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`A memory can change a little when you recall it, and its star brightens. Your original diary entry stays exactly as you wrote it.`)
};

const ko_landing_exp_recalled_body = /** @type {(inputs: Landing_Exp_Recalled_BodyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`다시 떠올린 별은 밝아지고 기억은 조금 달라질 수 있어요. 처음 쓴 일기는 그대로 남아요.`)
};

/**
* | output |
* | --- |
* | "A memory can change a little when you recall it, and its star brightens. Your original diary entry stays exactly as you wrote it." |
*
* @param {Landing_Exp_Recalled_BodyInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_recalled_body = /** @type {((inputs?: Landing_Exp_Recalled_BodyInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Recalled_BodyInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_recalled_body(inputs)
	return ko_landing_exp_recalled_body(inputs)
});