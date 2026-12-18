/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ count: NonNullable<unknown> }} Inner_Sky_CountInputs */

const en_inner_sky_count = /** @type {(inputs: Inner_Sky_CountInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`Gist stars · ${i?.count}`)
};

const ko_inner_sky_count = /** @type {(inputs: Inner_Sky_CountInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`요지 별 ${i?.count}개`)
};

/**
* | output |
* | --- |
* | "Gist stars · {count}" |
*
* @param {Inner_Sky_CountInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const inner_sky_count = /** @type {((inputs: Inner_Sky_CountInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Inner_Sky_CountInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_inner_sky_count(inputs)
	return ko_inner_sky_count(inputs)
});