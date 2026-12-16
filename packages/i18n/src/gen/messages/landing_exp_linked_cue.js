/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Linked_CueInputs */

const en_landing_exp_linked_cue = /** @type {(inputs: Landing_Exp_Linked_CueInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Recall this memory`)
};

const ko_landing_exp_linked_cue = /** @type {(inputs: Landing_Exp_Linked_CueInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`흐릿한 기억 다시 떠올리기`)
};

/**
* | output |
* | --- |
* | "Recall this memory" |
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