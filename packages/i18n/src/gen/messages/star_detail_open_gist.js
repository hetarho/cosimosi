/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Star_Detail_Open_GistInputs */

const en_star_detail_open_gist = /** @type {(inputs: Star_Detail_Open_GistInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`See it in the memory galaxy`)
};

const ko_star_detail_open_gist = /** @type {(inputs: Star_Detail_Open_GistInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`기억의 은하에서 보기`)
};

/**
* | output |
* | --- |
* | "See it in the memory galaxy" |
*
* @param {Star_Detail_Open_GistInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const star_detail_open_gist = /** @type {((inputs?: Star_Detail_Open_GistInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Star_Detail_Open_GistInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_star_detail_open_gist(inputs)
	return ko_star_detail_open_gist(inputs)
});