/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Linked_BodyInputs */

const en_landing_exp_linked_body = /** @type {(inputs: Landing_Exp_Linked_BodyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`A familiar person or place can connect entries written years apart. A memory you haven’t revisited grows dim, and some of its words fade.`)
};

const ko_landing_exp_linked_body = /** @type {(inputs: Landing_Exp_Linked_BodyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`서로 다른 날에 쓴 일기도 같은 사람이나 장소로 이어져요. 오랫동안 떠올리지 않은 별은 빛이 약해지고 기억 속 문장도 흐릿해져요.`)
};

/**
* | output |
* | --- |
* | "A familiar person or place can connect entries written years apart. A memory you haven’t revisited grows dim, and some of its words fade." |
*
* @param {Landing_Exp_Linked_BodyInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_linked_body = /** @type {((inputs?: Landing_Exp_Linked_BodyInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Linked_BodyInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_linked_body(inputs)
	return ko_landing_exp_linked_body(inputs)
});