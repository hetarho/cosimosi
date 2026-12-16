/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ current: NonNullable<unknown>, total: NonNullable<unknown> }} Landing_Exp_ProgressInputs */

const en_landing_exp_progress = /** @type {(inputs: Landing_Exp_ProgressInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`${i?.current} / ${i?.total}`)
};

const ko_landing_exp_progress = /** @type {(inputs: Landing_Exp_ProgressInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`${i?.current} / ${i?.total}`)
};

/**
* | output |
* | --- |
* | "{current} / {total}" |
*
* @param {Landing_Exp_ProgressInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_progress = /** @type {((inputs: Landing_Exp_ProgressInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_ProgressInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_progress(inputs)
	return ko_landing_exp_progress(inputs)
});