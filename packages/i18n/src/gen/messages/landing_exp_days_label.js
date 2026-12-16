/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Landing_Exp_Days_LabelInputs */

const en_landing_exp_days_label = /** @type {(inputs: Landing_Exp_Days_LabelInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Days to write down`)
};

const ko_landing_exp_days_label = /** @type {(inputs: Landing_Exp_Days_LabelInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`적어 볼 하루`)
};

/**
* | output |
* | --- |
* | "Days to write down" |
*
* @param {Landing_Exp_Days_LabelInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const landing_exp_days_label = /** @type {((inputs?: Landing_Exp_Days_LabelInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Landing_Exp_Days_LabelInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_landing_exp_days_label(inputs)
	return ko_landing_exp_days_label(inputs)
});