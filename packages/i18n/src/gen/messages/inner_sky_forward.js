/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_ForwardInputs */

const en_inner_sky_forward = /** @type {(inputs: Inner_Sky_ForwardInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Forward`)
};

const ko_inner_sky_forward = /** @type {(inputs: Inner_Sky_ForwardInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`앞으로`)
};

/**
* | output |
* | --- |
* | "Forward" |
*
* @param {Inner_Sky_ForwardInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_forward = /** @type {((inputs?: Inner_Sky_ForwardInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_ForwardInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_forward(inputs)
	return ko_inner_sky_forward(inputs)
});