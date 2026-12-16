/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Research_LinkInputs */

const en_landing_exp_research_link = /** @type {(inputs: Landing_Exp_Research_LinkInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Read the research notes`)
};

const ko_landing_exp_research_link = /** @type {(inputs: Landing_Exp_Research_LinkInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`연구 노트 읽기`)
};

/**
* | output |
* | --- |
* | "Read the research notes" |
*
* @param {Landing_Exp_Research_LinkInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_research_link = /** @type {((inputs?: Landing_Exp_Research_LinkInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Research_LinkInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_research_link(inputs)
	return ko_landing_exp_research_link(inputs)
});