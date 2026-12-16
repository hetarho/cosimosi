/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Choose_CueInputs */

const en_landing_exp_choose_cue = /** @type {(inputs: Landing_Exp_Choose_CueInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Pick one of these days to write down.`)
};

const ko_landing_exp_choose_cue = /** @type {(inputs: Landing_Exp_Choose_CueInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`아래 하루 중 하나를 골라 적어 보세요.`)
};

/**
* | output |
* | --- |
* | "Pick one of these days to write down." |
*
* @param {Landing_Exp_Choose_CueInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_choose_cue = /** @type {((inputs?: Landing_Exp_Choose_CueInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Choose_CueInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_choose_cue(inputs)
	return ko_landing_exp_choose_cue(inputs)
});