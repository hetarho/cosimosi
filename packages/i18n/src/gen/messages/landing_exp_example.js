/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ name: NonNullable<unknown> }} Landing_Exp_ExampleInputs */

const en_landing_exp_example = /** @type {(inputs: Landing_Exp_ExampleInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`Diary example · ${i?.name}`)
};

const ko_landing_exp_example = /** @type {(inputs: Landing_Exp_ExampleInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`일기 예시 · ${i?.name}`)
};

/**
* | output |
* | --- |
* | "Diary example · {name}" |
*
* @param {Landing_Exp_ExampleInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_example = /** @type {((inputs: Landing_Exp_ExampleInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_ExampleInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_example(inputs)
	return ko_landing_exp_example(inputs)
});