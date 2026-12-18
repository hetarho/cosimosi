/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_ResetInputs */

const en_inner_sky_reset = /** @type {(inputs: Inner_Sky_ResetInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Return to arrival`)
};

const ko_inner_sky_reset = /** @type {(inputs: Inner_Sky_ResetInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`처음 위치로`)
};

/**
* | output |
* | --- |
* | "Return to arrival" |
*
* @param {Inner_Sky_ResetInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_reset = /** @type {((inputs?: Inner_Sky_ResetInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_ResetInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_reset(inputs)
	return ko_inner_sky_reset(inputs)
});