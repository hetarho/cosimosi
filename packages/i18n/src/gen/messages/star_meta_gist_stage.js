/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{ stage: NonNullable<unknown> }} Star_Meta_Gist_StageInputs */

const en_star_meta_gist_stage = /** @type {(inputs: Star_Meta_Gist_StageInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`Stage ${i?.stage}`)
};

const ko_star_meta_gist_stage = /** @type {(inputs: Star_Meta_Gist_StageInputs) => LocalizedString} */ (i) => {
	return /** @type {LocalizedString} */ (`${i?.stage}단계`)
};

/**
* | output |
* | --- |
* | "Stage {stage}" |
*
* @param {Star_Meta_Gist_StageInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const star_meta_gist_stage = /** @type {((inputs: Star_Meta_Gist_StageInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Star_Meta_Gist_StageInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_star_meta_gist_stage(inputs)
	return ko_star_meta_gist_stage(inputs)
});