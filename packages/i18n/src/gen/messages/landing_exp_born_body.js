/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Born_BodyInputs */

const en_landing_exp_born_body = /** @type {(inputs: Landing_Exp_Born_BodyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`AI suggests scenes, names and feelings. You can edit them before adding the stars to your sky. Each star takes the colour of that scene’s feeling.`)
};

const ko_landing_exp_born_body = /** @type {(inputs: Landing_Exp_Born_BodyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`AI가 일기를 장면별로 나누고 이름과 감정을 제안해요. 내가 직접 고친 뒤 별을 띄울 수 있어요. 별의 색은 그 장면에서 느낀 감정이에요.`)
};

/**
* | output |
* | --- |
* | "AI suggests scenes, names and feelings. You can edit them before adding the stars to your sky. Each star takes the colour of that scene’s feeling." |
*
* @param {Landing_Exp_Born_BodyInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_born_body = /** @type {((inputs?: Landing_Exp_Born_BodyInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Born_BodyInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_born_body(inputs)
	return ko_landing_exp_born_body(inputs)
});