/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Choose_BodyInputs */

const en_landing_exp_choose_body = /** @type {(inputs: Landing_Exp_Choose_BodyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Each scene you write becomes a star. People and places connect the stars, so one memory can lead you to another even when you’ve forgotten the date.`)
};

const ko_landing_exp_choose_body = /** @type {(inputs: Landing_Exp_Choose_BodyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`일기를 쓰면 장면마다 별이 떠요. 같은 사람이나 장소가 담긴 별들이 이어져서, 날짜를 잊어도 한 기억을 따라 다른 날을 만날 수 있어요.`)
};

/**
* | output |
* | --- |
* | "Each scene you write becomes a star. People and places connect the stars, so one memory can lead you to another even when you’ve forgotten the date." |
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