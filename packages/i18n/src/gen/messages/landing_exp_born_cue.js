/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Born_CueInputs */

const en_landing_exp_born_cue = /** @type {(inputs: Landing_Exp_Born_CueInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Find a connected memory`)
};

const ko_landing_exp_born_cue = /** @type {(inputs: Landing_Exp_Born_CueInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`이 장면과 이어진 기억 보기`)
};

/**
* | output |
* | --- |
* | "Find a connected memory" |
*
* @param {Landing_Exp_Born_CueInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_born_cue = /** @type {((inputs?: Landing_Exp_Born_CueInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Born_CueInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_born_cue(inputs)
	return ko_landing_exp_born_cue(inputs)
});