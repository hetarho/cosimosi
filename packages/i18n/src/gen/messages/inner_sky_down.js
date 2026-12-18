/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Inner_Sky_DownInputs */

const en_inner_sky_down = /** @type {(inputs: Inner_Sky_DownInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`Down`)
};

const ko_inner_sky_down = /** @type {(inputs: Inner_Sky_DownInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`아래로`)
};

/**
* | output |
* | --- |
* | "Down" |
*
* @param {Inner_Sky_DownInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_down = /** @type {((inputs?: Inner_Sky_DownInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_DownInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_down(inputs)
	return ko_inner_sky_down(inputs)
});