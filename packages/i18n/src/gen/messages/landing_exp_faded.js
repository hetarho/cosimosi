/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ name: NonNullable<unknown> }} Landing_Exp_FadedInputs */

const en_landing_exp_faded = /** @type {(inputs: Landing_Exp_FadedInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`Faded memory · ${i?.name}`)
};

const ko_landing_exp_faded = /** @type {(inputs: Landing_Exp_FadedInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`흐릿해진 기억 · ${i?.name}`)
};

/**
* | output |
* | --- |
* | "Faded memory · {name}" |
*
* @param {Landing_Exp_FadedInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_faded = /** @type {((inputs: Landing_Exp_FadedInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_FadedInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_faded(inputs)
	return ko_landing_exp_faded(inputs)
});