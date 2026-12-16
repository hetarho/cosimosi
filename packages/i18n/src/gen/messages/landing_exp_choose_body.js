/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Choose_BodyInputs */

const en_landing_exp_choose_body = /** @type {(inputs: Landing_Exp_Choose_BodyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Each scene you write rises as a star. Entries that share a person, a place or an idea hang from the same point, and the sky settles into the feelings you keep returning to.`)
};

const ko_landing_exp_choose_body = /** @type {(inputs: Landing_Exp_Choose_BodyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`적어 둔 장면은 하나씩 별이 되어 떠올라요. 같은 사람, 같은 장소, 같은 생각이 담긴 기억은 같은 점에 매달리고, 하늘은 내가 자주 돌아보는 감정의 색으로 물들어요.`)
};

/**
* | output |
* | --- |
* | "Each scene you write rises as a star. Entries that share a person, a place or an idea hang from the same point, and the sky settles into the feelings you kee..." |
*
* @param {Landing_Exp_Choose_BodyInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_choose_body = /** @type {((inputs?: Landing_Exp_Choose_BodyInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Choose_BodyInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_choose_body(inputs)
	return ko_landing_exp_choose_body(inputs)
});