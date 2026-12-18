/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_NameInputs */

const en_inner_sky_name = /** @type {(inputs: Inner_Sky_NameInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Memory galaxy`)
};

const ko_inner_sky_name = /** @type {(inputs: Inner_Sky_NameInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`기억의 은하`)
};

/**
* | output |
* | --- |
* | "Memory galaxy" |
*
* @param {Inner_Sky_NameInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_name = /** @type {((inputs?: Inner_Sky_NameInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_NameInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_name(inputs)
	return ko_inner_sky_name(inputs)
});