/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_UpInputs */

const en_inner_sky_up = /** @type {(inputs: Inner_Sky_UpInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Up`)
};

const ko_inner_sky_up = /** @type {(inputs: Inner_Sky_UpInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`위로`)
};

/**
* | output |
* | --- |
* | "Up" |
*
* @param {Inner_Sky_UpInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_up = /** @type {((inputs?: Inner_Sky_UpInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_UpInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_up(inputs)
	return ko_inner_sky_up(inputs)
});