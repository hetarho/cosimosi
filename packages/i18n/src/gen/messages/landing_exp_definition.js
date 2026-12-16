/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_DefinitionInputs */

const en_landing_exp_definition = /** @type {(inputs: Landing_Exp_DefinitionInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`The colour of the sky mirrors the feelings you keep returning to, not their average.`)
};

const ko_landing_exp_definition = /** @type {(inputs: Landing_Exp_DefinitionInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`하늘의 색은 감정의 평균이 아니라 내가 자주 돌아보는 감정을 비춰요.`)
};

/**
* | output |
* | --- |
* | "The colour of the sky mirrors the feelings you keep returning to, not their average." |
*
* @param {Landing_Exp_DefinitionInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_definition = /** @type {((inputs?: Landing_Exp_DefinitionInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_DefinitionInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_definition(inputs)
	return ko_landing_exp_definition(inputs)
});