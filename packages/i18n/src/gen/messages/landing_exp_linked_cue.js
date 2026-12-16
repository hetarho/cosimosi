/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Linked_CueInputs */

const en_landing_exp_linked_cue = /** @type {(inputs: Landing_Exp_Linked_CueInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`That memory has grown dim and lost some words. Touch it to recall it.`)
};

const ko_landing_exp_linked_cue = /** @type {(inputs: Landing_Exp_Linked_CueInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`그 기억은 흐려졌고 글자도 몇 개 잃었어요. 눌러서 다시 떠올려 보세요.`)
};

/**
* | output |
* | --- |
* | "That memory has grown dim and lost some words. Touch it to recall it." |
*
* @param {Landing_Exp_Linked_CueInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_linked_cue = /** @type {((inputs?: Landing_Exp_Linked_CueInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Linked_CueInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_linked_cue(inputs)
	return ko_landing_exp_linked_cue(inputs)
});