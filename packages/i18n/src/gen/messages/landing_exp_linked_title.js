/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ neuron: NonNullable<unknown> }} Landing_Exp_Linked_TitleInputs */

const en_landing_exp_linked_title = /** @type {(inputs: Landing_Exp_Linked_TitleInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`An older memory mentions ${i?.neuron} too, so the two hang from the same point.`)
};

const ko_landing_exp_linked_title = /** @type {(inputs: Landing_Exp_Linked_TitleInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`예전에 적어 둔 기억에도 ${i?.neuron} 이야기가 나와요. 그래서 두 기억이 같은 점에 매달려 있어요.`)
};

/**
* | output |
* | --- |
* | "An older memory mentions {neuron} too, so the two hang from the same point." |
*
* @param {Landing_Exp_Linked_TitleInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_linked_title = /** @type {((inputs: Landing_Exp_Linked_TitleInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Linked_TitleInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_linked_title(inputs)
	return ko_landing_exp_linked_title(inputs)
});