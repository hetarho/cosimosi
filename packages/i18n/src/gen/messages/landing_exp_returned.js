/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ name: NonNullable<unknown> }} Landing_Exp_ReturnedInputs */

const en_landing_exp_returned = /** @type {(inputs: Landing_Exp_ReturnedInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`Recalled memory · ${i?.name}`)
};

const ko_landing_exp_returned = /** @type {(inputs: Landing_Exp_ReturnedInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`다시 떠올린 기억 · ${i?.name}`)
};

/**
* | output |
* | --- |
* | "Recalled memory · {name}" |
*
* @param {Landing_Exp_ReturnedInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_returned = /** @type {((inputs: Landing_Exp_ReturnedInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_ReturnedInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_returned(inputs)
	return ko_landing_exp_returned(inputs)
});