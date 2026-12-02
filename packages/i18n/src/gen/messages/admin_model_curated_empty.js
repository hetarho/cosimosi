/* eslint-disable */
import { getLocale, experimentalStaticLocale } from '../runtime.js';

/** @typedef {import('../runtime.js').LocalizedString} LocalizedString */

/** @typedef {{}} Admin_Model_Curated_EmptyInputs */

const en_admin_model_curated_empty = /** @type {(inputs: Admin_Model_Curated_EmptyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`No reviewed model is available yet.`)
};

const ko_admin_model_curated_empty = /** @type {(inputs: Admin_Model_Curated_EmptyInputs) => LocalizedString} */ () => {
	return /** @type {LocalizedString} */ (`검토를 마친 모델이 아직 없어요.`)
};

/**
* | output |
* | --- |
* | "No reviewed model is available yet." |
*
* @param {Admin_Model_Curated_EmptyInputs} inputs
* @param {{ locale?: "en" | "ko" }} options
* @returns {LocalizedString}
*/
export const admin_model_curated_empty = /** @type {((inputs?: Admin_Model_Curated_EmptyInputs, options?: { locale?: "en" | "ko" }) => LocalizedString) & import('../runtime.js').MessageMetadata<Admin_Model_Curated_EmptyInputs, { locale?: "en" | "ko" }, {}>} */ ((inputs = {}, options = {}) => {
	const locale = experimentalStaticLocale ?? options.locale ?? getLocale()
	if (locale === "en") return en_admin_model_curated_empty(inputs)
	return ko_admin_model_curated_empty(inputs)
});