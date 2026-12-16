/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_ResearchInputs */

const en_landing_exp_research = /** @type {(inputs: Landing_Exp_ResearchInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`cosimosi is inspired by memory research. It is a diary, not a model of anyone's brain.`)
};

const ko_landing_exp_research = /** @type {(inputs: Landing_Exp_ResearchInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`cosimosi는 기억 연구에서 영감을 받았어요. 이것은 일기이지 누군가의 뇌를 재현한 모형이 아니에요.`)
};

/**
* | output |
* | --- |
* | "cosimosi is inspired by memory research. It is a diary, not a model of anyone's brain." |
*
* @param {Landing_Exp_ResearchInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_research = /** @type {((inputs?: Landing_Exp_ResearchInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_ResearchInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_research(inputs)
	return ko_landing_exp_research(inputs)
});